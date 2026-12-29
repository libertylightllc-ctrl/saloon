import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useHoursWords } from '@/features/hours/labels';
import { clockText } from '@/lib/clock';
import { semantic, spacing, useTheme, type ThemeColors } from '@/theme';
import { Text, type RowMover } from '@/ui';
import { EDGE } from '@/ui/scrollMath';

import { CalendarBlock } from './CalendarBlock';
import { columnKey, type CalendarView } from './columns';
import { blockBox, canDrag, dropAt, lanes, onShift, slotLabel, STEP, travelBlocks, type CalItem, type Column } from './layout';

export const TIME_WIDTH = 76;
/** Held at an edge this long, the table moves on by one person. */
const HOLD_MS = 550;

export interface GridProps {
  columns: Column[];
  items: CalItem[];
  view: CalendarView;
  bounds: { start: number; end: number };
  /** Minutes of each visit on this day. */
  span: (item: CalItem) => [number, number];
  /** Slots before this minute are past (null: none are). */
  pastUntil: number | null;
  nowMinute: number | null;
  columnWidth: number;
  row: number;
  rtl: boolean;
  /** Computers: how far the columns have moved sideways; the times stay in place. */
  moved?: Animated.Value;
  /** Computers: moves the columns while a booking is held at an edge. */
  mover?: RefObject<RowMover | null>;
  /** Computers: booked visits can be dragged. */
  dragging: boolean;
  /** Who may move this visit (a stylist: their own). */
  mayMove: (item: CalItem) => boolean;
  /** A stylist moves their own visits to another time only: they stay in their column. */
  lockColumn: (item: CalItem) => boolean;
  canNew: (column: Column) => boolean;
  onNew: (column: Column, start: number) => void;
  onOpen: (item: CalItem) => void;
  onMove: (item: CalItem, column: Column, start: number) => void;
}

/** Every second hour has a light band. */
const band = (minute: number) => Math.floor(minute / 60) % 2 === 1;

/** Time nobody works: darker, with slanted stripes (a browser; the phone apps show it darker). The tile fits the rows. */
const offTime = (colors: ThemeColors): ViewStyle => ({
  backgroundColor: colors.gridOff,
  ...(Platform.OS === 'web'
    ? ({
        backgroundImage: `linear-gradient(135deg, ${colors.gridOffStripe} 12.5%, transparent 12.5%, transparent 50%, ${colors.gridOffStripe} 50%, ${colors.gridOffStripe} 62.5%, transparent 62.5%)`,
        backgroundSize: '10px 10px',
        backgroundOrigin: 'border-box',
      } as ViewStyle)
    : null),
});

/** The day's time grid: times down the side, a column per person or room, shifts shaded, visits as blocks. */
export function CalendarGrid(p: GridProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors } = theme;
  const words = useHoursWords();
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  // A booking held at an edge: the table goes on by one person, and again while it is held there (owner, 29 Dec 2026). The booking
  // stays under the mouse, so what the table moved counts as part of the way it was dragged.
  const held = useRef<{ from: number; x: number; timer?: ReturnType<typeof setInterval> } | null>(null);
  const letGo = () => {
    clearInterval(held.current?.timer);
    held.current = null;
  };
  useEffect(() => letGo, []);
  const passed = () => (held.current && p.mover?.current ? (p.mover.current.at() - held.current.from) * (p.rtl ? -1 : 1) : 0);
  const follow = (id: string, move: { dx: number; dy: number; x: number }) => {
    const mover = p.mover?.current;
    const now = (held.current ??= { from: mover?.at() ?? 0, x: move.x });
    now.x = move.x;
    const show = () => setDrag({ id, dx: move.dx + passed(), dy: move.dy });
    clearInterval(now.timer);
    now.timer = undefined;
    if (mover?.edge(move.x)) {
      now.timer = setInterval(() => {
        const way = p.mover?.current?.edge(now.x);
        if (!way) return clearInterval(now.timer);
        p.mover?.current?.by(way);
        show();
      }, HOLD_MS);
    }
    show();
  };
  const rows = (p.bounds.end - p.bounds.start) / STEP;
  const height = rows * p.row;
  const size = { column: p.columnWidth, row: p.row, columns: p.columns.length };

  const target = (item: CalItem, move: { dx: number; dy: number }) => {
    const from = p.columns.findIndex((c) => c.key === columnKey(item, p.view));
    const [start, end] = p.span(item);
    const hit = dropAt({ column: from, start }, move, size, p.bounds, end - start, p.rtl);
    return { ...hit, column: p.lockColumn(item) ? from : hit.column };
  };

  return (
    <View>
      <View style={[styles.row, styles.table, { borderColor: colors.gridLine }]}>
        <Animated.View
          style={[styles.times, { height, backgroundColor: colors.surface }, p.moved ? { transform: [{ translateX: p.moved }] } : null]}
          testID="cal-times"
        >
          {Array.from({ length: rows }, (_, r) => {
            const minute = p.bounds.start + r * STEP;
            return minute % 60 === 0 ? (
              <View
                key={r}
                style={[styles.hourCell, { top: r * p.row, height: p.row * 2, borderColor: colors.gridLine, backgroundColor: band(minute) ? colors.gridBand : colors.surface }]}
              >
                <Text variant="hour" tabular style={{ textAlign: p.rtl ? 'left' : 'right' }} numberOfLines={2}>
                  {clockText(slotLabel(minute))}
                </Text>
              </View>
            ) : null;
          })}
        </Animated.View>
        {p.columns.map((col, ci) => {
          const slotLine = (minute: number) => (minute % 60 === 0 ? colors.gridLine : colors.gridLineSoft);
          const inColumn = p.items.filter((i) => columnKey(i, p.view) === col.key);
          const placed = lanes(inColumn.map((i) => ({ id: i.id, start: p.span(i)[0], end: p.span(i)[1] })));
          const ghost = drag ? inColumn.find((i) => i.id === drag.id) : undefined;
          return (
            <View
              key={col.key}
              style={[styles.column, ci === p.columns.length - 1 && styles.last, { width: p.columnWidth, height, borderColor: colors.gridLine, backgroundColor: colors.surface }, ghost && styles.lifted]}
              testID={`cal-body-${col.key}`}
            >
              {Array.from({ length: rows }, (_, r) => {
                const minute = p.bounds.start + r * STEP;
                const off = !onShift(col.shift, minute, minute + STEP);
                const pause = col.breaks?.find((b) => b.from_min < minute + STEP && minute < b.to_min);
                const past = p.pastUntil !== null && minute < p.pastUntil;
                const style = [
                  styles.slot,
                  { top: r * p.row, height: p.row, borderColor: slotLine(minute) },
                  band(minute) ? { backgroundColor: colors.gridBand } : null,
                  off || pause ? offTime(colors) : null,
                ];
                if (off) {
                  return <View key={r} style={style} accessibilityLabel={t(col.closed || col.kind !== 'staff' ? 'queue.calendar.closed' : 'queue.calendar.notOnShift')} />;
                }
                if (pause) return <View key={r} style={style} accessibilityLabel={words.breakName(pause)} />;
                if (past || !p.canNew(col)) return <View key={r} style={style} />;
                return (
                  <Pressable
                    key={r}
                    style={({ hovered }: { hovered?: boolean }) => [...style, hovered ? { backgroundColor: colors.primary50 } : null]}
                    onPress={() => p.onNew(col, minute)}
                    accessibilityRole="button"
                    accessibilityLabel={t('queue.calendar.newAt', { time: clockText(slotLabel(minute)), name: col.name })}
                    testID={`cal-slot-${col.key}-${slotLabel(minute)}`}
                  />
                );
              })}
              {col.breaks?.map((b) => {
                const from = Math.max(b.from_min, p.bounds.start);
                if (from >= Math.min(b.to_min, p.bounds.end)) return null;
                return (
                  <View
                    key={`${b.key}-${b.from_min}-${b.employee_id ?? ''}`}
                    pointerEvents="none"
                    style={[styles.pause, blockBox(from, b.to_min, p.bounds, p.row), { borderColor: colors.gridLine }]}
                    testID={`cal-break-${col.key}-${b.key}`}
                  >
                    <Text variant="small" weight="semibold" align="center" numberOfLines={1} style={[styles.label, { backgroundColor: colors.surface }]}>
                      {words.breakName(b)}
                    </Text>
                  </View>
                );
              })}
              {/* The way to a home visit and back: busy, so it is drawn, but it is not the visit. */}
              {travelBlocks(inColumn.map((item) => ({ item, start: p.span(item)[0], end: p.span(item)[1] })))
                .map((r) => ({ start: Math.max(r.start, p.bounds.start), end: Math.min(r.end, p.bounds.end) }))
                .filter((r) => r.end > r.start)
                .map((r) => (
                  <View
                    key={`travel-${r.start}`}
                    pointerEvents="none"
                    style={[styles.pause, blockBox(r.start, r.end, p.bounds, p.row), { borderColor: colors.gridLine, backgroundColor: colors.primary100 }]}
                    testID={`cal-travel-${col.key}-${slotLabel(r.start)}`}
                  >
                    <Text variant="small" weight="semibold" align="center" numberOfLines={1}>
                      {t('homeVisits.travel')}
                    </Text>
                  </View>
                ))}
              {p.nowMinute !== null && p.nowMinute >= p.bounds.start && p.nowMinute <= p.bounds.end ? (
                <View
                  pointerEvents="none"
                  testID="calendar-now"
                  style={[styles.now, { top: ((p.nowMinute - p.bounds.start) / STEP) * p.row, backgroundColor: semantic.error.main }]}
                />
              ) : null}
              {inColumn.map((item) => {
                const [start, end] = p.span(item);
                const box = blockBox(start, end, p.bounds, p.row);
                const lane = placed.get(item.id) ?? { lane: 0, of: 1 };
                const moving = drag?.id === item.id;
                return (
                  <CalendarBlock
                    key={item.id}
                    item={item}
                    start={start}
                    end={end}
                    beside={lane.of > 1}
                    box={{
                      top: box.top,
                      height: box.height,
                      start: `${(lane.lane * 100) / lane.of}%`,
                      width: `${100 / lane.of}%`,
                      zIndex: moving ? 20 : 1,
                      opacity: moving ? 0.85 : 1,
                      transform: moving ? [{ translateX: drag.dx }, { translateY: drag.dy }] : undefined,
                    }}
                    draggable={p.dragging && canDrag(item) && p.mayMove(item)}
                    onPress={() => p.onOpen(item)}
                    onDrag={(move) => {
                      if (move) return follow(item.id, move);
                      letGo();
                      setDrag(null);
                    }}
                    onDrop={(move) => {
                      const hit = target(item, { dx: move.dx + passed(), dy: move.dy });
                      const column = p.columns[hit.column];
                      if (column && (hit.start !== start || column.key !== col.key)) p.onMove(item, column, hit.start);
                    }}
                  />
                );
              })}
              {ghost && drag ? <Ghost {...{ item: ghost, drag, p, ci, target }} /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** The names on top of the columns (kept in view while the times scroll), with "Day Off" under someone not working. With arrows in the bar, every
 * name keeps free space for one on both sides. */
export function ColumnHeads({ columns, columnWidth, moved, arrows }: { columns: Column[]; columnWidth: number; moved: Animated.Value; arrows: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.row, styles.heads, { backgroundColor: colors.band }]}>
      <Animated.View style={[styles.times, { backgroundColor: colors.band, transform: [{ translateX: moved }] }]} />
      {columns.map((c) => (
        <View key={c.key} style={[styles.head, { width: columnWidth, borderColor: colors.gridLine }, arrows && styles.clear]} testID={`cal-col-${c.key}`}>
          <Text weight="bold" color="onBand" align="center">
            {c.name}
          </Text>
          {c.leave ? (
            <Text variant="small" weight="semibold" color="onBandMuted" align="center" testID={`cal-col-${c.key}-leave`}>
              {t(`leave.on.${c.leave}`)}
            </Text>
          ) : c.shift === 'off' && !c.closed ? (
            <Text variant="small" weight="semibold" color="onBandMuted" align="center">
              {t('queue.calendar.dayOff')}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** Where a dragged visit would land: an outline on the slot, drawn in the column it started from. */
function Ghost({
  item,
  drag,
  p,
  ci,
  target,
}: {
  item: CalItem;
  drag: { dx: number; dy: number };
  p: GridProps;
  ci: number;
  target: (item: CalItem, move: { dx: number; dy: number }) => { column: number; start: number };
}) {
  const theme = useTheme();
  const [start, end] = p.span(item);
  const hit = target(item, drag);
  const box = blockBox(hit.start, hit.start + (end - start), p.bounds, p.row);
  const offset = (hit.column - ci) * p.columnWidth * (p.rtl ? -1 : 1);
  return (
    <View
      pointerEvents="none"
      style={[
        styles.ghost,
        { top: box.top, height: box.height, borderColor: theme.colors.primary500, transform: [{ translateX: offset }] },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  // Over the columns that move under it.
  times: { width: TIME_WIDTH, zIndex: 10 },
  heads: { minHeight: 44 },
  head: { paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, gap: 2, borderStartWidth: 1, justifyContent: 'center' },
  clear: { paddingHorizontal: EDGE + 6 },
  table: { borderBottomWidth: 1, borderTopWidth: 1 },
  // An hour's name stands in its own cell, under the hour's line.
  hourCell: { position: 'absolute', start: 0, end: 0, borderTopWidth: 1, paddingTop: 3, paddingHorizontal: spacing.xs + 2 },
  column: { borderStartWidth: 1, position: 'relative' },
  last: { borderEndWidth: 1 },
  // The booking someone drags is over the other people's columns, and under the times.
  lifted: { zIndex: 5 },
  slot: { position: 'absolute', start: 0, end: 0, borderTopWidth: 1 },
  pause: { position: 'absolute', start: 0, end: 0, borderTopWidth: 1, borderBottomWidth: 1, borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.xs, overflow: 'hidden' },
  label: { paddingHorizontal: spacing.sm, borderRadius: 4, overflow: 'hidden' },
  now: { position: 'absolute', start: 0, end: 0, height: 3, zIndex: 5 },
  ghost: { position: 'absolute', start: 2, end: 2, borderWidth: 2, borderStyle: 'dashed', borderRadius: 8, zIndex: 15 },
});
