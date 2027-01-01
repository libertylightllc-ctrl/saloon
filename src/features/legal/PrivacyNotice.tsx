import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession, useWorkspace } from '@/features/auth/session';
import { spacing, useTheme } from '@/theme';
import { Button, Card, Icon, Text } from '@/ui';

import { useLegalDates, useMyConsents } from './consents';

/** This notice. The next important change of the Privacy page gets its own name and words, so everyone sees that one too. */
const NOTICE = 'safety-copies';
/** The page changed after this day; until then nothing is said. */
const BEFORE = '2026-12-31';

/**
 * Home: "Our Privacy page has changed" (owner, 2 Jan 2027). The page promises to tell owners in the app about important
 * changes. Only owners see it, once on each device, and only those who joined before the change: a new owner has read
 * the new page. Nothing to accept and no email.
 */
export function PrivacyNotice() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { session } = useSession();
  const owner = useWorkspace().role === 'owner';
  const mine = useMyConsents(owner).data;
  const changed = useLegalDates().data?.privacy;
  const key = `notice.${NOTICE}.${session?.user.id ?? ''}`;
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    let here = true;
    AsyncStorage.getItem(key)
      .then((v) => here && setSeen(v !== null))
      .catch(() => undefined);
    return () => {
      here = false;
    };
  }, [key]);
  if (seen || !owner || !mine?.accepted_at || mine.needs_terms || !changed || changed <= BEFORE || mine.accepted_at.slice(0, 10) >= changed) return null;
  const done = () => {
    setSeen(true);
    AsyncStorage.setItem(key, '1').catch(() => undefined);
  };
  return (
    <Card variant="outlined" style={styles.card} testID="privacy-notice">
      <View style={styles.row}>
        <Icon name="shield" size={20} color={theme.colors.primary500} />
        <View style={styles.flex}>
          <Text variant="h4">{t('legal.notice.title')}</Text>
          <Text variant="small" color="textSecondary">
            {t('legal.notice.body')}
          </Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Button
          label={t('legal.notice.read')}
          size="sm"
          variant="outline"
          onPress={() => {
            done();
            router.push('/privacy');
          }}
          testID="privacy-notice-read"
        />
        <Button label={t('legal.notice.ok')} size="sm" variant="ghost" onPress={done} testID="privacy-notice-ok" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  flex: { flex: 1, gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
