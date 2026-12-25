/** What the groomer must see about a pet: its warnings, and vaccinations that ended or were never given. */
import { useTranslation } from 'react-i18next';

import { StatusPill } from '@/ui';

import type { VaccinationState } from './petRules';
import { useWarningText } from './warnings';

export const hasAlerts = (warnings: readonly string[], state?: VaccinationState | null): boolean =>
  warnings.length > 0 || Boolean(state?.expired.length || state?.missing.length);

/** `short`: a card in a list says that vaccinations are missing, not which. */
export function PetAlerts({ warnings = [], state, short = false }: { warnings?: readonly string[]; state?: VaccinationState | null; short?: boolean }) {
  const { t } = useTranslation();
  const say = useWarningText();
  return (
    <>
      {warnings.map((w) => (
        <StatusPill key={w} tone="warning" label={say(w)} />
      ))}
      {state?.expired.length ? <StatusPill tone="error" label={t('pets.vaccines.expired', { names: state.expired.join(', ') })} /> : null}
      {state?.missing.length ? (
        <StatusPill tone="error" label={short ? t('pets.vaccines.missingShort') : t('pets.vaccines.missing', { names: state.missing.join(', ') })} />
      ) : null}
    </>
  );
}
