/**
 * The logo's crop step (the owner's logo brief, 16 Dec 2026), like choosing a profile picture: the picture under a round
 * frame; drag it to move it, zoom with two fingers, the slider, the − / + buttons or (on a computer) the mouse wheel;
 * Save keeps what is inside the frame as a 512 × 512 square. Zoomed out, a wide logo shows whole, on white as in the
 * circle (16 Dec 2026); a wide logo starts that way, a roughly square one fills the frame.
 *
 * Give it a `key` per picture: a new picture starts again, centred.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Image,
  Modal,
  PanResponder,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type PanResponderInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CAN_PAD, type Picture } from '@/features/settings/logo';
import { brandPalette, DirectionView, neutrals, spacing, useIsRTL, useTheme } from '@/theme';
import { Button, FormError, IconButton, Text } from '@/ui';
import { FooterErrorContext } from '@/ui/layoutContext';

import { centredView, clampView, dragView, MAX_ZOOM, shownSize, zoomView, type CropView } from './cropMath';

/** How far two fingers are apart, or null with fewer than two on the picture. */
function spread(event: GestureResponderEvent): number | null {
  const touches = event.nativeEvent.touches;
  if (!touches || touches.length < 2) return null;
  const [a, b] = [touches[0]!, touches[1]!];
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

/** The view for a frame of another size (the window was resized): the same part of the picture, scaled. */
function atFrame(view: CropView, frame: number): CropView {
  if (view.frame === frame) return view;
  const k = frame / view.frame;
  return clampView({ ...view, frame, x: view.x * k, y: view.y * k });
}

/**
 * A drag along the zoom slider, as a share of its length (0 at its start, 1 at its end; mirrored in Arabic and Urdu).
 * Made outside the component so the gesture keeps its own running state.
 */
function sliderGesture() {
  const state = { width: 1, rtl: false, onShare: (_share: number) => undefined as void, from: 0 };
  const report = (x: number) => {
    const fraction = Math.min(1, Math.max(0, x / Math.max(1, state.width)));
    state.onShare(state.rtl ? 1 - fraction : fraction);
  };
  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => {
      state.from = event.nativeEvent.locationX;
      report(state.from);
    },
    onPanResponderMove: (_event, move) => report(state.from + move.dx),
  });
  return { responder, configure: (next: { width: number; rtl: boolean; onShare: (share: number) => void }) => Object.assign(state, next) };
}

/**
 * A drag or a pinch on the picture, reported step by step: how far it moved since the last step, or how much closer
 * the fingers are. Made outside the component so the gesture keeps its own running state.
 */
function stageGesture(on: { drag: (dx: number, dy: number) => void; pinch: (ratio: number) => void }) {
  const state = { dx: 0, dy: 0, apart: null as number | null, fingers: 0 };
  // Each time the number of fingers changes, the gesture carries on from where it is.
  const restart = (event: GestureResponderEvent, dx: number, dy: number) => {
    Object.assign(state, { dx, dy, apart: spread(event), fingers: event.nativeEvent.touches?.length ?? 1 });
  };
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (event) => restart(event, 0, 0),
    onPanResponderMove: (event, move) => {
      if ((event.nativeEvent.touches?.length ?? 1) !== state.fingers) restart(event, move.dx, move.dy);
      const apart = spread(event);
      if (apart !== null && state.apart) on.pinch(apart / state.apart);
      else on.drag(move.dx - state.dx, move.dy - state.dy);
      Object.assign(state, { dx: move.dx, dy: move.dy, apart });
    },
  });
}

/** The zoom slider: the start is the whole picture, the end four times closer (mirrored in Arabic and Urdu). */
function ZoomSlider({ zoom, min, onZoom }: { zoom: number; min: number; onZoom: (zoom: number) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const rtl = useIsRTL();
  const [width, setWidth] = useState(0);
  const [gesture] = useState(sliderGesture);
  useEffect(() => {
    gesture.configure({ width, rtl, onShare: (share) => onZoom(min + share * (MAX_ZOOM - min)) });
  });
  const share = (zoom - min) / (MAX_ZOOM - min);
  const step = (by: number) => onZoom(Math.min(MAX_ZOOM, Math.max(min, zoom + by)));
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('logoCrop.zoom')}
      accessibilityValue={{ min: Math.round(min * 100), max: MAX_ZOOM * 100, now: Math.round(zoom * 100), text: `${Math.round(zoom * 100)}%` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 0.25 : -0.25)}
      style={styles.slider}
      testID="logo-crop-zoom"
      {...gesture.responder.panHandlers}
    >
      {/* Only the track takes the finger, so a touch is measured along the track. */}
      <View pointerEvents="none" style={[styles.rail, styles.full, { backgroundColor: colors.divider }]} />
      <View pointerEvents="none" style={[styles.rail, { start: 0, width: `${share * 100}%`, backgroundColor: colors.primaryAction }]} />
      <View
        pointerEvents="none"
        style={[
          styles.thumb,
          { start: Math.max(0, share * width - 11), backgroundColor: neutrals.white, borderColor: colors.primaryAction },
        ]}
      />
    </View>
  );
}

export function LogoCropper({
  picture,
  saving,
  error,
  onCancel,
  onSave,
}: {
  /** The picture to crop; the crop is open while there is one. */
  picture: Picture | null;
  saving: boolean;
  error: unknown;
  onCancel: () => void;
  onSave: (view: CropView) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const stage = Math.max(200, Math.min(window.width - spacing.lg * 2, 360));
  const frame = stage - spacing.xl * 2;
  const [saved, setView] = useState<CropView>(() => centredView(frame, picture?.width ?? 1, picture?.height ?? 1, CAN_PAD));
  const view = atFrame(saved, frame);
  const update = (change: (v: CropView) => CropView) => setView((v) => change(atFrame(v, frame)));

  // On a computer the mouse wheel (and a trackpad's pinch) zooms too.
  const stageRef = useRef<View>(null);
  useEffect(() => {
    const node = stageRef.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !picture || !node?.addEventListener) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      setView((v) => zoomView(v, v.zoom * Math.exp(-event.deltaY / 400)));
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [picture]);

  const [responder] = useState<PanResponderInstance>(() =>
    stageGesture({
      drag: (dx, dy) => setView((v) => dragView(v, dx, dy)),
      pinch: (ratio) => setView((v) => zoomView(v, v.zoom * ratio)),
    }),
  );

  if (!picture) return null;
  const shown = shownSize(view);
  // The shade: a ring as wide as the stage around the round frame, dimming everything outside it.
  const shade = stage;
  const middle = stage / 2;

  return (
    // Its own window: what went wrong shows in it, not over the button of the page behind.
    <FooterErrorContext.Provider value={null}>
    <Modal visible transparent={false} animationType="fade" onRequestClose={onCancel}>
      <View
        style={[
          styles.page,
          { backgroundColor: theme.colors.background, paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg },
        ]}
        testID="logo-crop"
      >
        <View style={styles.head}>
          <Text variant="h3" align="center" accessibilityRole="header">
            {t('logoCrop.title')}
          </Text>
          <Text variant="small" color="textSecondary" align="center">
            {t('logoCrop.hint')}
          </Text>
        </View>
        <View
          ref={stageRef}
          // White, as in the circle: where a zoomed-out logo does not reach, and behind a see-through one.
          style={[styles.stage, { width: stage, height: stage, borderRadius: theme.radius.md, backgroundColor: neutrals.white }]}
          testID="logo-crop-stage"
          {...responder.panHandlers}
        >
          {/* The picture moves with the finger, so the stage keeps left and right as they are in every language. */}
          <DirectionView direction="ltr" style={StyleSheet.absoluteFill}>
            <Image
              source={{ uri: picture.uri }}
              style={{
                position: 'absolute',
                width: shown.width,
                height: shown.height,
                start: middle + view.x - shown.width / 2,
                top: middle + view.y - shown.height / 2,
              }}
              resizeMode="stretch"
              accessibilityIgnoresInvertColors
              testID="logo-crop-picture"
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                width: frame + shade * 2,
                height: frame + shade * 2,
                start: middle - frame / 2 - shade,
                top: middle - frame / 2 - shade,
                borderRadius: frame / 2 + shade,
                borderWidth: shade,
                borderColor: brandPalette.cropShade,
              }}
            />
            <View
              pointerEvents="none"
              testID="logo-crop-frame"
              style={{
                position: 'absolute',
                width: frame,
                height: frame,
                start: middle - frame / 2,
                top: middle - frame / 2,
                borderRadius: frame / 2,
                borderWidth: 2,
                borderColor: neutrals.white,
              }}
            />
          </DirectionView>
        </View>
        <View style={[styles.zoomRow, { width: stage }]}>
          <IconButton
            icon="zoomOut"
            variant="plain"
            accessibilityLabel={t('logoCrop.zoomOut')}
            onPress={() => update((v) => zoomView(v, v.zoom - 0.5))}
            testID="logo-crop-out"
          />
          <ZoomSlider zoom={view.zoom} min={view.min} onZoom={(zoom) => update((v) => zoomView(v, zoom))} />
          <IconButton
            icon="zoomIn"
            variant="plain"
            accessibilityLabel={t('logoCrop.zoomIn')}
            onPress={() => update((v) => zoomView(v, v.zoom + 0.5))}
            testID="logo-crop-in"
          />
        </View>
        <View style={[styles.actions, { width: stage }]}>
          <FormError error={error} />
          <Button label={t('common.save')} loading={saving} onPress={() => onSave(view)} testID="logo-crop-save" />
          <Button label={t('common.cancel')} variant="ghost" disabled={saving} onPress={onCancel} testID="logo-crop-cancel" />
        </View>
      </View>
    </Modal>
    </FooterErrorContext.Provider>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', gap: spacing.lg, paddingHorizontal: spacing.lg },
  head: { gap: spacing.xs, maxWidth: 360 },
  stage: { overflow: 'hidden', touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object,
  zoomRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  slider: { flex: 1, height: 36, justifyContent: 'center' },
  rail: { position: 'absolute', height: 4, borderRadius: 2 },
  full: { start: 0, end: 0 },
  thumb: { position: 'absolute', width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  actions: { gap: spacing.sm },
});
