import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatBusinessDate } from '@/lib/dates';
import { spacing, type Tone } from '@/theme';
import { Card, StatusPill, Text } from '@/ui';

import type { Health, HealthLine } from './overviewApi';
import { useConsoleTime } from './zone';

const failing = (l: HealthLine) => l.fails_24h > 0 || (l.last_fail_at !== null && (l.last_ok_at === null || l.last_fail_at > l.last_ok_at));

type Line = 'email' | 'card_webhook' | 'rates' | 'push';
/** Before the first try there is nothing to judge (owner's brief, item 7): said as what has not happened yet. */
const NOTHING = {
  email: 'console.health.nothingSent',
  card_webhook: 'console.health.nothingReceived',
  rates: 'console.health.nothingFetched',
  push: 'console.health.nothingSent',
} as const;

/** Problem, Working, or "Nothing sent yet" until the first email (the first card notice, the first rates). */
export function healthPill(
  key: Line,
  l: HealthLine,
): { tone: Tone; label: 'console.health.problem' | 'console.health.ok' | (typeof NOTHING)[Line] } {
  if (failing(l)) return { tone: 'warning', label: 'console.health.problem' };
  if (l.last_ok_at) return { tone: 'success', label: 'console.health.ok' };
  return { tone: 'neutral', label: NOTHING[key] };
}

/**
 * B10 System health (owner's brief, Part B): emails the service sends, alerts to phones and browsers, Creem's card-payment notices, the daily exchange
 * rates, and errors people met in the app, each with the last success and the last failure (and why); and the last daily
 * copy. Card requests without a signature are not from Creem: said, and never a problem. Sign-up and password emails
 * are sent by Supabase itself, so they are not seen here.
 */
export function HealthCard({ health: h }: { health: Health }) {
  const { t, i18n } = useTranslation();
  const time = useConsoleTime();
  const line = (key: Line, title: string, extra?: string) => {
    const l = h[key];
    // The app can be newer than the database for a moment.
    if (!l) return null;
    const bad = failing(l);
    const pill = healthPill(key, l);
    return (
      <View style={styles.line} testID={`console-health-${key}`}>
        <View style={styles.head}>
          <Text variant="bodyStrong" style={styles.title}>
            {title}
          </Text>
          <StatusPill tone={pill.tone} label={t(pill.label)} />
        </View>
        {extra ? (
          <Text variant="small" color="textSecondary">
            {extra}
          </Text>
        ) : null}
        {l.last_ok_at || l.last_fail_at ? (
          <Text variant="small" color="textSecondary">
            {[
              t('console.health.day', { ok: l.ok_24h, fails: l.fails_24h }),
              l.last_ok_at ? t('console.health.lastOk', { when: time.at(l.last_ok_at) }) : t('console.health.neverOk'),
            ].join(' · ')}
          </Text>
        ) : null}
        {l.last_fail_at ? (
          <Text variant="small" color={bad ? 'text' : 'textSecondary'}>
            {t('console.health.lastFail', { when: time.at(l.last_fail_at), why: l.last_fail ?? '—' })}
          </Text>
        ) : null}
        {l.last_refused_at ? (
          <Text variant="small" color="textSecondary" testID={`console-health-${key}-refused`}>
            {l.refused_24h ? t('console.health.refused', { count: l.refused_24h }) : t('console.health.lastRefused', { when: time.at(l.last_refused_at) })}
          </Text>
        ) : null}
      </View>
    );
  };
  return (
    <Card variant="outlined" style={styles.card} testID="console-health">
      <Text variant="h4">{t('console.health.title')}</Text>
      {line('email', t('console.health.email'), t('console.health.emailNote'))}
      {line('push', t('console.health.alerts'), t('console.health.alertsNote'))}
      {line('card_webhook', t('console.health.cards'), t('console.health.cardsMode', { mode: t(`console.cards.modes.${h.card_payments}`) }))}
      {line('rates', t('console.health.rates'), h.rates_day ? t('console.health.ratesDay', { date: formatBusinessDate(h.rates_day, 'd MMM yyyy', i18n.language) }) : t('console.health.ratesFixed'))}
      <View style={styles.line} testID="console-health-app">
        <View style={styles.head}>
          <Text variant="bodyStrong" style={styles.title}>
            {t('console.health.app')}
          </Text>
          <StatusPill tone={h.app_errors_24h > 0 ? 'warning' : 'success'} label={t('console.health.appErrors', { n: h.app_errors_24h })} />
        </View>
        {h.app_errors.map((e, i) => (
          <Text key={`${e.at}-${i}`} variant="small" color="textSecondary" numberOfLines={3}>
            {[time.at(e.at), e.salon ?? t('console.health.noSalon'), e.screen, e.detail].filter(Boolean).join(' · ')}
          </Text>
        ))}
      </View>
      <Backups copy={h.backup} />
    </Card>
  );
}

const COPY = /^([\d.]+) MB, (\d+) rows, (\d+) files$/;
/** A daily copy can start a little later than the day before. */
const LATE_MS = 26 * 3_600_000;

/** The last daily copy with its time and size; before the first one, that there is none. */
function Backups({ copy }: { copy?: HealthLine }) {
  const { t, i18n } = useTranslation();
  const time = useConsoleTime();
  const [now] = useState(() => Date.now());
  const at = copy?.last_ok_at;
  const size = COPY.exec(copy?.last_ok ?? '');
  const n = (v: string) => Number(v).toLocaleString(i18n.language === 'ar' ? 'en' : i18n.language);
  const late = at ? now - Date.parse(at) > LATE_MS : false;
  return (
    <View style={styles.line} testID="console-health-backup">
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.title}>
          {t('console.health.backups')}
        </Text>
        {at ? <StatusPill tone={late ? 'warning' : 'success'} label={t(late ? 'console.health.problem' : 'console.health.ok')} /> : null}
      </View>
      <Text variant="small" color="textSecondary">
        {at
          ? size
            ? t('console.health.lastCopy', { when: time.at(at), mb: size[1], rows: n(size[2]!), files: n(size[3]!) })
            : t('console.health.lastOk', { when: time.at(at) })
          : t('console.health.backupsNote')}
      </Text>
      {late ? <Text variant="small">{t('console.health.copyLate')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg },
  line: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flexShrink: 1 },
});
