/**
 * Suggested Holidays: the coming year's public holidays of the salon's country. Nothing is added by itself: a tap opens
 * the Special Hours form with the day filled in. Days that depend on the moon are marked as estimated.
 */
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { Allowed } from '@/features/auth/Allowed';
import { branchToday } from '@/lib/branchDay';
import { spacing } from '@/theme';
import { EmptyState, HeaderBand, ListRow, QueryState, Screen, StatusPill, Text } from '@/ui';

import { useBranchHours } from './api';
import { loadHolidays } from './holidays/load';
import { suggestHolidays } from './holidays/suggest';
import { useHoursWords } from './labels';

export function HolidaysScreen() {
  return (
    <Allowed cap="manageHours">
      <Holidays />
    </Allowed>
  );
}

function Holidays() {
  const { t } = useTranslation();
  const router = useRouter();
  const words = useHoursWords();
  const { business, branch } = useWorkspace();
  const today = branchToday(business.timezone);
  const hours = useBranchHours(branch.id);
  const lists = useQuery({ queryKey: ['holidays', business.country_code], staleTime: Infinity, queryFn: () => loadHolidays(business.country_code) });
  const suggested = useMemo(() => (lists.data ? suggestHolidays(lists.data.rows, lists.data.names, today) : []), [lists.data, today]);
  const added = (key: string, from: string) => (hours.data?.special ?? []).some((s) => s.holiday === key && (s.repeats || s.from.slice(0, 4) === from.slice(0, 4)));

  return (
    <Screen header={<HeaderBand title={t('hours.holidays.title')} subtitle={branch.name} onBack />}>
      <View style={styles.body}>
        <Text color="textSecondary">{t('hours.holidays.hint')}</Text>
        <QueryState query={lists} isEmpty={() => suggested.length === 0} empty={<EmptyState illustration="no-results" message={t('hours.holidays.none')} />}>
          {() => (
            <View style={styles.list}>
              {suggested.map((h) => {
                const done = added(h.key, h.from);
                return (
                  <ListRow
                    key={`${h.key}-${h.from}`}
                    testID={`holiday-${h.key}-${h.from}`}
                    title={words.holidayName(h.names) ?? h.key}
                    meta={[words.days(h.from, h.to)]}
                    badges={
                      done || h.estimated ? (
                        <View style={styles.badges}>
                          {done ? <StatusPill tone="success" label={t('hours.holidays.added')} /> : null}
                          {h.estimated ? <StatusPill tone="warning" label={t('hours.estimated')} /> : null}
                        </View>
                      ) : undefined
                    }
                    chevron
                    onPress={() =>
                      router.push({
                        pathname: '/hours/edit',
                        params: { holiday: h.key, names: JSON.stringify(h.names), from: h.from, to: h.to, estimated: h.estimated ? '1' : '0', fixed: h.fixed ? '1' : '0' },
                      })
                    }
                  />
                );
              })}
            </View>
          )}
        </QueryState>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  list: { gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
