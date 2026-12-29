import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { customerNo } from '@/features/customers/number';
import { useCustomerTag } from '@/features/customers/tags';
import { PetBadges, visitName } from '@/features/pets/VisitPet';
import { actionText, petOf, primaryAction } from '@/features/queue/actions';
import type { Appointment } from '@/features/queue/api';
import type { useQueueHandlers } from '@/features/queue/useQueueHandlers';
import { useVisitWhen } from '@/features/queue/visitText';
import { isRequest, visitPrice, visitServices } from '@/features/queue/visitServices';
import { minutesBetween } from '@/lib/dates';
import { formatDuration } from '@/lib/duration';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { semantic, spacing, useTheme } from '@/theme';
import { Button, StatusPill, Text } from '@/ui';

type Handlers = ReturnType<typeof useQueueHandlers>;

/** Visits on Home, one line each: the time (or how long they wait), who, what, and the next step. */
export function VisitLine({ item, now, handlers, main }: { item: Appointment; now: Date; handlers: Handlers; main?: boolean }) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business, role, employeeId } = useWorkspace();
  const tag = useCustomerTag(item.branch_id, item.customer_id);
  const request = isRequest(item);
  const action = request ? null : primaryAction(item.status, handlers.canPay(item), item.home_visits, petOf(item, { staff: role === 'staff', employeeId }));
  const name = visitName(item, t('queue.guest'));
  const services = visitServices(item).join(' + ');
  const waited = item.status === 'waiting' ? Math.max(0, minutesBetween(new Date(item.checked_in_at ?? item.scheduled_at), now)) : null;
  return (
    <View style={styles.row} testID={`home-queue-row-${item.id}`}>
      <Text variant={main ? 'h3' : 'h4'} weight="bold" tabular style={styles.time}>
        {waited !== null ? formatDuration(t, waited) : dates.at(new Date(item.scheduled_at), business.timezone, 'HH:mm')}
      </Text>
      <View style={styles.flex}>
        <Text weight="semibold">{tag.number ? `${name} · ${customerNo(tag.number)}` : name}</Text>
        <Text variant="small" color="textSecondary">
          {[services || t('queue.noServices'), item.employees?.full_name, services ? formatMoney(visitPrice(item)) : null].filter(Boolean).join(' · ')}
        </Text>
        {item.pets ? <PetBadges item={item} vaccinesOnly /> : null}
      </View>
      {request ? (
        <StatusPill tone="warning" label={t('requests.badge')} />
      ) : action ? (
        <Button
          label={t(actionText(action))}
          size="md"
          variant={main ? 'primary' : 'secondary'}
          loading={handlers.isBusy(item.id)}
          onPress={() => handlers.onAction(item, action)}
          testID={`home-queue-${action}-${item.id}`}
        />
      ) : (
        <StatusPill status={item.status} />
      )}
    </View>
  );
}

/** The stylist's next customer: the card in the salon's colour, with what to know about a pet and the next step. */
export function NextCustomerCard({ item, now, handlers }: { item: Appointment; now: Date; handlers: Handlers }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const visitWhen = useVisitWhen();
  const { business, employeeId } = useWorkspace();
  const request = isRequest(item);
  const action = request ? null : primaryAction(item.status, handlers.canPay(item), item.home_visits, petOf(item, { staff: true, employeeId }));
  return (
    <View style={[styles.next, { backgroundColor: colors.band, borderRadius: radius.card }]} testID={`home-queue-row-${item.id}`}>
      <Text variant="small" weight="semibold" color="onHeaderMuted">
        {`${t(item.status === 'in_progress' ? 'home.withYouNow' : 'home.yourNext')} · ${visitWhen(item, now, business.timezone)}`}
      </Text>
      <Text variant="h3" weight="bold" color="onHeader">
        {visitName(item, t('queue.guest'))}
      </Text>
      <Text color="onHeaderMuted">{[visitServices(item).join(' + ') || t('queue.noServices'), formatMoney(visitPrice(item))].join(' · ')}</Text>
      {item.pets ? <PetBadges item={item} /> : null}
      {item.pets?.allergies ? (
        <Text weight="semibold" style={[styles.know, { backgroundColor: semantic.warning.surface, color: semantic.warning.pressed }]}>
          {`${t('pets.fields.allergies')}: ${item.pets.allergies}`}
        </Text>
      ) : null}
      {request ? <StatusPill tone="warning" label={t('requests.badge')} /> : null}
      {action ? <Button label={t(actionText(action))} variant="dark" loading={handlers.isBusy(item.id)} onPress={() => handlers.onAction(item, action)} testID={`home-queue-${action}-${item.id}`} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.md, rowGap: spacing.sm, paddingVertical: spacing.md },
  time: { minWidth: 54 },
  flex: { flex: 1, minWidth: 110, gap: 2 },
  know: { borderRadius: 12, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, overflow: 'hidden' },
  next: { padding: spacing.lg, gap: spacing.sm },
});
