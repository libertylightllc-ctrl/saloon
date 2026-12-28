import { useTranslation } from 'react-i18next';

import { FlagBadges } from '@/features/customers/FlagBadges';
import { MemberBadge } from '@/features/customers/MemberBadge';
import { customerNo } from '@/features/customers/number';
import { useCustomerTag } from '@/features/customers/tags';
import { VisitBadges } from '@/features/groups/VisitGuests';
import { addressText } from '@/features/home/address';
import { PetBadges, visitName } from '@/features/pets/VisitPet';
import { useWorkspace } from '@/features/auth/session';
import { useTerms } from '@/features/mode/useTerms';
import { usePairLines } from '@/features/pets/usePairLines';
import { formatMoney } from '@/lib/money';
import { semantic } from '@/theme';
import { Avatar, Button, IconButton, ListRow, StatusPill } from '@/ui';

import type { Appointment } from './api';
import { actionText, petOf, primaryAction, type RowAction } from './actions';
import { cancelledAfterStart } from './startedVisit';
import { isRequest, visitPrice, visitServices } from './visitServices';
import { useVisitWhen } from './visitText';

export function QueueRow({
  item,
  now,
  timeZone,
  compact,
  busy,
  onAction,
  onMore,
  canSell = true,
  onPress,
  selected,
}: {
  item: Appointment;
  now: Date;
  timeZone: string;
  compact?: boolean;
  busy?: boolean;
  onAction?: (item: Appointment, action: RowAction) => void;
  onMore?: (item: Appointment) => void;
  /** False for staff when the branch does not let them take payments. */
  canSell?: boolean;
  /** Two panes (tablets, computers): the row selects the visit; its actions are in the pane beside the list. */
  onPress?: () => void;
  selected?: boolean;
}) {
  const { t } = useTranslation();
  const terms = useTerms();
  const visitWhen = useVisitWhen();
  const { role, employeeId } = useWorkspace();
  const me = { staff: role === 'staff', employeeId };
  const pair = usePairLines(item, timeZone);
  const name = visitName(item, t('queue.guest'));
  // The customer's number beside the name, and her Member badge (Release 3.1, H 27 and 30).
  const tag = useCustomerTag(item.branch_id, item.customer_id);
  // Release 7: a request is answered first, on its card above the list or in the menu.
  const request = isRequest(item);
  const action = onAction && !onPress && !request ? primaryAction(item.status, canSell, item.home_visits, petOf(item, me)) : null;
  const when = visitWhen(item, now, timeZone);

  const services = visitServices(item).join(' + ');
  const price = visitPrice(item);
  const stopped = cancelledAfterStart(item);
  const staff = [item.employees?.full_name ?? terms.anyStaff, item.rooms?.name]
    .filter(Boolean)
    .join(' · ');

  const actionButton = action ? (
    <Button
      label={t(actionText(action))}
      size="sm"
      variant="row"
      loading={busy}
      onPress={() => onAction?.(item, action)}
      testID={`${compact ? 'home-queue' : 'queue'}-${action}-${item.id}`}
    />
  ) : null;

  return (
    <ListRow
      testID={`${compact ? 'home-queue' : 'queue'}-row-${item.id}`}
      title={tag.number ? `${name} · ${customerNo(tag.number)}` : name}
      leading={<Avatar name={name} size={44} />}
      meta={[
        {
          icon: item.status === 'waiting' ? 'hourglass' : 'clock',
          text: when,
          iconColor: item.status === 'waiting' ? semantic.warning.pressed : undefined,
        },
        services ? `${services} · ${formatMoney(price)}` : t('queue.noServices'),
        // A bather and a groomer: who does which part, and when.
        ...(compact ? [] : (pair ?? [staff]).map((text) => ({ icon: 'user' as const, text }))),
        ...(stopped === null || compact ? [] : [{ icon: 'x' as const, text: t('queue.afterStarted', { reason: stopped }) }]),
        ...(item.home_visits && !compact
          ? [{ icon: 'mapPin' as const, text: addressText(item.home_visits.address) || t('homeVisits.address.gone') }]
          : []),
      ]}
      badges={
        compact ? (
          item.pets ? <PetBadges item={item} vaccinesOnly /> : undefined
        ) : (
          <>
            {request ? <StatusPill tone="warning" label={t('requests.badge')} /> : null}
            <MemberBadge status={tag.member} />
            <FlagBadges flags={tag.flags} />
            <PetBadges item={item} />
            <VisitBadges item={item} />
            {item.home_visits ? (
              <StatusPill tone="primary" label={t('homeVisits.badge')} />
            ) : null}
            {item.source === 'walk_in' ? (
              <StatusPill tone="primary" label={t('queue.badges.walk_in')} />
            ) : null}
            {item.source === 'app' ? (
              <StatusPill tone="info" label={t('queue.badges.online')} />
            ) : null}
            {item.import_id ? <StatusPill tone="info" label={t('queue.badges.imported')} /> : null}
            {item.deposit_status === 'held' ? (
              <StatusPill
                tone="success"
                label={t('queue.depositHeld', { amount: formatMoney(item.deposit_minor) })}
              />
            ) : null}
          </>
        )
      }
      trailing={compact ? (request ? <StatusPill tone="warning" label={t('requests.badge')} /> : actionButton) : <StatusPill status={item.status} />}
      onPress={onPress}
      selected={onPress ? selected : undefined}
      footer={
        compact || onPress || (!actionButton && !onMore) ? undefined : (
          <>
            {actionButton}
            {onMore ? (
              <IconButton
                icon="ellipsis"
                variant="plain"
                size={32}
                accessibilityLabel={t('queue.moreActions', { name })}
                onPress={() => onMore(item)}
                testID={`queue-more-${item.id}`}
              />
            ) : null}
          </>
        )
      }
    />
  );
}
