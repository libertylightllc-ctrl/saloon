import { useTranslation } from 'react-i18next';

import { useToast } from './Toast';

/** For a form's second handler: a field is missing or wrong, and its red text may be far above the fixed button. */
export function useCheckFields(): () => void {
  const { t } = useTranslation();
  const toast = useToast();
  return () => toast(t('common.checkFields'), 'error');
}
