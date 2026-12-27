import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { FlagBadges } from '@/features/customers/FlagBadges';
import { MemberBadge } from '@/features/customers/MemberBadge';
import { customerNo } from '@/features/customers/number';
import { useCustomerTag } from '@/features/customers/tags';
import { VisitBadges, VisitGuests } from '@/features/groups/VisitGuests';
import { VisitPlace } from '@/features/home/VisitPlace';
import { PetBadges, VisitPet } from '@/features/pets/VisitPet';
import { useWorkspace } from '@/features/auth/session';
import { useTerms } from '@/features/mode/useTerms';
import { usePairLines } from '@/features/pets/usePairLines';
import { formatMoney } from '@/lib/money';
import { semantic, spacing, useTheme, useThemeMode } from '@/theme';
import { Avatar, Button, Card, Icon, StatusPill, Text } from '@/ui';

import type { Appointment } from './api';
import { actionText, petOf, primaryAction, type RowAction } from './actions';
import { AnswerButtons, type OnAnswer } from './RequestsCard';
import { FreeLine } from './FreeLine';
import { SendBookingMessage } from './SendBookingMessage';
import { cancelledAfterStart } from './startedVisit';
import { VisitPolicy } from './VisitPolicy';
import { addOnsOf, isRequest, visitPrice } from './visitServices';
import { useVisitWhen } from './visitText';

/**
 * Tablets and computers: the visit picked in the queue, beside the list (Option B) — who, when, what, with whom,
 * notes and deposit, and its actions (the main one, the customer's record, and the rest under More actions).
 */
export function VisitPanel({
  item,
  now,
  timeZone,
  busy,
  onAction,
  onMore,
  canSell,
  onMove,
  onAnswer,
}: {
  item: Appointment | null;
  now: Date;
  timeZone: string;
  busy: boolean;
  onAction: (item: Appointment, action: RowAction) => void;
  onMore: (item: Appointment) => void;
  canSell: boolean;
  /** Release 1: Move, when this login may move this booking. */
  onMove?: (item: Appointment) => void;
  /** Release 7: Confirm and Decline a request; left out for a stylist. */
  onAnswer?: OnAnswer;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const terms = useTerms();
  const { mode } = useThemeMode();
  const visitWhen = useVisitWhen();
  const { role, employeeId } = useWorkspace();
  const me = { staff: role === 'staff', employeeId };
  const pair = usePairLines(item, timeZone);
  // The customer's number and Member badge under her name (Release 3.1, H 27 and 30).
  const tag = useCustomerTag(item?.branch_id ?? '', item?.customer_id);

  if (!item) {
    return (
      <Card variant="outlined" style={styles.empty}>
        <Icon name="users" size={28} color={theme.colors.textSecondary} />
        <Text color="textSecondary" align="center">
          {t('queue.pickVisit')}
        </Text>
      </Card>
    );
  }

  const name = item.customer_name ?? t('queue.guest');
  const request = isRequest(item);
  const action = request ? null : primaryAction(item.status, canSell, item.home_visits, petOf(item, me));
  const total = visitPrice(item);
  const stopped = cancelledAfterStart(item);
  const staff = [item.employees?.full_name ?? terms.anyStaff, item.rooms?.name]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card style={styles.panel} testID="visit-panel">
      <View style={styles.head}>
        <Avatar name={name} size={56} />
        <View style={styles.flex}>
          <Text variant="h2" numberOfLines={1} testID="visit-name">
            {name}
          </Text>
          <View style={styles.line}>
            <Icon
              name={item.status === 'waiting' ? 'hourglass' : 'clock'}
              size={14}
              color={
                item.status === 'waiting' ? semantic.warning.pressed : theme.colors.textSecondary
              }
            />
            <Text color="textSecondary">{visitWhen(item, now, timeZone)}</Text>
          </View>
          {tag.number || tag.member ? (
            <View style={styles.line}>
              {tag.number ? (
                <Text color="textSecondary" weight="medium" tabular testID="visit-customer-number">
                  {customerNo(tag.number)}
                </Text>
              ) : null}
              <MemberBadge status={tag.member} />
            </View>
          ) : null}
        </View>
        <StatusPill status={item.status} />
      </View>

      <View style={styles.badges}>
        {request ? <StatusPill tone="warning" label={t('requests.badge')} /> : null}
        <FlagBadges flags={tag.flags} />
        <PetBadges item={item} />
        <VisitBadges item={item} />
        {item.source === 'walk_in' ? (
          <StatusPill tone="primary" label={t('queue.badges.walk_in')} />
        ) : null}
        {item.home_visits ? <StatusPill tone="primary" label={t('homeVisits.badge')} /> : null}
        {item.source === 'app' ? <StatusPill tone="info" label={t('queue.badges.online')} /> : null}
        {item.import_id ? <StatusPill tone="info" label={t('queue.badges.imported')} /> : null}
        {item.deposit_status === 'held' ? (
          <StatusPill
            tone="success"
            label={t('queue.depositHeld', { amount: formatMoney(item.deposit_minor) })}
          />
        ) : null}
      </View>

      {stopped === null ? null : (
        <Text color="textSecondary" testID="visit-stopped">
          {t('queue.afterStarted', { reason: stopped })}
        </Text>
      )}

      <VisitPet item={item} />

      <View style={styles.section}>
        <Text variant="bodyStrong">{t('queue.services')}</Text>
        {item.appointment_services.length === 0 ? (
          <Text color="textSecondary">{t('queue.noServices')}</Text>
        ) : null}
        {item.appointment_services.map((s) => (
          <View key={s.id}>
            <View style={styles.row}>
              <Text style={styles.flex}>
                {s.name_snapshot}
                {s.duration_min ? (
                  <Text color="textSecondary">{` · ${t('common.minutes', { n: s.duration_min })}`}</Text>
                ) : null}
              </Text>
              <Text weight="medium" tabular>
                {formatMoney(s.price_minor)}
              </Text>
            </View>
            {addOnsOf(item, s.service_id).map((o) => (
              <View key={o.id} style={[styles.row, styles.under]}>
                <Text variant="small" color="textSecondary" style={styles.flex}>
                  {o.name_snapshot}
                  {o.minutes ? ` · ${t('common.minutes', { n: o.minutes })}` : ''}
                </Text>
                <Text variant="small" color="textSecondary" tabular>
                  {formatMoney(o.price_minor)}
                </Text>
              </View>
            ))}
          </View>
        ))}
        {item.appointment_services.length + item.appointment_options.length > 1 ? (
          <View style={[styles.row, styles.total, { borderTopColor: theme.colors.divider }]}>
            <Text variant="bodyStrong" style={styles.flex}>
              {t('receipt.total')}
            </Text>
            <Text variant="h4" tabular>
              {formatMoney(total)}
            </Text>
          </View>
        ) : null}
      </View>

      {(pair ?? [staff]).map((text) => (
        <View key={text} style={styles.line}>
          <Icon name="user" size={16} color={theme.colors.textSecondary} />
          <Text color="textSecondary">{text}</Text>
        </View>
      ))}

      <FreeLine item={item} timeZone={timeZone} />
      <VisitGuests item={item} />

      {item.home_visits ? <VisitPlace place={item.home_visits} /> : null}

      {item.notes ? (
        <View style={styles.section}>
          <Text variant="bodyStrong">{t('queue.notes')}</Text>
          <Text>{item.notes}</Text>
        </View>
      ) : null}

      <VisitPolicy item={item} />

      {request && onAnswer ? <AnswerButtons item={item} onAnswer={onAnswer} busy={busy} /> : null}
      {item.status === 'booked' && !request ? <SendBookingMessage appointmentId={item.id} kind="auto" /> : null}

      <View style={styles.actions}>
        {action ? (
          <Button
            label={t(actionText(action))}
            loading={busy}
            onPress={() => onAction(item, action)}
            testID={`visit-${action}`}
          />
        ) : null}
        <View style={styles.secondary}>
          {item.customer_id ? (
            <Button
              label={t('queue.customerRecord', { context: mode })}
              icon="contact"
              variant="secondary"
              size="md"
              onPress={() =>
                router.push({ pathname: '/customers/[id]', params: { id: item.customer_id! } })
              }
              testID="visit-customer"
            />
          ) : null}
          {onMove && item.status === 'booked' ? (
            <Button
              label={t('queue.actions.move')}
              icon="calendarClock"
              variant="secondary"
              size="md"
              onPress={() => onMove(item)}
              testID="visit-move"
            />
          ) : null}
          <Button
            label={t('queue.moreActionsShort')}
            icon="ellipsis"
            variant="secondary"
            size="md"
            onPress={() => onMore(item)}
            testID="visit-more"
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  panel: { gap: spacing.xl },
  empty: { alignItems: 'center', gap: spacing.sm, padding: spacing['3xl'] },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  section: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  under: { paddingStart: spacing.md },
  total: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  actions: { gap: spacing.md },
  secondary: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
