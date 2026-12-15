/**
 * Changing the salon's logo (owner; Arafath's logo brief, 16 Dec 2026), from the camera button on Your Profile and
 * from Branch Settings → Logo. Without a logo it goes straight to picking a picture; with one, a small sheet offers a
 * new logo, cropping the saved one again, or taking it off. Every new picture goes through the crop step.
 */
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { pickPicture, savedPicture, useRemoveLogo, useSaveLogo, type Picture } from '@/features/settings/logo';
import { BottomSheet, MenuRow, useToast } from '@/ui';

import { LogoCropper } from './LogoCropper';

export interface LogoEditor {
  /** The camera button: the sheet when there is a logo, else straight to picking one. */
  open: () => void;
  /** Pick a new picture, then crop it. */
  choose: () => void;
  /** Crop the saved logo again. */
  recrop: () => void;
  remove: () => void;
  /** Picking or loading the picture is under way. */
  busy: boolean;
  removing: boolean;
  /** Why picking, loading or removing failed. */
  error: unknown;
  /** The sheet and the crop step: render it once, anywhere on the screen. */
  element: ReactNode;
}

export function useLogoEditor(): LogoEditor {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const save = useSaveLogo(business.id, branch.id);
  const removeLogo = useRemoveLogo(branch.id);
  const [sheet, setSheet] = useState(false);
  const [crop, setCrop] = useState<{ picture: Picture; fresh: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const start = (load: () => Promise<Picture | null>, fresh: boolean) => {
    setSheet(false);
    setError(null);
    save.reset();
    setBusy(true);
    load()
      .then((picture) => picture && setCrop({ picture, fresh }))
      .catch(setError)
      .finally(() => setBusy(false));
  };
  const choose = () => start(pickPicture, true);
  const recrop = () => {
    const path = branch.logo_source_path ?? branch.logo_path;
    if (path) start(() => savedPicture(path), false);
  };
  const remove = () => {
    setSheet(false);
    setError(null);
    removeLogo.mutate(undefined, { onSuccess: () => toast(t('logoMenu.removed')), onError: setError });
  };

  const element = (
    <>
      <BottomSheet open={sheet} onClose={() => setSheet(false)} title={t('logoMenu.title')}>
        <MenuRow icon="image" index={0} label={t('logoMenu.choose')} onPress={choose} testID="logo-menu-choose" />
        <MenuRow icon="crop" index={1} label={t('logoMenu.crop')} onPress={recrop} testID="logo-menu-crop" />
        <MenuRow icon="trash" danger last label={t('logoMenu.remove')} onPress={remove} testID="logo-menu-remove" />
      </BottomSheet>
      <LogoCropper
        key={crop?.picture.uri ?? 'none'}
        picture={crop?.picture ?? null}
        saving={save.isPending}
        error={save.error}
        onCancel={() => setCrop(null)}
        onSave={(view) => {
          if (!crop) return;
          save.mutate(
            { picture: crop.picture, view, fresh: crop.fresh },
            {
              onSuccess: () => {
                setCrop(null);
                toast(t('logoMenu.saved'));
              },
            },
          );
        }}
      />
    </>
  );

  return {
    open: () => (branch.logo_path ? setSheet(true) : choose()),
    choose,
    recrop,
    remove,
    busy,
    removing: removeLogo.isPending,
    error,
    element,
  };
}
