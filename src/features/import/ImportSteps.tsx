/** The step on screen and its button; the console shows the same ones for a salon's file. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Button } from '@/ui';

import { ChooseStep } from './ChooseStep';
import { MatchStep } from './MatchStep';
import { NamesStep } from './NamesStep';
import { PreviewStep } from './PreviewStep';
import { DoneStep, RunStep } from './RunSteps';
import type { ImportFlowState } from './useImportFlow';

export function ImportSteps({ flow, team }: { flow: ImportFlowState; team?: boolean }) {
  switch (flow.step) {
    case 'choose':
      return <ChooseStep flow={flow} given={team} />;
    case 'match':
      return <MatchStep flow={flow} />;
    case 'names':
      return <NamesStep flow={flow} />;
    case 'preview':
      return <PreviewStep flow={flow} />;
    case 'run':
      return <RunStep flow={flow} />;
    case 'done':
      return <DoneStep flow={flow} team={team} />;
  }
}

/** Nothing where the step has no button, so that no empty bar stands at the foot. */
export function useStepButtons(flow: ImportFlowState, onDone: () => void) {
  const { t } = useTranslation();
  const go = t('bring.match.continue');
  switch (flow.step) {
    case 'choose':
      return flow.table && flow.kind && !flow.problem ? <Button label={go} onPress={() => flow.setStep('match')} testID="import-continue" /> : null;
    case 'match': {
      const wrong = flow.needs !== null || (flow.askOrder && !flow.order) || (flow.currency !== null && flow.currency !== flow.lists.currency) || (flow.kind === 'services' && !flow.fields.includes('category') && !flow.category.trim());
      return <Button label={go} disabled={wrong} onPress={flow.toNames} testID="import-continue" />;
    }
    case 'names': {
      const open = [...flow.names.services.filter((n) => !flow.chosen.services[n]), ...flow.names.staff.filter((n) => !flow.chosen.staff[n])].length;
      return <Button label={open ? t('bring.preview.left', { n: open }) : go} disabled={open > 0} onPress={() => void flow.toPreview()} testID="import-continue" />;
    }
    case 'preview':
      if (flow.checking) return null;
      if (flow.error && !flow.results.size) return <Button label={t('common.retry')} onPress={() => void flow.toPreview()} testID="import-continue" />;
      return (
        <Button
          label={flow.tally.open ? t('bring.preview.left', { n: flow.tally.open }) : t('bring.preview.start', { n: flow.sending })}
          disabled={flow.tally.open > 0 || flow.sending === 0}
          onPress={() => void flow.go()}
          testID="import-start"
        />
      );
    case 'run':
      return null;
    case 'done':
      return (
        <View style={styles.row}>
          <Button label={t('common.done')} onPress={onDone} testID="import-done" />
          <Button label={t('bring.done.another')} variant="ghost" onPress={flow.restart} testID="import-another" />
        </View>
      );
  }
}

const styles = StyleSheet.create({ row: { gap: spacing.sm } });
