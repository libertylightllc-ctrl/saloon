import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { semantic, spacing, useTheme } from '@/theme';
import { Card, ScrollRow, Text } from '@/ui';

import type { ReportView } from './definitions';

/** The least width of a column: the first, one of numbers, one of words (names, a reason). They share what is left. */
const FIRST = 150;
const NUMBER = 104;
const WORDS = 140;
/** Clear space between two columns. */
const GAP = spacing.lg;
/** The names of the columns: the arrows stay beside them. */
const HEAD = 48;
const NUMBERED = /^C-[\u2060\d]+$/;
/** Rows drawn on screen; the PDF and CSV always hold them all. */
const SHOWN = 200;

/** The report's rows, over the full width of the card. Wider than a phone, so there it scrolls sideways, with the arrow. */
export function ReportTable({
  view,
  onRow,
}: {
  view: Pick<ReportView, 'columns' | 'rows' | 'empty'>;
  /** Opens a row's customer. */
  onRow?: (customerId: string) => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const rows = view.rows.slice(0, SHOWN);
  const least = (i: number) => (i === 0 ? FIRST : view.columns[i]?.numeric ? NUMBER : WORDS);
  const width = view.columns.reduce((n, _, i) => n + least(i), GAP * (view.columns.length - 1));
  const column = (i: number) => ({ flexGrow: least(i), flexShrink: 0, flexBasis: least(i) });
  const tone = (t?: 'error' | 'warning') => (t ? semantic[t].main : theme.colors.text);

  return (
    <Card variant="outlined" padding={0} style={styles.card}>
      <ScrollRow contentContainerStyle={styles.scroll} headHeight={HEAD}>
        <View style={[styles.table, { minWidth: width }]} testID="report-table">
          <View style={[styles.row, styles.head, { borderColor: theme.colors.divider }]}>
            {view.columns.map((c, i) => (
              <Text
                key={c.label}
                variant="small"
                color="textSecondary"
                align={c.numeric ? 'end' : 'start'}
                style={column(i)}
                numberOfLines={2}
              >
                {c.label}
              </Text>
            ))}
          </View>
          {rows.map((r) => (
            <Pressable
              key={r.id}
              disabled={!onRow || !r.customerId}
              onPress={() => r.customerId && onRow?.(r.customerId)}
              accessibilityRole={onRow && r.customerId ? 'link' : undefined}
              style={({ pressed }) => [
                styles.row,
                { borderColor: theme.colors.divider },
                pressed && styles.pressed,
              ]}
              testID={`report-row-${r.id}`}
            >
              {r.cells.map((cell, i) => (
                <Text
                  key={i}
                  variant={i === 0 ? 'bodyStrong' : 'small'}
                  color={i === 0 && onRow && r.customerId ? 'primaryText' : undefined}
                  tabular={view.columns[i]?.numeric}
                  align={view.columns[i]?.numeric ? 'end' : 'start'}
                  style={[column(i), i > 0 && r.tone ? { color: tone(r.tone) } : null]}
                  // A customer's number stays on one line; names are never cut.
                  numberOfLines={NUMBERED.test(cell) ? 1 : undefined}
                >
                  {cell}
                </Text>
              ))}
            </Pressable>
          ))}
          {view.rows.length > SHOWN ? (
            <Text variant="small" color="textSecondary" style={styles.empty} testID="report-more">
              {t('reports.moreRows', { shown: SHOWN, total: view.rows.length })}
            </Text>
          ) : null}
          {view.rows.length === 0 ? (
            <Text color="textSecondary" style={styles.empty} testID="report-empty">
              {view.empty}
            </Text>
          ) : null}
        </View>
      </ScrollRow>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  scroll: { padding: spacing.lg, flexGrow: 1 },
  table: { flexGrow: 1 },
  row: {
    flexDirection: 'row',
    gap: GAP,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  head: { paddingTop: 0 },
  pressed: { opacity: 0.7 },
  empty: { paddingVertical: spacing.lg },
});
