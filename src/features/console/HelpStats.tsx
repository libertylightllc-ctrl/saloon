/**
 * The Console's help cards (Help A to Z, Part 5), above the support inbox: AI use today against the free plans,
 * questions no article answered, "No" answers by article, and Ask For This Feature by feature and country.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { HELP_ARTICLES } from '@/features/help/articles';
import { NOT_YET } from '@/features/help/notYet';
import { countryName } from '@/lib/countries';
import { spacing } from '@/theme';
import { Button, Card, StatusPill, Text } from '@/ui';

import { dayLines, GROQ_FREE, nearLimit, TIPS_PER_DAY, type AiDay } from './aiLimits';
import { useHelpStats, type HelpStats } from './helpStatsApi';
import { useConsoleTime } from './zone';

const FIRST = 10;

/** One use line; past 80% of the limit (or any refusal) its mark turns the danger tone. */
function UseLine({
  label,
  mark,
  danger,
  testID,
}: {
  label: string;
  mark?: string;
  danger: boolean;
  testID?: string;
}) {
  return (
    <View style={styles.count} testID={testID}>
      <Text variant="small" color={danger ? 'text' : 'textSecondary'} style={styles.flex}>
        {label}
      </Text>
      {mark ? (
        <StatusPill
          tone={danger ? 'error' : 'success'}
          label={mark}
          testID={testID ? `${testID}-${danger ? 'danger' : 'ok'}` : undefined}
        />
      ) : null}
    </View>
  );
}

const share = (used: number, limit: number) => `${Math.floor((used / limit) * 100)}%`;

function AiUseCard({ days }: { days: AiDay[] }) {
  const { t, i18n } = useTranslation();
  const n = (v: number) => v.toLocaleString(i18n.language);
  const tips = days.reduce((s, d) => s + Number(d.tips), 0);
  const shown: AiDay[] = ['groq', 'cloudflare'].map(
    (p) =>
      days.find((d) => d.provider === p) ?? {
        provider: p,
        calls: 0,
        ok: 0,
        refused: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        tips: 0,
      },
  );
  return (
    <Card variant="outlined" style={styles.card} testID="console-ai-today">
      <Text variant="h4" weight="semibold">
        {t('console.help.aiTitle')}
      </Text>
      {shown.map((d) => (
        <View key={d.provider} style={styles.block} testID={`console-ai-${d.provider}`}>
          <Text variant="bodyStrong">
            {t(`console.help.provider.${d.provider as 'groq' | 'cloudflare'}`)}
          </Text>
          {dayLines(d).map((l) => (
            <UseLine
              key={l.key}
              label={t(`console.help.${l.key}`, { used: n(l.used), limit: n(l.limit) })}
              mark={share(l.used, l.limit)}
              danger={l.near}
              testID={`console-ai-${d.provider}-${l.key}`}
            />
          ))}
          <UseLine
            label={t('console.help.refused', { n: n(Number(d.refused)) })}
            danger={Number(d.refused) > 0}
          />
          {d.provider === 'groq' ? (
            <Text variant="small" color="textSecondary">
              {t('console.help.perMinute', {
                requests: n(GROQ_FREE.requestsPerMinute),
                tokens: n(GROQ_FREE.tokensPerMinute),
              })}
            </Text>
          ) : null}
        </View>
      ))}
      <UseLine
        label={t('console.help.tips', { n: tips, limit: TIPS_PER_DAY })}
        mark={share(tips, TIPS_PER_DAY)}
        danger={nearLimit(tips, TIPS_PER_DAY)}
        testID="console-ai-tips"
      />
    </Card>
  );
}

function MissesCard({ misses }: { misses: HelpStats['misses'] }) {
  const { t } = useTranslation();
  const time = useConsoleTime();
  const [all, setAll] = useState(false);
  const shown = all ? misses : misses.slice(0, FIRST);
  return (
    <Card variant="outlined" style={styles.card} testID="console-help-misses">
      <Text variant="h4" weight="semibold">
        {t('console.help.missesTitle')}
      </Text>
      {shown.length === 0 ? (
        <Text variant="small" color="textSecondary">
          {t('console.help.none')}
        </Text>
      ) : null}
      {shown.map((m, i) => (
        <View key={`${m.at}-${i}`} style={styles.row}>
          <Text variant="body">{m.question}</Text>
          <Text variant="small" color="textSecondary">
            {[
              m.language,
              m.role ? t(`roles.${m.role as 'owner'}`) : t('console.help.visitor'),
              t(`console.help.source.${m.source === 'chat' ? 'chat' : 'search'}`),
              time.mine(m.at),
            ].join(' · ')}
          </Text>
        </View>
      ))}
      {!all && misses.length > FIRST ? (
        <Button
          label={t('console.help.showMore')}
          variant="secondary"
          size="sm"
          onPress={() => setAll(true)}
          testID="console-help-misses-more"
        />
      ) : null}
    </Card>
  );
}

function CountCard({
  title,
  rows,
  testID,
}: {
  title: string;
  rows: { key: string; label: string; count: string }[];
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <Card variant="outlined" style={styles.card} testID={testID}>
      <Text variant="h4" weight="semibold">
        {title}
      </Text>
      {rows.length === 0 ? (
        <Text variant="small" color="textSecondary">
          {t('console.help.none')}
        </Text>
      ) : null}
      {rows.map((r) => (
        <View key={r.key} style={styles.count}>
          <Text variant="body" style={styles.flex}>
            {r.label}
          </Text>
          <Text variant="small" color="textSecondary" tabular>
            {r.count}
          </Text>
        </View>
      ))}
    </Card>
  );
}

const articleTitle = (id: string) => HELP_ARTICLES.find((a) => a.id === id)?.text.en.title ?? id;
const featureTitle = (id: string) => NOT_YET.find((f) => f.id === id)?.text.en.title ?? id;

/** Shown in the Console's support tab, above the inbox. Nothing while loading or when it can't be read. */
export function HelpStatsCards() {
  const { t, i18n } = useTranslation();
  const stats = useHelpStats(30);
  if (!stats.data) return null;
  const s = stats.data;
  return (
    <View style={styles.list} testID="console-help-stats">
      <AiUseCard days={s.ai_today ?? []} />
      <MissesCard misses={s.misses ?? []} />
      <CountCard
        title={t('console.help.notHelpedTitle')}
        testID="console-help-not-helped"
        rows={(s.not_helped ?? []).map((r) => ({
          key: r.article,
          label: articleTitle(r.article),
          count: t('console.help.noYes', { no: r.no, yes: r.yes }),
        }))}
      />
      <CountCard
        title={t('console.help.asksTitle')}
        testID="console-help-asks"
        rows={(s.asks ?? []).map((r) => ({
          key: `${r.feature}-${r.country}`,
          label: `${featureTitle(r.feature)} · ${r.country ? countryName(r.country, i18n.language) : t('console.help.noCountry')}`,
          count: t('console.help.salons', { n: Number(r.salons) }),
        }))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: { gap: spacing.sm },
  block: { gap: spacing.xs },
  row: { gap: 2 },
  count: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  flex: { flex: 1 },
});
