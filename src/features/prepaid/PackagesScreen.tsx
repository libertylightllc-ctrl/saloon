/**
 * Settings → Packages (owner): services with a number of sessions each, one price, months it lasts or no end, shared
 * or not, at every branch or the ones picked. Release 3.1 (part B): a list like Services with Active and Stopped
 * Selling tabs, each card with what it includes, validity, branches and its active and sold counts; Edit, Delete,
 * Duplicate, and Sell Again for one that stopped selling. Edits apply to new sales only; delete removes one never sold,
 * else it stops selling while customers' sessions keep working.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import type { Size } from '@/features/pets/petRules';
import { useThemeMode } from '@/theme';
import { useToast } from '@/ui';

import {
  usePackageList,
  usePrepaidCounts,
  useSellAgain,
  type Package,
  type PackageInput,
} from './api';
import { CatalogList, type ListTab } from './catalog/CatalogList';
import { DeleteSheet } from './catalog/DeleteSheet';
import { shortList } from './catalog/listText';
import { NEW_PACKAGE, PackageForm } from './catalog/PackageForm';
import { MoreActionsSheet, PrepaidCard } from './catalog/PrepaidCard';
import { useBranchesLine } from './catalog/useBranchesLine';
import { HoldersSheet } from './report/HoldersSheet';

/** A package as its form starts: without its status. */
const formOf = ({ status: _status, ...k }: Package): PackageInput => k;

export function PackagesScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const { mode } = useThemeMode();
  const { business } = useWorkspace();
  const packages = usePackageList(business.id);
  const counts = usePrepaidCounts(business.id);
  const sellAgain = useSellAgain(business.id, 'package');
  const lines = usePackageLines(business.id);
  const [tab, setTab] = useState<ListTab>('active');
  // The form's starting values, and a number so a second copy opens fresh.
  const [form, setForm] = useState<{ start: PackageInput; n: number } | null>(null);
  const [more, setMore] = useState<Package | null>(null);
  const [deleting, setDeleting] = useState<Package | null>(null);
  const [holders, setHolders] = useState<Package | null>(null);
  const open = (start: PackageInput) => setForm((f) => ({ start, n: (f?.n ?? 0) + 1 }));

  if (form) return <PackageForm key={form.n} initial={form.start} onClose={() => setForm(null)} />;
  return (
    <>
      <CatalogList
        prefix="package"
        title={t('prepaid.packages.title')}
        query={packages}
        tab={tab}
        onTab={setTab}
        onNew={() => open(NEW_PACKAGE)}
        // An example for the salon's type (owner, 20 Dec 2026): 5 haircuts, 10 blow-dries, 5 facials.
        emptyText={t(`prepaid.packages.emptyText.${mode}`)}
        createFirst={t('prepaid.packages.createFirst')}
      >
        {(rows) =>
          rows.map((k) => (
            <PrepaidCard
              key={k.id}
              prefix="package"
              name={k.name}
              price={k.price_minor}
              lines={lines(k)}
              count={counts.data ? (counts.data.packages[k.id] ?? { active: 0, sold: 0 }) : null}
              stopped={k.status === 'deleted'}
              onEdit={() => open(formOf(k))}
              onDelete={() => setDeleting(k)}
              onMore={() => setMore(k)}
              onHolders={() => setHolders(k)}
              onSellAgain={() =>
                sellAgain.mutate(k.id, { onSuccess: () => toast(t('compliance.saved')) })
              }
              selling={sellAgain.isPending && sellAgain.variables === k.id}
            />
          ))
        }
      </CatalogList>
      <MoreActionsSheet
        prefix="package"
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
      <HoldersSheet prefix="package" item={holders} onClose={() => setHolders(null)} />
      <DeleteSheet prefix="package" item={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

/** A package card's lines: "Haircut × 10 · Beard Trim × 5" (or "+2 more"), how long it lasts, where it is sold. */
function usePackageLines(businessId: string) {
  const { t } = useTranslation();
  // Every service, archived ones too: the card says what was sold.
  const services = useCatalog(businessId).data?.services ?? [];
  const names = new Map(services.map((s) => [s.id, s.name]));
  const where = useBranchesLine(businessId);
  return (k: Package) => {
    const included = shortList(
      k.items
        .filter((i) => names.has(i.service_id))
        .map((i) => `${names.get(i.service_id)} × ${i.sessions}${i.sizes?.length ? ` (${i.sizes.map((s) => t(`pets.size.${s as Size}`)).join(', ')})` : ''}`),
    );
    return [
      included.more
        ? t('prepaid.list.andMore', { list: included.list, count: included.more })
        : included.list,
      k.valid_months === null
        ? t('prepaid.common.noExpiry')
        : t('prepaid.list.validMonths', { count: k.valid_months }),
      where(k),
    ].filter((line): line is string => Boolean(line));
  };
}
