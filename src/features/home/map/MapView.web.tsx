/**
 * The map on the website (Release 4): streets from OpenFreeMap drawn by MapLibre. A tap places the pin, which can also
 * be dragged; + and − zoom, and the arrow keys move the map. When it can't load, it says so and the page carries on
 * without it (onFail).
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { MAP_STYLE_URL } from '@/config/map';
import { spacing, useTheme } from '@/theme';
import { Icon, Skeleton, Text } from '@/ui';

import { roundPin } from '../geo';
import { loadMapLibre, type MapInstance, type MapLibre, type MarkerInstance } from './load.web';
import { areasData, boundsOf, drawingData, outline } from './shapes';
import type { MapViewProps } from './types';

export const MAP_AVAILABLE = true;

/** After this long without a map, the page goes on without it. */
const GIVE_UP_MS = 15_000;
const HEIGHT = 260;

const line = (color: string) => ({ 'line-color': color, 'line-width': 2 });
const fill = (color: string) => ({ 'fill-color': color, 'fill-opacity': 0.14 });

export function MapView(props: MapViewProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const box = useRef<HTMLDivElement | null>(null);
  const map = useRef<{
    lib: MapLibre;
    map: MapInstance;
    pin?: MarkerInstance;
    salon?: MarkerInstance;
  } | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  // The deeper of the look's two colours: the button's mint is too pale on the streets.
  const ink = theme.colors.primaryText;

  useEffect(() => {
    let gone = false;
    let ready = false;
    let instance: MapInstance | null = null;
    const fail = () => {
      if (gone || ready) return;
      gone = true;
      instance?.remove();
      setState('failed');
      latest.current.onFail?.();
    };
    const timer = setTimeout(fail, GIVE_UP_MS);
    void loadMapLibre()
      .then((lib) => {
        if (gone || !box.current) return;
        const { center, zoom, pin, label } = latest.current;
        const from = pin ?? center;
        instance = new lib.Map({
          container: box.current,
          style: MAP_STYLE_URL,
          center: [from.lng, from.lat],
          zoom: pin ? Math.max(zoom ?? 0, 14) : (zoom ?? 11),
          dragRotate: false,
          pitchWithRotate: false,
          attributionControl: { compact: true },
          locale: {
            'Map.Title': label,
            'Marker.Title': t('homeVisits.map.pin'),
            'NavigationControl.ZoomIn': t('homeVisits.map.zoomIn'),
            'NavigationControl.ZoomOut': t('homeVisits.map.zoomOut'),
            'AttributionControl.ToggleAttribution': t('homeVisits.map.about'),
          },
        });
        const m = instance;
        m.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right');
        // No streets at all (the map's address does not answer): go on without it. A missing piece later is only a gap.
        let styled = false;
        m.once('style.load', () => {
          styled = true;
        });
        m.on('error', () => {
          if (!styled) fail();
        });
        m.on('click', (e) => latest.current.onPin?.(roundPin(e.lngLat)));
        m.once('load', () => {
          if (gone) return;
          ready = true;
          clearTimeout(timer);
          m.addSource('areas', { type: 'geojson', data: areasData([], null) });
          m.addLayer({ id: 'areas-fill', type: 'fill', source: 'areas', paint: fill(ink) });
          m.addLayer({ id: 'areas-line', type: 'line', source: 'areas', paint: line(ink) });
          m.addSource('drawing', { type: 'geojson', data: drawingData([]) });
          m.addLayer({
            id: 'drawing-fill',
            type: 'fill',
            source: 'drawing',
            filter: ['==', ['geometry-type'], 'Polygon'],
            paint: fill(ink),
          });
          m.addLayer({
            id: 'drawing-line',
            type: 'line',
            source: 'drawing',
            filter: ['!=', ['geometry-type'], 'Point'],
            paint: line(ink),
          });
          m.addLayer({
            id: 'drawing-corners',
            type: 'circle',
            source: 'drawing',
            filter: ['==', ['geometry-type'], 'Point'],
            paint: { 'circle-radius': 6, 'circle-color': ink },
          });
          map.current = { lib, map: m };
          setState('ready');
        });
      })
      .catch(fail);
    return () => {
      clearTimeout(timer);
      if (!gone) instance?.remove();
      gone = true;
      map.current = null;
    };
    // The map is made once, in the language on screen; what it shows follows below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { pin, salon, areas, drawing } = props;
  const pinKey = pin ? `${pin.lat},${pin.lng}` : '';

  // The pin, and the map moved to it when it is set from outside (Use My Location, a saved address).
  useEffect(() => {
    const now = map.current;
    if (state !== 'ready' || !now) return;
    if (!pin) {
      now.pin?.remove();
      now.pin = undefined;
      return;
    }
    const at: [number, number] = [pin.lng, pin.lat];
    if (now.pin) {
      now.pin.setLngLat(at);
    } else {
      const marker = new now.lib.Marker({ color: ink, draggable: Boolean(latest.current.onPin) });
      marker.setLngLat(at).addTo(now.map);
      marker.on('dragend', () => latest.current.onPin?.(roundPin(marker.getLngLat())));
      now.pin = marker;
    }
    now.map.easeTo({ center: at, zoom: Math.max(now.map.getZoom(), 14) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, pinKey]);

  const shown = JSON.stringify([areas ?? [], salon ?? null]);
  useEffect(() => {
    const now = map.current;
    if (state !== 'ready' || !now) return;
    now.map.getSource('areas')?.setData(areasData(areas ?? [], salon));
    now.salon?.remove();
    now.salon = undefined;
    if (salon) {
      const sign = document.createElement('div');
      sign.style.cssText = `width:16px;height:16px;border-radius:50%;background:${theme.colors.surface};border:5px solid ${ink}`;
      now.salon = new now.lib.Marker({ element: sign })
        .setLngLat([salon.lng, salon.lat])
        .addTo(now.map);
    }
    // Every area in view, unless a pin is what the map is about.
    const points = (areas ?? []).flatMap((a) => outline(a, salon) ?? []);
    const bounds = boundsOf(points);
    if (bounds && !latest.current.pin)
      now.map.fitBounds(bounds, { padding: 24, duration: 0, maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, shown, ink]);

  const corners = JSON.stringify(drawing ?? []);
  useEffect(() => {
    if (state === 'ready')
      map.current?.map.getSource('drawing')?.setData(drawingData(JSON.parse(corners)));
  }, [state, corners]);

  if (state === 'failed')
    return (
      <View
        style={[
          styles.failed,
          { backgroundColor: theme.colors.inputFill, borderRadius: theme.radius.md },
        ]}
        testID="map-failed"
      >
        <Icon name="mapPin" size={20} color={theme.colors.textSecondary} />
        <Text color="textSecondary" style={styles.flex}>
          {t('homeVisits.map.failed')}
        </Text>
      </View>
    );
  return (
    <View
      style={[styles.box, { borderRadius: theme.radius.md, borderColor: theme.colors.border }]}
      testID={props.testID}
    >
      {/* MapLibre needs its own element, always left to right. */}
      <div
        ref={box}
        dir="ltr"
        data-map={state}
        style={{
          position: 'absolute',
          inset: 0,
          // The map's credit (OpenStreetMap asks for it) on one line.
          font: '10px/16px sans-serif',
          visibility: state === 'ready' ? 'visible' : 'hidden',
        }}
      />
      {state === 'loading' ? <Skeleton height={HEIGHT} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: HEIGHT, borderWidth: 1, overflow: 'hidden' },
  failed: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  flex: { flex: 1 },
});
