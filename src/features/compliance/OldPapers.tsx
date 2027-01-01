/**
 * Copies of papers from before (The Safe Way). Saloqo keeps no new ones; the owner downloads what is here. Nothing is
 * deleted by the app: that is a separate step, after the owner of Saloqo says so.
 */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { supabase } from '@/lib/supabase';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, FormError, HeaderBand, ListRow, QueryState, Screen, Text } from '@/ui';

import { oldKind } from './kinds';
import { useDocName } from './labels';

export interface OldPaper {
  id: string;
  kind: 'paper' | 'hygiene' | 'wps' | 'other';
  doc_type: string | null;
  number: string | null;
  path: string | null;
  added_on: string;
  holder: string | null;
}

export function useOldPapers() {
  const { business, role } = useWorkspace();
  return useQuery({
    enabled: role === 'owner',
    queryKey: [...keys.compliance(business.id), 'old'],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('old_papers', { p_business: business.id });
      if (error) throw error;
      return data as unknown as { until: string | null; papers: OldPaper[] };
    },
  });
}

/** The kind message, only for an owner whose salon has old copies. */
export function OldPapersCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  const dates = useDates();
  const router = useRouter();
  const old = useOldPapers().data;
  // No day is set: nothing was announced (before the last file is live, or after a way back).
  if (!old?.papers.length || !old.until) return null;
  const n = old.papers.length;
  const kind = oldKind(old.papers);
  const open = old.until >= new Date().toISOString().slice(0, 10);
  return (
    <Card variant="tinted" style={[styles.card, style]} testID="old-papers">
      <Text variant="h4">{t(kind === 'numbers' ? 'compliance.old.titleNumbers' : 'compliance.old.title')}</Text>
      <Text>{open ? t(`compliance.old.${kind}.by`, { n, date: dates.day(old.until, 'd MMMM yyyy') }) : t(`compliance.old.${kind}.now`, { n })}</Text>
      <View style={styles.row}>
        <Button label={t(kind === 'numbers' ? 'compliance.old.seeNumbers' : 'compliance.old.see')} icon={kind === 'numbers' ? undefined : 'download'} size="md" onPress={() => router.push('/old-papers')} testID="old-papers-open" />
      </View>
    </Card>
  );
}

export function OldPapersScreen() {
  const { t } = useTranslation();
  const dates = useDates();
  const docName = useDocName();
  const old = useOldPapers();
  const get = useMutation({
    mutationFn: async (path: string) => {
      const { data, error } = await supabase.storage.from('documents').createSignedUrl(path, 60, { download: path.split('/').pop() });
      if (error) throw error;
      await Linking.openURL(data.signedUrl);
    },
  });
  return (
    <Screen header={<HeaderBand title={t(old.data?.papers.length && oldKind(old.data.papers) === 'numbers' ? 'compliance.old.screenNumbers' : 'compliance.old.screen')} onBack />}>
      <QueryState query={old} isEmpty={(o) => o.papers.length === 0} empty={<Text color="textSecondary">{t('compliance.old.none')}</Text>}>
        {(o) => (
          <View style={styles.list}>
            <FormError error={get.error} />
            {o.papers.map((p) => (
              <ListRow
                key={p.id}
                testID={`old-paper-${p.kind}`}
                title={p.doc_type ? docName(p.doc_type) : t(`compliance.old.kinds.${p.kind}`)}
                meta={[
                  [p.holder, dates.day(p.added_on, 'd MMM yyyy')].filter(Boolean).join(' · '),
                  ...(p.number ? [t('compliance.old.number', { number: p.number })] : []),
                ]}
                trailing={
                  p.path ? (
                    <Button
                      label={t('compliance.old.download')}
                      size="sm"
                      variant="outline"
                      loading={get.isPending && get.variables === p.path}
                      onPress={() => get.mutate(p.path!)}
                      testID="old-paper-download"
                    />
                  ) : undefined
                }
              />
            ))}
          </View>
        )}
      </QueryState>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row' },
  list: { gap: spacing.sm },
});
