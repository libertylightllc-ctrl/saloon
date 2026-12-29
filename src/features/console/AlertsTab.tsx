import type { TFunction } from 'i18next';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { deviceKind } from '@/features/webPush/device';
import { Steps, useBlockedSteps, useDeviceSteps } from '@/features/webPush/Steps';
import type { PushState } from '@/features/webPush/webPush';
import { countryName } from '@/lib/countries';
import { useDates } from '@/lib/useDates';
import { spacing, useTheme } from '@/theme';
import { Button, Card, EmptyState, Icon, ListRow, QueryState, StatusPill, SwitchRow, Text, useToast, type IconName } from '@/ui';

import { consoleAlertPath, consoleAlertWords } from './alertWords';
import { useConsoleAlerts, useConsoleSeen, type ConsoleAlerts } from './consoleAlertsApi';
import { consolePhone, keepConsolePhone, testConsolePhone, turnOffConsolePhone, turnOnConsolePhone } from './consolePhone';
import { CONSOLE_ZONE } from './zone';

const ICONS: Record<string, IconName> = {
  new_salon: 'store',
  plan_chosen: 'sparkles',
  card_paid: 'creditCard',
  card_review: 'alert',
  card_unfinished: 'clock',
  card_disputed: 'alert',
  pilot: 'sparkles',
};

/** Console → Alerts (new salon alert, 29 Dec 2026): what happened, newest first; a tap opens the salon. */
export function AlertsTab() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const dates = useDates();
  const query = useConsoleAlerts();
  const { mutate: seen } = useConsoleSeen();
  const loaded = query.data !== undefined;
  useEffect(() => {
    if (loaded) seen();
  }, [loaded, seen]);
  const write = {
    at: (iso: string) => dates.at(iso, CONSOLE_ZONE, 'd MMM yyyy · HH:mm'),
    country: (code: string) => countryName(code, i18n.language),
  };
  return (
    <View style={styles.body}>
      {Platform.OS === 'web' && query.data ? <PhoneCard phones={query.data.phones} onChange={() => void query.refetch()} /> : null}
      <QueryState query={query} isEmpty={(d) => d.alerts.length === 0} empty={<EmptyState illustration="no-results" message={t('console.alerts.empty')} />}>
        {(data) => (
          <View style={styles.list}>
            {data.alerts.map((a) => {
              const words = consoleAlertWords(a, t as TFunction & Parameters<typeof consoleAlertWords>[1], write);
              return (
                <ListRow
                  key={a.id}
                  testID={`console-alert-${a.kind}`}
                  leading={
                    <View style={[styles.icon, { backgroundColor: a.new ? theme.colors.primary50 : theme.colors.neutral.n20 }]}>
                      <Icon name={ICONS[a.kind] ?? 'bell'} size={18} color={a.new ? theme.colors.primary500 : theme.colors.textSecondary} />
                    </View>
                  }
                  title={words.title}
                  badges={a.new ? <StatusPill tone="info" label={t('console.alerts.new')} /> : undefined}
                  meta={[words.body]}
                  chevron
                  onPress={() => router.push(consoleAlertPath(a) as Href)}
                />
              );
            })}
          </View>
        )}
      </QueryState>
    </View>
  );
}

function PhoneCard({ phones, onChange }: { phones: ConsoleAlerts['phones']; onChange: () => void }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [own, setOwn] = useState<{ state: PushState; endpoint: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const kind = deviceKind(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  const install = useDeviceSteps(kind);
  const blocked = useBlockedSteps(kind);
  const check = useCallback(() => void consolePhone().then(setOwn, () => setOwn({ state: 'unsupported', endpoint: null })), []);
  useEffect(() => {
    keepConsolePhone(i18n.language)
      .then((again) => again && onChange())
      .catch(() => undefined)
      .finally(check);
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    try {
      const said = await action();
      if (said) toast(said);
    } catch {
      toast(t('errors.unknown'), 'error');
    } finally {
      setBusy(false);
      check();
      onChange();
    }
  };
  if (!own) return null;
  // On only when the server knows this phone too: it may have been turned off from another one.
  const on = phones.some((p) => p.endpoint === own.endpoint);
  const can = own.state === 'on' || own.state === 'off';
  const others = phones.filter((p) => p.endpoint !== own.endpoint);
  const steps = own.state === 'iosInstall' ? install.lines : own.state === 'blocked' ? blocked : [];
  return (
    <Card testID="console-phone">
      <View style={styles.card}>
        <SwitchRow
          label={t('console.alerts.phone')}
          hint={t('console.alerts.phoneHint')}
          value={on}
          disabled={busy || !can}
          onChange={(next) =>
            void run(async () => {
              if (!next && own.endpoint) {
                await turnOffConsolePhone(own.endpoint);
                return t('console.alerts.turnedOff');
              }
              return (await turnOnConsolePhone(i18n.language)) ? t('console.alerts.turnedOn') : null;
            })
          }
          testID="console-phone-switch"
        />
        {can ? null : <Text testID={`console-phone-${own.state}`}>{t(`webPush.explain.${own.state as 'blocked'}`)}</Text>}
        {steps.length ? <Steps lines={steps} /> : null}
        {on && own.endpoint ? (
          <Button
            label={t('webPush.sendTest')}
            variant="secondary"
            size="md"
            icon="send"
            loading={busy}
            onPress={() => void run(async () => (await testConsolePhone(own.endpoint!), t('webPush.testSent')))}
            testID="console-phone-test"
          />
        ) : null}
        {others.length ? <Text variant="bodyStrong">{t('console.alerts.otherPhones')}</Text> : null}
        {others.map((p) => (
          <View key={p.endpoint} style={styles.row}>
            <Text style={styles.flex}>{p.label ?? t('webPush.thisDevice')}</Text>
            <Button
              label={t('webPush.turnOff')}
              variant="outline"
              size="sm"
              disabled={busy}
              onPress={() => void run(async () => (await turnOffConsolePhone(p.endpoint), null))}
              testID="console-phone-other-off"
            />
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  list: { gap: spacing.sm },
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
