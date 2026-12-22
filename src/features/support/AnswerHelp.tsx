/**
 * Under a help assistant's answer in the chat (Help A to Z, Part 4): Open The Article and "Did this help?" when the
 * answer came from an article (or a saved answer, setup help or the AI naming one), and Ask For This Feature when it
 * was a "not yet". An answer that ends with In Your Salon also gets Go There, when this login can fix it. Messages without these fields (older answers, a person's replies) show nothing.
 */
import { type Href, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { helpArticle, HELP_ARTICLES } from '@/features/help/articles';
import { SetupFix } from '@/features/help/InYourSalon';
import { AskFeature } from '@/features/help/NotYetCard';
import { notYetItem } from '@/features/help/notYet';
import { RateHelp } from '@/features/help/RateHelp';
import { spacing } from '@/theme';
import { Button } from '@/ui';

import { hasSetupLines } from '../../../supabase/functions/_shared/setupChecks';
import type { AnswerLayer, SupportMessage } from './api';

const FROM_ARTICLE: readonly AnswerLayer[] = ['saved', 'article', 'setup', 'ai'];

export function AnswerHelp({ message }: { message: SupportMessage }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { layer, article_id: id } = message;
  if (message.author !== 'assistant' || !layer || !id) return null;
  const testID = `chat-help-${message.id}`;

  if (layer === 'not_yet') {
    const item = notYetItem(id);
    return item ? (
      <View style={styles.block}>
        <AskFeature feature={item.id} testID={testID} />
      </View>
    ) : null;
  }
  if (!FROM_ARTICLE.includes(layer) || !helpArticle(HELP_ARTICLES, id)) return null;
  return (
    <View style={styles.block}>
      {layer === 'article' && hasSetupLines(message.body) ? (
        <SetupFix article={id} testID={`${testID}-fix`} />
      ) : null}
      <Button
        label={t('help.openArticle')}
        icon="externalLink"
        variant="ghost"
        size="sm"
        // Typed routes are made by the dev server; /help/[id] is there (app/(app)/help/[id].tsx).
        onPress={() => router.push(`/help/${encodeURIComponent(id)}` as Href)}
        testID={`${testID}-open`}
      />
      <RateHelp article={id} message={message.id} testID={`${testID}-rate`} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm, alignItems: 'flex-start' },
});
