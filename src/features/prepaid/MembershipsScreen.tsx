/**
 * Settings → Memberships (owner): a monthly price and one benefit (visits a month, unlimited, or a % off), the services
 * it covers, grace days, carry over, the plan's rules (Release 3.1, H 31), at every branch or the ones picked. Release
 * 3.1 (part B): a list like Services with Active and Stopped Selling tabs, each card with what it gives, branches and
 * its active and sold counts; Edit, Delete, Duplicate, and Sell Again for one that stopped selling. Edits apply to new
 * sales only; delete removes one nobody joined, else it stops selling while customers' memberships keep working.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import { formatBps } from '@/lib/money';
import { labelled } from '@/lib/punctuation';
import { useThemeMode } from '@/theme';
import { useToast } from '@/ui';

import {
  useMembershipList,
  usePrepaidCounts,
  useSellAgain,
  type Membership,
  type MembershipInput,
} from './api';
import { CatalogList, type ListTab } from './catalog/CatalogList';
import { DeleteSheet } from './catalog/DeleteSheet';
import { shortList } from './catalog/listText';
import { MembershipForm, NEW_MEMBERSHIP } from './catalog/MembershipForm';
import { MoreActionsSheet, PrepaidCard } from './catalog/PrepaidCard';
import { useBranchesLine } from './catalog/useBranchesLine';
import { HoldersSheet } from './report/HoldersSheet';

/** "4 Visits Per Month", "Unlimited" or "20% Off": the till and the customer page name a membership's benefit so. */
export function useBenefitLabel() {
  const { t, i18n } = useTranslation();
  return (m: Pick<Membership, 'benefit' | 'visits_per_month' | 'percent_bps'>) =>
    m.benefit === 'visits'
      ? labelled(
          t('prepaid.memberships.visitsPerMonth'),
          String(m.visits_per_month ?? 0),
          i18n.language,
        )
      : m.benefit === 'unlimited'
        ? t('prepaid.common.unlimited')
        : // "20% Off" (the owner, 17 Dec), not "% Off: 20%".
          t('prepaid.common.percentOffValue', { percent: formatBps(m.percent_bps ?? 0) });
}

/** A membership as its form starts: without its status. */
const formOf = ({ status: _status, ...m }: Membership): MembershipInput => m;

export function MembershipsScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const { mode } = useThemeMode();
  const { business } = useWorkspace();
  const memberships = useMembershipList(business.id);
  const counts = usePrepaidCounts(business.id);
  const sellAgain = useSellAgain(business.id, 'membership');
  const lines = useMembershipLines(business.id);
  const [tab, setTab] = useState<ListTab>('active');
  // The form's starting values, and a number so a second copy opens fresh.
  const [form, setForm] = useState<{ start: MembershipInput; n: number } | null>(null);
  const [more, setMore] = useState<Membership | null>(null);
  const [deleting, setDeleting] = useState<Membership | null>(null);
  const [holders, setHolders] = useState<Membership | null>(null);
  const open = (start: MembershipInput) => setForm((f) => ({ start, n: (f?.n ?? 0) + 1 }));

  if (form)
    return <MembershipForm key={form.n} initial={form.start} onClose={() => setForm(null)} />;
  return (
    <>
      <CatalogList
        prefix="membership"
        title={t('prepaid.memberships.title')}
        query={memberships}
        tab={tab}
        onTab={setTab}
        onNew={() => open(NEW_MEMBERSHIP)}
        // The example suits the salon type (owner, 20 Dec 2026), like Packages.
        emptyText={t(`prepaid.memberships.emptyText.${mode}`)}
        createFirst={t('prepaid.memberships.createFirst')}
      >
        {(rows) =>
          rows.map((m) => (
            <PrepaidCard
              key={m.id}
              prefix="membership"
              name={m.name}
              price={m.monthly_price_minor}
              lines={lines(m)}
              count={counts.data ? (counts.data.memberships[m.id] ?? { active: 0, sold: 0 }) : null}
              stopped={m.status === 'deleted'}
              onEdit={() => open(formOf(m))}
              onDelete={() => setDeleting(m)}
              onMore={() => setMore(m)}
              onHolders={() => setHolders(m)}
              onSellAgain={() =>
                sellAgain.mutate(m.id, { onSuccess: () => toast(t('compliance.saved')) })
              }
              selling={sellAgain.isPending && sellAgain.variables === m.id}
            />
          ))
        }
      </CatalogList>
      <MoreActionsSheet
        prefix="membership"
        open={more !== null}
        onClose={() => setMore(null)}
        onDuplicate={() => {
          if (more)
            open({
              ...formOf(more),
              id: undefined,
              name: t('prepaid.list.copyName', { name: more.name }),
            });
          setMore(null);
        }}
      />
      <HoldersSheet prefix="membership" item={holders} onClose={() => setHolders(null)} />
      <DeleteSheet prefix="membership" item={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

/** A membership card's lines: what it gives ("4 visits a month", "Unlimited Haircut", "20% Off"), on which services,
 *  where it is sold. */
function useMembershipLines(businessId: string) {
  const { t } = useTranslation();
  // Every service, archived ones too: the card says what was sold.
  const services = useCatalog(businessId).data?.services ?? [];
  const names = new Map(services.map((s) => [s.id, s.name]));
  const where = useBranchesLine(businessId);
  return (m: Membership) => {
    const covered = shortList(m.service_ids.map((id) => names.get(id) ?? '').filter(Boolean));
    const servicesText = m.all_services
      ? t('prepaid.list.allServices')
      : covered.more
        ? t('prepaid.list.andMore', { list: covered.list, count: covered.more })
        : covered.list;
    return [
      ...(m.benefit === 'visits'
        ? [t('prepaid.list.visitsPerMonth', { count: m.visits_per_month ?? 0 }), servicesText]
        : m.benefit === 'unlimited'
          ? [t('prepaid.list.unlimitedOf', { services: servicesText })]
          : [
              t('prepaid.common.percentOffValue', { percent: formatBps(m.percent_bps ?? 0) }),
              servicesText,
            ]),
      where(m),
    ].filter((line): line is string => Boolean(line));
  };
}
