/** I'll Do It Myself, and phone contacts: the steps of one import on the owner's own device. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { HeaderBand, QueryState, Screen } from '@/ui';

import { useImportLists, useImports, type Source } from './api';
import { ImportSteps, useStepButtons } from './ImportSteps';
import type { ImportLists } from './plan';
import { useImportFlow } from './useImportFlow';

export function ImportScreen() {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const target = { branchId: branch.id };
  const lists = useImportLists(target);
  const imports = useImports();
  // Both before the first step, so that nothing changes under the owner's hands. A later refresh doesn't start it over.
  if (lists.data && imports.data) return <Steps lists={lists.data} running={imports.data.find((i) => i.status === 'running') ?? null} />;
  const waiting = lists.data ? imports : lists;
  return (
    <Screen header={<HeaderBand title={t('bring.title')} onBack />}>
      <QueryState query={waiting as typeof lists}>{() => null}</QueryState>
    </Screen>
  );
}

function Steps({ lists, running }: { lists: ImportLists; running: { file_mark: string | null } | null }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { branch } = useWorkspace();
  const params = useLocalSearchParams<{ source?: string }>();
  const source: Source = params.source === 'contacts' ? 'contacts' : 'file';
  const flow = useImportFlow({ branchId: branch.id }, lists, running, { source });
  const buttons = useStepButtons(flow, () => router.dismissTo('/settings/bring-data'));
  const back = { match: 'choose', names: 'match', preview: 'match' } as const;
  return (
    <Screen
      header={
        <HeaderBand
          title={flow.step === 'choose' && source === 'contacts' ? t('bring.contacts.title') : t(`bring.steps.${flow.step}`)}
          subtitle={branch.name}
          onBack={flow.step in back ? () => flow.setStep(back[flow.step as keyof typeof back]) : flow.step === 'run' && !flow.error ? undefined : true}
        />
      }
      footer={buttons ?? undefined}
    >
      <ImportSteps flow={flow} />
    </Screen>
  );
}
