/**
 * "In Your Salon" under an article's short answer (Help A to Z, Part 5): the setup checks of this article that fail at
 * the branch open now, one line each, and Go There (the screen that fixes the first one this login can fix). Nothing while loading or on an
 * error. The chat shows the lines in its answer, so there only the button is added (SetupFix).
 */
import { type Href, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/features/auth/session';
import { spacing } from '@/theme';
import { Button, Card, Icon, Text, useToneColors } from '@/ui';

import { checksFor } from '../../../supabase/functions/_shared/setupChecks';
import { fixRoute } from './fixRoute';
import { useSetupChecks } from './useSetupChecks';

function useFailing(article: string) {
  const { branch, role } = useSession();
  const checks = useSetupChecks(branch?.id);
  const failing = checks.data ? checksFor(article, checks.data) : [];
  return { failing, route: fixRoute(article, failing, role) };
}

/** Go There alone: nothing when this login can't fix it, or once it is set up. */
export function SetupFix({ article, testID }: { article: string; testID: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { route } = useFailing(article);
  if (!route) return null;
  return (
    <Button
      label={t('help.checkFix')}
      icon="externalLink"
      variant="secondary"
      size="sm"
      onPress={() => router.push(route as Href)}
      testID={testID}
    />
  );
}

export function InYourSalon({ article }: { article: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const warn = useToneColors('warning');
  const { failing, route } = useFailing(article);
  if (!failing.length) return null;
  return (
    <Card variant="tinted" style={styles.card} testID="help-in-your-salon">
      <Text variant="small" weight="semibold" color="primaryText">
        {t('help.inYourSalon')}
      </Text>
      {failing.map((c) => (
        <View key={c} style={styles.line} testID={`help-check-${c}`}>
          <Icon name="alert" size={18} color={warn.ink} />
          <Text variant="body" style={styles.flex}>
            {t(`help.check.${c}`)}
          </Text>
        </View>
      ))}
      {route ? (
        <Button
          label={t('help.checkFix')}
          icon="externalLink"
          variant="secondary"
          size="md"
          onPress={() => router.push(route as Href)}
          testID="help-check-fix"
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  line: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
