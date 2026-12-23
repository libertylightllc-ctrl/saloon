import type { AreaShape, Pin } from '../geo';

export interface MapViewProps {
  /** Where the map opens when there is no pin and nothing drawn yet. */
  center: Pin;
  zoom?: number;
  pin?: Pin | null;
  /** A tap on the map, or the pin dragged. Left out: the map only shows. */
  onPin?: (pin: Pin) => void;
  /** The salon, marked with its own sign. */
  salon?: Pin | null;
  /** Areas to show, light. */
  areas?: AreaShape[];
  /** The corners of an area being drawn; each tap adds one (onPin). */
  drawing?: [number, number][];
  /** What the map shows, for people who can't see it. */
  label: string;
  /** The map can't be shown here: no connection to it, or a phone that can't draw it. */
  onFail?: () => void;
  testID?: string;
}
