/**
 * A membership plan's rules (Release 3.1, H 31), all optional, as save_membership takes them: short terms (up to 200
 * characters, on the card and the receipt), visits a day (Unlimited only, 1 to 20), a joining fee charged once with the
 * first month, minimum months (2 to 36) and pause days a year (1 to 365). Empty means none.
 */
import { useTranslation } from 'react-i18next';

import { TextField } from '@/ui';

import type { MembershipInput } from '../api';
import { WholeField } from '../fields';
import { OptionalMoneyField } from './OptionalMoneyField';

export function MembershipRules({
  form,
  onChange,
  report,
}: {
  form: MembershipInput;
  onChange: (patch: Partial<MembershipInput>) => void;
  /** Each field tells the form when it holds something it can't take. */
  report: (name: string) => (isWrong: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {form.benefit === 'unlimited' ? (
        <WholeField
          label={t('prepaid.memberships.dailyLimit')}
          value={form.daily_limit ?? null}
          min={1}
          max={20}
          onChange={(daily_limit) => onChange({ daily_limit })}
          onWrong={report('daily')}
          testID="membership-daily-limit"
        />
      ) : null}
      <OptionalMoneyField
        label={t('prepaid.memberships.joiningFee')}
        hint={t('prepaid.memberships.joiningFeeHint')}
        value={form.joining_fee_minor ?? null}
        onChange={(joining_fee_minor) => onChange({ joining_fee_minor })}
        onWrong={report('fee')}
        testID="membership-joining-fee"
      />
      <WholeField
        label={t('prepaid.memberships.minMonths')}
        value={form.min_months ?? null}
        min={2}
        max={36}
        onChange={(min_months) => onChange({ min_months })}
        onWrong={report('minMonths')}
        testID="membership-min-months"
      />
      <WholeField
        label={t('prepaid.memberships.maxPause')}
        value={form.max_pause_days ?? null}
        min={1}
        max={365}
        onChange={(max_pause_days) => onChange({ max_pause_days })}
        onWrong={report('pause')}
        testID="membership-max-pause"
      />
      <TextField
        label={t('prepaid.memberships.terms')}
        hint={t('prepaid.memberships.termsHint')}
        value={form.terms ?? ''}
        onChangeText={(terms) => onChange({ terms })}
        maxLength={200}
        multiline
        testID="membership-terms"
      />
    </>
  );
}
