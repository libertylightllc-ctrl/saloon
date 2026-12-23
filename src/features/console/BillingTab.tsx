import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Button, Card, FormError, QueryState, StatusPill, Text, TextField, useToast } from '@/ui';

import { useBillingSettings, useSetBilling, type BillingSettings } from './api';
import { BillingSwitchOn } from './BillingSwitchOn';
import { CompanyCard } from './CompanyCard';
import { ContactCard } from './ContactCard';
import { DataCard } from './DataCard';
import { PlansCard } from './PlansCard';
import { PricesCard } from './PricesCard';
import { ReportingCurrencyCard } from './ReportingCurrencyCard';
import { SalesTaxCard } from './SalesTaxCard';
import { TaxCard } from './TaxCard';
import { TermsCard } from './TermsCard';

/**
 * Settings (full update, Phase 6 g): billing on or off for everyone — with a confirmation, as it decides whether
 * owners see prices and whether an ended free period stops new work — the public free days, the pilot's days and how
 * many pilot salons there can be; the price list (still-open brief of 29 Nov 2026, Part 2.1); the WhatsApp number and
 * message (owner's fix list A4); the company behind Saloqo (Part 1.1); tax on Saloqo's invoices (Part 2.3); and how
 * long a closed salon's data is kept, and where data is stored (Part 3.3); the date of the current terms (Part 3.4).
 * Turning billing on first says which salons would lose access today and gives them 14 days' notice, or switches it
 * on now when BILLING is typed (Part 2.5).
 */
export function BillingTab() {
  const settings = useBillingSettings();
  return <QueryState query={settings}>{(b) => <BillingSettingsForm b={b} />}</QueryState>;
}

/** The settings as they are when the tab opens (the form starts from them). */
function BillingSettingsForm({ b }: { b: BillingSettings }) {
  const { t } = useTranslation();
  const toast = useToast();
  const set = useSetBilling();
  const [confirming, setConfirming] = useState(false);
  const [free, setFree] = useState(String(b.public_free_days));
  const [pilot, setPilot] = useState(String(b.pilot_free_days));
  const [max, setMax] = useState(String(b.pilot_max_salons));
  const whole = (v: string) => (/^\d{1,5}$/.test(v.trim()) ? Number(v) : null);
  const numbersOk = whole(free) !== null && whole(pilot) !== null && whole(max) !== null;

  return (
    <View style={styles.body}>
      <Card variant="outlined" style={styles.card} testID="console-billing">
        <View style={styles.row}>
          <Text variant="h4" style={styles.flex}>
            {t('console.billing.title')}
          </Text>
          <StatusPill
            status={b.billing_enabled ? 'valid' : 'archived'}
            label={t(b.billing_enabled ? 'console.billing.on' : 'console.billing.off')}
          />
        </View>
        <Text color="textSecondary">
          {t(b.billing_enabled ? 'console.billing.onBody' : 'console.billing.offBody')}
        </Text>
        {confirming && !b.billing_enabled ? (
          <BillingSwitchOn
            onDone={() => {
              setConfirming(false);
              toast(t('console.access.saved'));
            }}
            onCancel={() => setConfirming(false)}
          />
        ) : confirming ? (
          <View style={styles.card} testID="console-billing-confirm">
            <Text variant="bodyStrong">{t('console.billing.confirmOff')}</Text>
            <View style={styles.row}>
              <Button
                label={t('console.billing.turnOff')}
                loading={set.isPending}
                onPress={() =>
                  set.mutate(
                    { billing_enabled: false },
                    {
                      onSuccess: () => {
                        setConfirming(false);
                        toast(t('console.access.saved'));
                      },
                    },
                  )
                }
                testID="console-billing-yes"
              />
              <Button
                label={t('common.cancel')}
                variant="ghost"
                onPress={() => setConfirming(false)}
              />
            </View>
          </View>
        ) : (
          <Button
            label={t(b.billing_enabled ? 'console.billing.turnOff' : 'console.billing.turnOn')}
            variant="secondary"
            onPress={() => setConfirming(true)}
            testID="console-billing-switch"
          />
        )}
      </Card>
      <Card variant="outlined" style={styles.card}>
        <Text variant="h4">{t('console.billing.numbers')}</Text>
        <TextField
          label={t('console.billing.freeDays')}
          value={free}
          onChangeText={setFree}
          keyboardType="number-pad"
          testID="console-free-days"
        />
        <TextField
          label={t('console.billing.pilotDays')}
          value={pilot}
          onChangeText={setPilot}
          keyboardType="number-pad"
          testID="console-pilot-days"
        />
        <TextField
          label={t('console.billing.pilotMax')}
          value={max}
          onChangeText={setMax}
          keyboardType="number-pad"
          testID="console-pilot-max"
        />
        <FormError error={set.error} />
        <Button
          label={t('common.save')}
          disabled={!numbersOk}
          loading={set.isPending && !confirming}
          onPress={() =>
            set.mutate(
              {
                public_free_days: whole(free)!,
                pilot_free_days: whole(pilot)!,
                pilot_max_salons: whole(max)!,
              },
              { onSuccess: () => toast(t('console.access.saved')) },
            )
          }
          testID="console-billing-save"
        />
      </Card>
      <PlansCard />
      <PricesCard />
      <ReportingCurrencyCard />
      <ContactCard />
      <CompanyCard />
      <TaxCard />
      <SalesTaxCard />
      <DataCard />
      <TermsCard />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
