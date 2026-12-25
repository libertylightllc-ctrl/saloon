/**
 * A bath that runs late (Release 6B): the groomer's next booking would start late too. It is only said, never moved; the
 * front desk can open that booking's Move sheet from here. `short`: above the calendar's grid, which keeps its room.
 */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, StatusPill, Text } from '@/ui';

import { useLateBaths } from './pairApi';

export function LateBaths({ short }: { short?: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { business, branch, role } = useWorkspace();
  const late = useLateBaths(branch.id, branch.mode === 'pets');
  if (!late.data?.length) return null;
  const at = (iso: string) => dates.at(iso, business.timezone, 'HH:mm');
  const cards = (
    <View style={styles.stack}>
      {late.data.map((l) => (
        <Card key={l.id} variant="outlined" style={styles.card} testID={`late-bath-${l.pet}`}>
          <StatusPill tone="warning" label={t('pets.late.title')} />
          <Text variant={short ? 'small' : undefined}>
            {t('pets.late.text', { pet: l.pet ?? t('pets.visit.guest'), staff: l.staff_name, time: at(l.groom_ends_at), customer: l.next_customer ?? t('queue.guest'), next: at(l.next_at), n: l.late_min })}
          </Text>
          {short ? null : (
            <Text variant="small" color="textSecondary">
              {t('pets.late.hint')}
            </Text>
          )}
          {role === 'staff' ? null : (
            <Button
              label={t('pets.late.move')}
              icon="calendarClock"
              size="sm"
              variant="outline"
              onPress={() => router.push({ pathname: '/queue', params: { move: l.next_id } })}
              testID="late-bath-move"
            />
          )}
        </Card>
      ))}
    </View>
  );
  return short ? <ScrollView style={styles.short}>{cards}</ScrollView> : cards;
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  card: { gap: spacing.sm, alignItems: 'flex-start' },
  // More than one late bath scrolls here.
  short: { flexGrow: 0, flexShrink: 0, maxHeight: 176 },
});
