/**
 * The salon's logo (owner, 2026-10-19; round profile picture: the owner's logo brief, 16 Dec 2026). One logo is kept as
 * three pictures in the public `logos` bucket under the business's folder:
 * - the whole logo, shrunk to receipt size (at most 600 × 240, PNG so a see-through background stays see-through):
 *   receipts carry it inside their own HTML (a data: link), so a printout or PDF never waits on a download;
 * - the owner's crop, 512 × 512: the circle on Home, More and Your Profile;
 * - the picture as picked, up to 1600 px, so the owner can crop it again later without uploading it again.
 */
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Image, Platform } from 'react-native';

import { useSession } from '@/features/auth/session';
import { cropPlan, fitWithin, SQUARE_SIDE, type CropRect, type CropView } from '@/features/branding/cropMath';
import { uploadPhoto, type PickedPhoto } from '@/features/moneyout/receipts';
import { AppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { neutrals } from '@/theme';

const MAX = { width: 600, height: 240 };
/** The bucket takes up to 1 MB a file. */
const FILE_LIMIT = 900 * 1024;
/** A picture that stays big as PNG is saved as JPG instead. */
const PNG_LIMIT = 700 * 1024;
/** The sizes the picture kept for cropping again tries, largest first, until it fits the bucket. */
const SOURCE_SIDES = [1600, 1200, 900] as const;
/**
 * Whether white can be added around a picture, so a crop can show a wide logo whole (16 Dec 2026). The picture library
 * does it on the web only; in the phone apps (not released yet) the crop keeps filling the circle.
 */
export const CAN_PAD = Platform.OS === 'web';

/** A picture to crop: where it is and its size in pixels. */
export interface Picture {
  uri: string;
  width: number;
  height: number;
}

/** The size a picture is shrunk to so it fits the receipt's logo box (kept as is when already small). */
export function fitLogo(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX.width / width, MAX.height / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const bytes = (photo: { base64?: string }) => (photo.base64?.length ?? 0) * 0.75;

/** One picture made from `uri`: cropped and/or resized, saved as PNG (or JPG past `pngLimit`). */
async function render(
  uri: string,
  steps: { crop?: CropRect; resize?: { width: number; height: number }; square?: { side: number; x: number; y: number } },
  pngLimit = PNG_LIMIT,
): Promise<PickedPhoto> {
  const context = ImageManipulator.manipulate(uri);
  if (steps.crop) context.crop(steps.crop);
  if (steps.resize) context.resize(steps.resize);
  // Onto a white square, at its place (white around a logo shown whole).
  if (steps.square) {
    const { side, x, y } = steps.square;
    context.extent({ backgroundColor: neutrals.white, originX: -x, originY: -y, width: side, height: side });
  }
  const image = await context.renderAsync();
  let saved = await image.saveAsync({ format: SaveFormat.PNG, base64: true });
  let mimeType: PickedPhoto['mimeType'] = 'image/png';
  if (bytes(saved) > pngLimit) {
    saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
    mimeType = 'image/jpeg';
  }
  if (!saved.base64) throw new AppError('unknown');
  return { uri: saved.uri, base64: saved.base64, mimeType };
}

/** Picks a picture from the phone or computer, as it is; null when the owner cancels. */
export async function pickPicture(): Promise<Picture | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  if (asset.width && asset.height) return { uri: asset.uri, width: asset.width, height: asset.height };
  return { uri: asset.uri, ...(await sizeOf(asset.uri)) };
}

function sizeOf(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => Image.getSize(uri, (width, height) => resolve({ width, height }), reject));
}

/** The logo's web address (the bucket is public). */
export function logoUrl(path: string): string {
  return supabase.storage.from('logos').getPublicUrl(path).data.publicUrl;
}

/** The logo as a data: link (a receipt's HTML; on the web, a picture the crop can read). */
async function dataUri(path: string): Promise<string> {
  const response = await fetch(logoUrl(path));
  if (!response.ok) throw new Error(`logo ${response.status}`);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** A saved logo, ready to crop again: the picture as picked when kept, else the receipt picture (older logos). */
export async function savedPicture(path: string): Promise<Picture> {
  const uri = Platform.OS === 'web' ? await dataUri(path) : logoUrl(path);
  return { uri, ...(await sizeOf(uri)) };
}

/** The 512 × 512 circle picture: what was under the round frame. */
export function squareFile(picture: Picture, view: CropView): Promise<PickedPhoto> {
  const plan = cropPlan(view);
  const fills = plan.size.width === SQUARE_SIDE && plan.size.height === SQUARE_SIDE;
  return render(
    picture.uri,
    { crop: plan.crop, resize: plan.size, square: fills ? undefined : { side: SQUARE_SIDE, ...plan.at } },
    FILE_LIMIT,
  );
}

/** The picture kept for cropping again: its longest side at most 1600 px, smaller until it fits the bucket. */
async function sourceFile(picture: Picture): Promise<PickedPhoto> {
  for (const side of SOURCE_SIDES) {
    const photo = await render(picture.uri, { resize: fitWithin(picture.width, picture.height, side) }, Number.POSITIVE_INFINITY);
    if (bytes(photo) <= FILE_LIMIT) return photo;
  }
  return render(picture.uri, { resize: fitWithin(picture.width, picture.height, SOURCE_SIDES[2]) }, 0);
}

/** The logo for a receipt, kept once loaded; null without one, or when it cannot be loaded (the receipt still prints). */
export async function receiptLogo(client: QueryClient, path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  try {
    return await client.fetchQuery({ queryKey: ['logo', path], queryFn: () => dataUri(path), staleTime: Infinity });
  } catch {
    return null;
  }
}

/**
 * Saves the owner's crop. `fresh`: a newly picked logo (all three pictures); otherwise the saved logo cropped again
 * (only the circle). Owner.
 */
export function useSaveLogo(businessId: string, branchId: string) {
  const { reload } = useSession();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ picture, view, fresh }: { picture: Picture; view: CropView; fresh: boolean }) => {
      const upload = (photo: PickedPhoto) => uploadPhoto('logos', businessId, branchId, photo);
      const square = await upload(await squareFile(picture, view));
      if (!fresh) {
        const { error } = await supabase.rpc('save_branch_logo', { p_branch: branchId, p_square: square });
        if (error) throw error;
        return;
      }
      const receipt = await render(picture.uri, { resize: fitLogo(picture.width, picture.height) });
      const logo = await upload(receipt);
      const source = await upload(await sourceFile(picture));
      const { error } = await supabase.rpc('save_branch_logo', { p_branch: branchId, p_square: square, p_logo: logo, p_source: source });
      if (error) throw error;
      client.setQueryData(['logo', logo], `data:${receipt.mimeType};base64,${receipt.base64}`);
    },
    onSuccess: () => reload(),
  });
}

/** Takes the logo off: receipts and the circles. Owner. */
export function useRemoveLogo(branchId: string) {
  const { reload } = useSession();
  return useMutation({
    mutationFn: async () => {
      // null takes the logo off (the generated types cannot say a function argument may be null).
      const { error } = await supabase.rpc('set_branch_logo', { p_branch: branchId, p_path: null as unknown as string });
      if (error) throw error;
    },
    onSuccess: () => reload(),
  });
}
