import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { useHoursWords } from '@/features/hours/labels';
import { clockText } from '@/lib/clock';
import { semantic, spacing, useTheme } from '@/theme';
import { Text } from '@/ui';

import { CalendarBlock } from './CalendarBlock';
import { columnKey, type CalendarView } from './columns';
import { blockBox, canDrag, dropAt, lanes, onShift, slotLabel, STEP, travelBlocks, type CalItem, type Column } from './layout';

export const TIME_WIDTH = 60;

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

/** The day's time grid: times down the side, a column per person or room, shifts shaded, visits as blocks. */
export function CalendarGrid(p: GridProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors } = theme;
  const words = useHoursWords();
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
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
      <View style={styles.row}>
        <Animated.View
          style={[styles.times, { height, backgroundColor: colors.background }, p.moved ? { transform: [{ translateX: p.moved }] } : null]}
          testID="cal-times"
        >
          {Array.from({ length: rows }, (_, r) => {
            const minute = p.bounds.start + r * STEP;
            return minute % 60 === 0 ? (
              <Text
                key={r}
                variant="micro"
                color="textSecondary"
                tabular
                style={[styles.time, { top: r * p.row, textAlign: p.rtl ? 'left' : 'right' }, r === 0 && styles.firstTime]}
                numberOfLines={2}
              >
                {clockText(slotLabel(minute))}
              </Text>
            ) : null;
          })}
        </Animated.View>
        {p.columns.map((col, ci) => {
          const inColumn = p.items.filter((i) => columnKey(i, p.view) === col.key);
          const placed = lanes(inColumn.map((i) => ({ id: i.id, start: p.span(i)[0], end: p.span(i)[1] })));
          const ghost = drag ? inColumn.find((i) => i.id === drag.id) : undefined;
          return (
            <View
              key={col.key}
              style={[styles.column, { width: p.columnWidth, height, borderColor: colors.divider }]}
              testID={`cal-body-${col.key}`}
            >
              {Array.from({ length: rows }, (_, r) => {
                const minute = p.bounds.start + r * STEP;
                const off = !onShift(col.shift, minute, minute + STEP);
                const pause = col.breaks?.find((b) => b.from_min < minute + STEP && minute < b.to_min);
                const past = p.pastUntil !== null && minute < p.pastUntil;
                const style = [
                  styles.slot,
                  { top: r * p.row, height: p.row, borderColor: colors.divider },
                  minute % 60 === 0 ? styles.hour : null,
                  off || pause ? { backgroundColor: colors.neutral.n20 } : null,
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
                    style={[styles.pause, blockBox(from, b.to_min, p.bounds, p.row), { borderColor: colors.border }]}
                    testID={`cal-break-${col.key}-${b.key}`}
                  >
                    <Text variant="micro" color="textSecondary" align="center" numberOfLines={1}>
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
                    style={[styles.pause, blockBox(r.start, r.end, p.bounds, p.row), { borderColor: colors.border, backgroundColor: colors.primary50 }]}
                    testID={`cal-travel-${col.key}-${slotLabel(r.start)}`}
                  >
                    <Text variant="micro" color="textSecondary" align="center" numberOfLines={1}>
                      {t('homeVisits.travel')}
                    </Text>
                  </View>
                ))}
              {p.nowMinute !== null && p.nowMinute >= p.bounds.start && p.nowMinute <= p.bounds.end ? (
                <View
                  pointerEvents="none"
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
                    onDrag={(move) => setDrag(move ? { id: item.id, ...move } : null)}
                    onDrop={(move) => {
                      const hit = target(item, move);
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

/** The names on top of the columns (kept in view while the times scroll), with "Day Off" under someone not working. */
export function ColumnHeads({ columns, columnWidth, moved }: { columns: Column[]; columnWidth: number; moved: Animated.Value }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.row, styles.heads, { backgroundColor: colors.background, borderBottomColor: colors.divider }]}>
      <Animated.View style={[styles.times, { backgroundColor: colors.background, transform: [{ translateX: moved }] }]} />
      {columns.map((c) => (
        <View key={c.key} style={[styles.head, { width: columnWidth }]} testID={`cal-col-${c.key}`}>
          <Text weight="semibold" numberOfLines={1} align="center">
            {c.name}
          </Text>
          {c.leave ? (
            <Text variant="micro" color="textSecondary" align="center" testID={`cal-col-${c.key}-leave`}>
              {t(`leave.on.${c.leave}`)}
            </Text>
          ) : c.shift === 'off' && !c.closed ? (
            <Text variant="micro" color="textSecondary" align="center">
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
  heads: { borderBottomWidth: StyleSheet.hairlineWidth },
  head: { paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, gap: 2 },
  time: { position: 'absolute', start: 0, end: spacing.sm, marginTop: -7 },
  // The first hour sits just under the top edge instead of half above it, so it is not cut off.
  firstTime: { marginTop: 2 },
  column: { borderStartWidth: StyleSheet.hairlineWidth, position: 'relative' },
  slot: { position: 'absolute', start: 0, end: 0, borderTopWidth: StyleSheet.hairlineWidth, borderStyle: 'dotted' },
  hour: { borderStyle: 'solid' },
  pause: { position: 'absolute', start: 0, end: 0, borderTopWidth: 1, borderBottomWidth: 1, borderStyle: 'dashed', justifyContent: 'center', paddingHorizontal: spacing.xs, overflow: 'hidden' },
  now: { position: 'absolute', start: 0, end: 0, height: 2, zIndex: 5 },
  ghost: { position: 'absolute', start: 2, end: 2, borderWidth: 2, borderStyle: 'dashed', borderRadius: 8, zIndex: 15 },
});
