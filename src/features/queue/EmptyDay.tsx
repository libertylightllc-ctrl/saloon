import { useRouter } from 'expo-router';
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { bookingUrl } from '@/features/booking/api';
import type { BusinessDate } from '@/lib/dates';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { semantic, spacing, useTheme } from '@/theme';
import { Button, Card, Icon, SectionHeader, Text, useToast } from '@/ui';

import { useAvailableSlots } from './api';
import { DayStrip } from './DayStrip';
import { freeTimes } from './freeTimes';

/**
 * The Queue on a day nobody is booked yet (design step 2): add the one at the door, the next free half-hours to tap, and the way
 * to bookings that come by themselves. `person`: whose free times (a stylist's own, or the one picked in `people`); null: anyone's.
 */
export function EmptyDay({ today, now, person, onDay, people }: { today: BusinessDate; now: Date; person: string | null; onDay: (date: BusinessDate) => void; people?: ReactNode }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const toast = useToast();
  const { colors, radius } = useTheme();
  const { business, branch, role, rules } = useWorkspace();
  const books = can(role, 'book', rules);
  const slots = useAvailableSlots(branch.id, today, 30, person, books);
  const free = freeTimes(slots.data ?? [], now);
  const settings = (branch.settings ?? {}) as Record<string, unknown>;
  const url = settings.online_booking === true && branch.booking_slug ? bookingUrl(branch.booking_slug) : null;
  const time = (at: string | Date) => dates.at(at, business.timezone, 'HH:mm');

  const share = async () => {
    if (!url) return;
    if (Platform.OS === 'web' && typeof navigator.share !== 'function') {
      try {
        await navigator.clipboard.writeText(url);
        toast(t('booking.owner.copied'));
      } catch {
        router.push('/settings/branch');
      }
      return;
    }
    // Closed without sending: nothing to say.
    await Share.share({ message: url }).catch(() => undefined);
  };

  return (
    <View style={styles.page} testID="queue-empty-day">
      <DayStrip first={today} chosen={today} today={today} onChoose={(date) => date !== today && onDay(date)} />
      <View style={[styles.start, { backgroundColor: colors.band, borderRadius: radius.card }]}>
        <Text variant="h3" color="onHeader">
          {t('queue.emptyDay.title')}
        </Text>
        <Text color="onHeaderMuted">{t('queue.emptyDay.body')}</Text>
        <View style={styles.buttons}>
          {can(role, 'addToQueue') ? (
            <View style={styles.flex}>
              <Button label={t('queue.addWalkIn')} size="md" variant="dark" onPress={() => router.push({ pathname: '/appointment/new', params: { kind: 'walk_in' } })} testID="empty-walk-in" />
            </View>
          ) : null}
          {books ? (
            <View style={styles.flex}>
              <Button label={t('queue.newBooking')} size="md" variant="secondary" onPress={() => router.push({ pathname: '/appointment/new', params: { kind: 'booking' } })} testID="empty-booking" />
            </View>
          ) : null}
        </View>
      </View>
      {/* Someone picked who has no free time left: the people stay, to pick another. */}
      {!free.length && person ? people : null}
      {free.length ? (
        <View style={styles.block} testID="empty-free">
          <SectionHeader title={t('queue.emptyDay.free')} />
          {people}
          <Card style={styles.gap}>
            <View style={styles.now}>
              <Text variant="small" weight="bold" tabular style={{ color: semantic.error.pressed }}>
                {time(now)}
              </Text>
              <View style={[styles.line, { backgroundColor: semantic.error.main }]} />
            </View>
            {free.map((s) => (
              <Fragment key={s.starts_at}>
                <View style={styles.slot}>
                  <Text variant="small" weight="semibold" tabular color="textSecondary" style={styles.time}>
                    {time(s.starts_at)}
                  </Text>
                  <Pressable
                    onPress={() => router.push({ pathname: '/appointment/new', params: { kind: 'booking', date: today, at: s.starts_at, ...(person ? { employee: person } : {}) } })}
                    accessibilityRole="button"
                    accessibilityLabel={`${time(s.starts_at)}, ${t('queue.emptyDay.isFree')}`}
                    testID={`empty-slot-${s.slot}`}
                    style={({ pressed }) => [styles.free, { borderColor: colors.fieldLine }, pressed && styles.pressed]}
                  >
                    <Text weight="semibold" color="primaryText">
                      {t('queue.emptyDay.isFree')}
                    </Text>
                    <Icon name="plus" size={18} color={colors.primaryText} />
                  </Pressable>
                </View>
              </Fragment>
            ))}
          </Card>
        </View>
      ) : null}
      {url && role !== 'staff' ? (
        <Card style={styles.online}>
          <View style={[styles.icon, { backgroundColor: colors.primary50 }]}>
            <Icon name="link" size={20} color={colors.primaryText} />
          </View>
          <View style={styles.words}>
            <Text weight="semibold">{t('queue.emptyDay.online')}</Text>
            <Text variant="small" color="textSecondary">
              {t('queue.emptyDay.onlineBody')}
            </Text>
          </View>
          <Button label={t('booking.owner.share')} size="md" variant="secondary" onPress={() => void share()} testID="empty-share" />
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.lg },
  block: { gap: spacing.md },
  start: { padding: spacing.lg, gap: spacing.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  // As wide as its words, then sharing what is left: side by side when both fit on one line, else one under the other.
  flex: { flexGrow: 1, maxWidth: '100%' },
  gap: { gap: spacing.sm },
  now: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  line: { flex: 1, height: 2 },
  slot: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  time: { minWidth: 62 },
  free: { flex: 1, minHeight: 44, borderWidth: 1, borderStyle: 'dashed', borderRadius: 12, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  online: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  pressed: { opacity: 0.7 },
});
