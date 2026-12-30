import { Redirect, useLocalSearchParams } from 'expo-router';
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/features/auth/session';
import { usePageMeta } from '@/lib/pageMeta';
import { useIsPlatformAdmin, usePaymentDetails } from '@/features/plan/api';
import { PaymentDetailsSheet } from '@/features/plan/PaymentDetailsSheet';
import { spacing } from '@/theme';
import { Button, HeaderBand, IconButton, PillTabs, Screen } from '@/ui';

import { YourLoginContext } from '@/features/consoleLogin/YourLoginContext';
import { onConsoleAddress } from '@/lib/consoleHost';

import { AccountsTab } from './AccountsTab';
import { AlertsTab } from './AlertsTab';
import { useNewPilotApplications } from './api';
import { AuditTab } from './AuditTab';
import { BillingTab } from './BillingTab';
import { CardsTab } from './CardsTab';
import { useConsoleNews } from './consoleAlertsApi';
import { ActivityTab, PlansTab } from './HistoryTabs';
import { ImportsTab } from './ImportsTab';
import { useWaitingImports } from './importsApi';
import { OverviewTab } from './OverviewTab';
import { PilotTab } from './PilotTab';
import type { SalonFilter } from './salonFilter';
import { SalonsTab } from './SalonsTab';
import { SupportTab } from './SupportTab';
import { useSupportInbox } from '@/features/support/adminApi';

type Tab = 'overview' | 'alerts' | 'salons' | 'pilot' | 'settings' | 'support' | 'imports' | 'accounts' | 'plans' | 'cards' | 'activity' | 'audit';
const TABS: Tab[] = ['overview', 'alerts', 'salons', 'pilot', 'settings', 'support', 'imports', 'accounts', 'plans', 'cards', 'activity', 'audit'];
const isTab = (v: unknown): v is Tab => TABS.includes(v as Tab);

/**
 * The platform console (owner, 2026-10-06): the whole service in one place for platform owners — even one with no
 * salon of their own. Everyone else is sent home.
 */
export function ConsoleScreen() {
  const { t } = useTranslation();
  const pilotNew = useNewPilotApplications();
  const inbox = useSupportInbox();
  // Support conversations waiting for a person (owner's brief, Part E2).
  const waiting = (inbox.data ?? []).filter((r) => r.stage === 'waiting_team').length;
  // Also at /admin (full update, Phase 6 g); never listed by search engines. New pilot applications and support
  // conversations waiting for you show in the browser tab: "(1) Platform console" (owner's fix list A1).
  // Files salons gave the team to import (Release 5).
  const files = useWaitingImports();
  // New salons, plans and payments (new salon alert, 29 Dec 2026).
  const news = useConsoleNews();
  const pending = pilotNew + waiting + files + news;
  usePageMeta(pending ? `(${pending}) ${t('console.title')}` : t('console.title'), null, { noindex: true });
  const { status } = useSession();
  const openYourLogin = useContext(YourLoginContext);
  const admin = useIsPlatformAdmin();
  const payment = usePaymentDetails();
  // A link can open a tab: /console?tab=pilot (the bell's row, the application email), and a support conversation:
  // /console?tab=support&thread=… (the alert email, pending work of 28 Nov, 1.2), or one salon by its code:
  // /console?tab=salons&salon=… (the new salon alert).
  const params = useLocalSearchParams<{ tab?: string; thread?: string; salon?: string }>();
  const asked = params.tab;
  const [tab, setTab] = useState<Tab>(isTab(asked) ? asked : 'overview');
  const counted: Partial<Record<Tab, number>> = { alerts: news, support: waiting, pilot: pilotNew, imports: files };
  const [paying, setPaying] = useState(false);
  // History of one salon, opened from its row.
  const [salonFilter, setSalonFilter] = useState<{ id: string; name: string } | null>(null);
  // Where Salons opens: a group, or one salon (from the Overview's lists).
  const [salonsStart, setSalonsStart] = useState<{ filter: SalonFilter; salon?: string }>({ filter: 'all', salon: params.salon });
  const link = `${asked ?? ''}:${params.salon ?? ''}`;
  const [lastLink, setLastLink] = useState(link);
  if (link !== lastLink) {
    setLastLink(link);
    if (isTab(asked)) setTab(asked);
    if (params.salon) setSalonsStart({ filter: 'all', salon: params.salon });
  }

  if (status === 'signedOut' || status === 'error') return <Redirect href="/welcome" />;
  if (admin.data === false) return <Redirect href="/" />;
  return (
    <>
      <Screen
        width="full"
        header={
          <HeaderBand
            title={t('console.title')}
            subtitle={`${t('console.subtitle')} · ${t('console.dubaiTime')}`}
            onBack={onConsoleAddress ? undefined : true}
            right={
              <>
                <IconButton
                  icon="bell"
                  accessibilityLabel={t('console.alerts.bell', { count: news })}
                  badge={news || undefined}
                  onPress={() => setTab('alerts')}
                  testID="console-bell"
                />
                {onConsoleAddress ? (
                  // Three round buttons, so they stay beside the title on a phone.
                  <>
                    <IconButton icon="creditCard" accessibilityLabel={t('admin.pay.button')} onPress={() => setPaying(true)} testID="admin-pay" />
                    <IconButton icon="user" accessibilityLabel={t('consoleLogin.yours')} onPress={openYourLogin} testID="console-your-login" />
                  </>
                ) : (
                  <Button label={t('admin.pay.button')} icon="creditCard" size="sm" variant="secondary" onPress={() => setPaying(true)} testID="admin-pay" />
                )}
              </>
            }
          >
            <PillTabs<Tab>
              items={TABS.map((k) => ({
                key: k,
                label: t(`console.tabs.${k}`),
                // A red count, as on More's row (1.2).
                badge: counted[k] || undefined,
              }))}
              value={tab}
              onChange={(k) => {
                setSalonsStart({ filter: 'all' });
                setTab(k);
              }}
              testID="console-tab"
            />
          </HeaderBand>
        }
      >
        <View style={styles.body}>
          {tab === 'overview' ? (
            <OverviewTab
              onOpenPilot={() => setTab('pilot')}
              onOpenSupport={() => setTab('support')}
              onOpenSalons={(f) => {
                setSalonsStart({ filter: f });
                setTab('salons');
              }}
              onOpenSalon={(code) => {
                setSalonsStart({ filter: 'all', salon: code });
                setTab('salons');
              }}
            />
          ) : null}
          {tab === 'alerts' ? <AlertsTab /> : null}
          {tab === 'salons' ? (
            <SalonsTab
              key={`${salonsStart.filter}:${salonsStart.salon ?? ''}`}
              startFilter={salonsStart.filter}
              startSalon={salonsStart.salon}
              onHistory={(salon) => {
                setSalonFilter(salon);
                setTab('activity');
              }}
            />
          ) : null}
          {tab === 'pilot' ? <PilotTab /> : null}
          {tab === 'settings' ? <BillingTab /> : null}
          {tab === 'support' ? <SupportTab thread={params.thread} /> : null}
          {tab === 'imports' ? <ImportsTab /> : null}
          {tab === 'accounts' ? <AccountsTab /> : null}
          {tab === 'plans' ? <PlansTab /> : null}
          {tab === 'cards' ? <CardsTab /> : null}
          {tab === 'activity' ? <ActivityTab salon={salonFilter} onClear={() => setSalonFilter(null)} /> : null}
          {tab === 'audit' ? <AuditTab /> : null}
        </View>
      </Screen>
      <PaymentDetailsSheet open={paying} onClose={() => setPaying(false)} current={payment.data} />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
});
