/**
 * MapLibre, loaded the first time someone opens a map: its style sheet and its script from our own website, then its
 * worker and the writing of right-to-left names. A failed load is tried again at the next map.
 */
import { MAP_FILES } from '@/config/map';

/** The few parts of MapLibre this app uses. */
export interface MapMouse {
  lngLat: { lng: number; lat: number };
}
export interface GeoSource {
  setData: (data: unknown) => void;
}
export interface MapInstance {
  on: (event: string, handler: (e: MapMouse) => void) => void;
  once: (event: string, handler: () => void) => void;
  remove: () => void;
  addControl: (control: unknown, position?: string) => void;
  addSource: (id: string, source: unknown) => void;
  addLayer: (layer: unknown) => void;
  getSource: (id: string) => GeoSource | undefined;
  easeTo: (options: { center: [number, number]; zoom?: number }) => void;
  fitBounds: (bounds: [[number, number], [number, number]], options: unknown) => void;
  getZoom: () => number;
  getCanvas: () => HTMLCanvasElement;
}
export interface MarkerInstance {
  setLngLat: (at: [number, number]) => MarkerInstance;
  getLngLat: () => { lng: number; lat: number };
  addTo: (map: MapInstance) => MarkerInstance;
  on: (event: string, handler: () => void) => void;
  remove: () => void;
}
export interface MapLibre {
  Map: new (options: unknown) => MapInstance;
  Marker: new (options: unknown) => MarkerInstance;
  NavigationControl: new (options: unknown) => unknown;
  setWorkerUrl: (url: string) => void;
  setRTLTextPlugin: (url: string, lazy: boolean) => Promise<void>;
  getRTLTextPluginStatus: () => string;
}

let loading: Promise<MapLibre> | null = null;

function addTag(tag: HTMLLinkElement | HTMLScriptElement): Promise<void> {
  return new Promise((resolve, reject) => {
    tag.onload = () => resolve();
    tag.onerror = () => {
      tag.remove();
      reject(new Error('map_files'));
    };
    document.head.appendChild(tag);
  });
}

async function load(): Promise<MapLibre> {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = `${MAP_FILES}/maplibre-gl.css`;
  const script = document.createElement('script');
  script.src = `${MAP_FILES}/maplibre-gl.js`;
  await Promise.all([addTag(css), addTag(script)]);
  const lib = (window as unknown as { maplibregl?: MapLibre }).maplibregl;
  if (!lib) throw new Error('map_files');
  lib.setWorkerUrl(`${window.location.origin}${MAP_FILES}/maplibre-gl-worker.js`);
  if (lib.getRTLTextPluginStatus() === 'unavailable')
    // Lazily: only when a name in Arabic, Persian or Hebrew letters is on the map.
    void lib.setRTLTextPlugin(`${window.location.origin}${MAP_FILES}/rtl-text.js`, true);
  return lib;
}

export function loadMapLibre(): Promise<MapLibre> {
  loading ??= load().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
