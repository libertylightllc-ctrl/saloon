/** I'll Do It Myself, and phone contacts: the steps of one import on the owner's own device. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { useLocked } from '@/features/plan/locks';
import { NeedsPlan } from '@/features/plan/PlanLock';
import { HeaderBand, QueryState, Screen } from '@/ui';

import { useBalanceLists, useImportLists, useImports, type Source } from './api';
import { isBalance, type BalanceKind } from './balanceColumns';
import type { ImportKind } from './columns';
import { ImportSteps, useStepButtons } from './ImportSteps';
import type { ImportLists } from './plan';
import { useImportFlow } from './useImportFlow';

export function ImportScreen() {
  const { t } = useTranslation();
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const balance = isBalance(kind as ImportKind) ? (kind as BalanceKind) : null;
  // Stock, gift cards and packages belong to Advanced and Team, as their own pages do.
  return balance ? (
    <NeedsPlan feature={balance} title={t(`bring.kind.${balance}`)}>
      <Import kind={balance} />
    </NeedsPlan>
  ) : (
    <Import />
  );
}

function Import({ kind }: { kind?: BalanceKind }) {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const target = { branchId: branch.id };
  const lists = useImportLists(target);
  const imports = useImports();
  const balances = useBalanceLists(branch.id);
  const locked = useLocked();
  // Both before the first step, so that nothing changes under the owner's hands. A later refresh doesn't start it over.
  if (lists.data && imports.data && (balances.data || (balances.isError && !kind))) {
    const open = balances.data && { ...balances.data, stock: !locked('stock'), gift_cards: !locked('gift_cards'), packages: !locked('packages') };
    return <Steps kind={kind} lists={{ ...lists.data, balances: open }} running={imports.data.find((i) => i.status === 'running') ?? null} />;
  }
  const waiting = !lists.data ? lists : !imports.data ? imports : balances;
  return (
    <Screen header={<HeaderBand title={t('bring.title')} onBack />}>
      <QueryState query={waiting as unknown as typeof lists}>{() => null}</QueryState>
    </Screen>
  );
}

function Steps({ kind, lists, running }: { kind?: BalanceKind; lists: ImportLists; running: { file_mark: string | null } | null }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { branch } = useWorkspace();
  const params = useLocalSearchParams<{ source?: string }>();
  const source: Source = params.source === 'contacts' ? 'contacts' : 'file';
  const flow = useImportFlow({ branchId: branch.id }, lists, running, { source, kind });
  const buttons = useStepButtons(flow, () => router.dismissTo('/settings/bring-data'));
  const before = flow.balance.asked.length ? 'about' : 'match';
  const back = { match: 'choose', about: 'match', names: before, preview: before, total: 'preview' } as const;
  return (
    <Screen
      header={
        <HeaderBand
          title={flow.step === 'choose' && source === 'contacts' ? t('bring.contacts.title') : flow.step === 'names' && flow.kind === 'stock' ? t('bring.values.costs') : flow.step === 'names' && flow.kind === 'packages' ? t('bring.values.title') : t(`bring.steps.${flow.step}`)}
          subtitle={kind ? `${t(`bring.kind.${kind}`)} · ${branch.name}` : branch.name}
          onBack={flow.step in back ? () => flow.setStep(back[flow.step as keyof typeof back]) : flow.step === 'run' && !flow.error ? undefined : true}
        />
      }
      footer={buttons ?? undefined}
    >
      <ImportSteps flow={flow} />
    </Screen>
  );
}
