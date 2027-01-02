import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { businessDate, type BusinessDate } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { useDates } from '@/lib/useDates';
import { spacing, type Tone } from '@/theme';
import { Button, Card, DateField, FormError, QueryState, StatusPill, Text, useToast } from '@/ui';

import { licenceDaysLeft } from './LicenceNotice';
import { useConsoleTime } from './zone';

const SHOWN = 5;
const PAUSE_HOURS = 3;
/** The email about the store's key goes 14 days before its last day. */
const KEY_DAYS = 14;

export interface NightCopies {
  on: boolean;
  paused_until: string | null;
  key_ends_on: string | null;
  used_mb: number;
  warn_mb: number;
  limit_mb: number;
  /** A copy that could pass this does not start. */
  stop_mb: number;
  /** The highest size during the last copy. */
  peak_mb: number | null;
  traffic_mb: number;
  traffic_limit_mb: number;
  stored: number;
  oldest: string | null;
  last: { at: string; tables: number; rows: number; parts: number; mb: number; outside: 'told' | 'not_told' | null } | null;
  nights: { id: string; started_at: string; state: 'working' | 'good' | 'failed'; by_hand: boolean; why: string | null; deleted_at: string | null }[];
}

const KEY = ['platform', 'night'];

function useNightCopies() {
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<NightCopies> => {
      const { data, error } = await supabase.rpc('admin_night_copies');
      if (error) throw error;
      return data as unknown as NightCopies;
    },
  });
}

function useNight<T, R>(run: (value: T) => PromiseLike<{ data: R; error: Error | null }>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (value: T) => {
      const { data, error } = await run(value);
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: KEY });
      void client.invalidateQueries({ queryKey: ['platform', 'audit'] });
    },
  });
}

/**
 * The nightly locked copy (owner, 2 Jan 2027; migration 257): the last good one, how many are in the private store, the
 * space, the last day of the store's key, a pause for an update, and the last nights. Never where the store is.
 */
export function NightCopy() {
  const query = useNightCopies();
  return (
    <Card variant="outlined" style={styles.card} testID="console-night">
      <QueryState query={query}>{(n) => <Body n={n} />}</QueryState>
    </Card>
  );
}

function pill(n: NightCopies): { tone: Tone; label: 'on' | 'off' | 'paused' | 'problem' } {
  if (!n.on) return { tone: 'neutral', label: 'off' };
  if (n.paused_until) return { tone: 'warning', label: 'paused' };
  const newest = n.nights.find((x) => x.state !== 'working');
  return newest?.state === 'failed' ? { tone: 'error', label: 'problem' } : { tone: 'success', label: 'on' };
}

function Body({ n }: { n: NightCopies }) {
  const { t, i18n } = useTranslation();
  const time = useConsoleTime();
  const dates = useDates();
  const toast = useToast();
  const pause = useNight((hours: number) => supabase.rpc('admin_night_pause', { p_hours: hours }));
  const now = useNight((_: void) => supabase.rpc('admin_night_now'));
  const number = (v: number) => v.toLocaleString(i18n.language === 'ar' ? 'en' : i18n.language);
  const state = pill(n);
  return (
    <>
      <View>
        <View style={styles.head}>
          <Text variant="h4" style={styles.title}>
            {t('console.night.title')}
          </Text>
          <StatusPill tone={state.tone} label={t(`console.night.${state.label}`)} />
        </View>
        <Text variant="small" color="textSecondary">
          {t('console.night.note')}
        </Text>
      </View>
      {!n.on ? <Text>{t('console.night.offNote')}</Text> : null}
      {n.paused_until ? <Text testID="console-night-paused">{t('console.night.pausedNote', { when: time.at(n.paused_until) })}</Text> : null}
      <View style={styles.line}>
        <Text variant="bodyStrong" testID="console-night-last">
          {n.last ? t('console.night.last', { when: time.at(n.last.at), rows: number(n.last.rows), mb: n.last.mb }) : t('console.night.none')}
        </Text>
        {n.last ? <Text variant="small">{t('console.night.safe')}</Text> : null}
        {n.last?.outside === 'not_told' ? <Text variant="small">{t('console.night.outsideNo')}</Text> : null}
        <Text variant="small" color="textSecondary">
          {n.oldest ? t('console.night.stored', { n: n.stored, date: dates.day(n.oldest, 'd MMM yyyy') }) : t('console.night.storedNone')}
        </Text>
      </View>
      <View style={styles.line}>
        <Text variant="bodyStrong" testID="console-night-space">
          {t('console.night.space', { used: n.used_mb, limit: n.limit_mb })}
        </Text>
        <Text variant="small" color="textSecondary">
          {[n.peak_mb === null ? null : t('console.night.peak', { mb: n.peak_mb }), t('console.night.spaceNote', { warn: n.warn_mb, stop: n.stop_mb })].filter(Boolean).join(' ')}
        </Text>
        <Text variant="small" color="textSecondary">
          {t('console.night.traffic', { used: number(n.traffic_mb), limit: number(n.traffic_limit_mb) })}
        </Text>
      </View>
      <StoreKey ends={n.key_ends_on} />
      {n.on ? (
        <View style={styles.wrap}>
          <Button
            label={t(n.paused_until ? 'console.night.resume' : 'console.night.pause')}
            variant="secondary"
            size="sm"
            loading={pause.isPending}
            onPress={() => pause.mutate(n.paused_until ? 0 : PAUSE_HOURS)}
            testID="console-night-pause"
          />
          <Button
            label={t('console.night.now')}
            variant="secondary"
            size="sm"
            loading={now.isPending}
            onPress={() => now.mutate(undefined, { onSuccess: (did) => toast(t(did === 'started' ? 'console.night.started' : 'console.night.notStarted')) })}
            testID="console-night-now"
          />
        </View>
      ) : null}
      <FormError error={pause.error ?? now.error} />
      <Nights rows={n.nights} />
    </>
  );
}

function StoreKey({ ends }: { ends: string | null }) {
  const { t } = useTranslation();
  const dates = useDates();
  const toast = useToast();
  const [day, setDay] = useState<BusinessDate | ''>('');
  const save = useNight((p: string) => supabase.rpc('admin_night_key', { p_ends_on: p }));
  const left = ends ? licenceDaysLeft(ends) : null;
  return (
    <View style={styles.key}>
      <View style={styles.line}>
        <Text variant="bodyStrong" testID="console-night-key">
          {ends ? t('console.night.key', { date: dates.day(ends, 'd MMM yyyy') }) : t('console.night.keyNone')}
        </Text>
        {left !== null && left <= KEY_DAYS ? <Text variant="small">{t(left < 0 ? 'console.night.keyOver' : 'console.night.keySoon')}</Text> : null}
      </View>
      <DateField label={t('console.night.keyField')} value={day} onChange={setDay} min={businessDate()} clearable testID="console-night-key-day" />
      {day ? (
        <Button
          label={t('console.night.keySave')}
          size="sm"
          loading={save.isPending}
          onPress={() =>
            save.mutate(day, {
              onSuccess: () => {
                setDay('');
                toast(t('console.night.keySaved'));
              },
            })
          }
          testID="console-night-key-save"
        />
      ) : null}
      <FormError error={save.error} />
    </View>
  );
}

const TONE: Record<NightCopies['nights'][number]['state'], Tone> = { good: 'success', failed: 'error', working: 'neutral' };

function Nights({ rows }: { rows: NightCopies['nights'] }) {
  const { t } = useTranslation();
  const time = useConsoleTime();
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  return (
    <View style={styles.key}>
      <Text variant="bodyStrong">{t('console.night.nights')}</Text>
      {(all ? rows : rows.slice(0, SHOWN)).map((r) => (
        <View key={r.id} style={styles.line} testID={`console-night-${r.state}`}>
          <View style={styles.head}>
            <Text style={styles.title}>{[time.at(r.started_at), r.by_hand ? t('console.night.byHand') : null].filter(Boolean).join(' · ')}</Text>
            <StatusPill
              tone={r.deleted_at && r.state === 'good' ? 'neutral' : TONE[r.state]}
              label={t(r.deleted_at && r.state === 'good' ? 'console.night.gone' : `console.night.${r.state}`)}
            />
          </View>
          {r.why ? (
            <Text variant="small" color="textSecondary">
              {r.why}
            </Text>
          ) : null}
        </View>
      ))}
      {rows.length > SHOWN && !all ? (
        <Button label={t('console.night.showAll', { n: rows.length })} variant="ghost" size="sm" onPress={() => setAll(true)} testID="console-night-all" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  key: { gap: spacing.sm },
  line: { gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
