/**
 * A "not yet" answer (Help A to Z, Part 4): what Saloqo doesn't have yet and what to do today, with Ask For This
 * Feature for the owner and managers (counted once a salon). Other logins are told to ask their owner.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { useSession } from '@/features/auth/session';
import { spacing } from '@/theme';
import { Button, Card, FormError, Text } from '@/ui';

import { canAskFeature, useHelpAskFeature } from './api';
import type { NotYet } from './notYet';
import { notYetText } from './notYetSearch';
import { readerLanguage, useHelpText } from './useHelp';
import { Words } from './Words';

export function AskFeature({ feature, testID }: { feature: string; testID: string }) {
  const { t } = useTranslation();
  const { business, role } = useSession();
  const ask = useHelpAskFeature();
  if (!business || !role) return null;
  if (!canAskFeature(role)) {
    return (
      <Text variant="small" color="textSecondary" testID={`${testID}-ask-owner`}>
        {t('help.askOwnerForFeature')}
      </Text>
    );
  }
  if (ask.isSuccess) {
    return (
      <Text variant="small" color="primaryText" testID={`${testID}-asked`}>
        {t(ask.data ? 'help.asked' : 'help.alreadyAsked')}
      </Text>
    );
  }
  return (
    <>
      <Button
        label={t('help.askFeature')}
        icon="megaphone"
        variant="secondary"
        size="md"
        loading={ask.isPending}
        onPress={() => ask.mutate(feature)}
        testID={`${testID}-ask`}
      />
      <FormError error={ask.error} />
    </>
  );
}

export function NotYetCard({ item, testID = 'help-not-yet' }: { item: NotYet; testID?: string }) {
  const { t, i18n } = useTranslation();
  const { word } = useHelpText();
  const body = notYetText(item, readerLanguage(i18n.language));
  return (
    <Card variant="tinted" style={styles.card} testID={testID}>
      <Text variant="small" weight="semibold" color="primaryText">
        {t('help.notYetTitle')}
      </Text>
      <Text variant="bodyStrong" testID={`${testID}-title`}>
        {body.title}
      </Text>
      <Words text={body.answer} word={word} testID={`${testID}-answer`} />
      <AskFeature feature={item.id} testID={testID} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
});
