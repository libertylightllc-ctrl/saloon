/** Whether a package or membership can be used on a home visit (Release 4): asked once the branch uses Home Service. */
import { useTranslation } from 'react-i18next';

import { useHomeSettings } from '@/features/home/api';
import { SwitchRow } from '@/ui';

export function AtHomeSwitch({
  value,
  onChange,
  testID,
}: {
  value: boolean | undefined;
  onChange: (value: boolean) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const home = useHomeSettings();
  if (!home.on && value !== false) return null;
  return (
    <SwitchRow
      label={t('homeVisits.prepaid.atHome')}
      hint={t('homeVisits.prepaid.atHomeHint')}
      value={value ?? true}
      onChange={onChange}
      testID={testID}
    />
  );
}
