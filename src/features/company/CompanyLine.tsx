import { useTranslation } from 'react-i18next';

import { Text } from '@/ui';

import { useSiteCompany } from './api';
import { byLine } from './text';

/**
 * "Saloqo by <legal name>" (still-open brief of 29 Nov 2026, Part 1.2), at the bottom of More and of Help & support;
 * with the support hours, phone and email under it in Help & support. Nothing while the name is not set.
 */
export function CompanyLine({ contact = false, testID }: { contact?: boolean; testID?: string }) {
  const { t, i18n } = useTranslation();
  const company = useSiteCompany().data;
  const by = byLine(company, t, i18n.language);
  const reach = contact && company
    ? [
        company.support_hours.trim() ? t('support.company.hours', { hours: company.support_hours.trim() }) : null,
        company.support_phone ? t('support.company.phone', { phone: company.support_phone }) : null,
        company.support_email ? t('support.company.email', { email: company.support_email }) : null,
      ].filter((x): x is string => Boolean(x))
    : [];
  if (!by && reach.length === 0) return null;
  return (
    <Text variant="small" color="textSecondary" align="center" selectable testID={testID}>
      {[by, ...reach].filter(Boolean).join('\n')}
    </Text>
  );
}
