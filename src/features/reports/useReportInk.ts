/** The colours and direction of a report's PDF, from the theme and the app's language. */
import { useTranslation } from 'react-i18next';

import { isLanguage, isRtlLanguage } from '@/lib/i18n';
import { semantic, useTheme } from '@/theme';

export function useReportInk() {
  const { i18n } = useTranslation();
  const { colors } = useTheme();
  return {
    rtl: isLanguage(i18n.language) && isRtlLanguage(i18n.language),
    ink: colors.text,
    muted: colors.textSecondary,
    line: colors.divider,
    error: semantic.error.main,
    warning: semantic.warning.main,
  };
}
