/**
 * One help article (Help A to Z, Part 2): the short answer, who can do it ("ask your owner" when the reader's login
 * can't), numbered steps with the app's own words in bold, Take Me There, "Why can't I…?", related articles, and the
 * team for anything still unanswered.
 */
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/features/auth/session';
import { spacing, useTheme } from '@/theme';
import { Button, Card, EmptyState, HeaderBand, MenuGroup, MenuRow, Screen, Text } from '@/ui';

import { helpArticle } from './articles';
import { stepParts } from './model';
import { useHelpArticles, useHelpText } from './useHelp';

function Words({
  text,
  word,
  testID,
  ltr,
  muted,
}: {
  text: string;
  word: (k: string) => string;
  testID?: string;
  ltr?: boolean;
  muted?: boolean;
}) {
  const color = muted ? 'textSecondary' : undefined;
  return (
    <Text testID={testID} color={color} style={ltr ? styles.ltr : undefined}>
      {stepParts(text, word).map((p, i) =>
        p.word ? (
          <Text key={i} weight="semibold" color={color}>
            {p.text}
          </Text>
        ) : (
          p.text
        ),
      )}
    </Text>
  );
}

export function HelpArticleScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { role } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { text, word, ltr: isLtr } = useHelpText();
  const articles = useHelpArticles();
  const article = helpArticle(articles, id ?? '');

  if (!article) {
    return (
      <Screen header={<HeaderBand title={t('help.title')} onBack />}>
        <EmptyState
          illustration="no-results"
          message={t('help.noMatch')}
          actionLabel={t('help.askTeam')}
          onAction={() => router.push('/support')}
        />
      </Screen>
    );
  }
  const body = text(article);
  const ltr = isLtr(article);
  const who = article.roles.map((r) => t(`roles.${r}`)).join(', ');
  const mine = !role || article.roles.includes(role);
  return (
    <Screen header={<HeaderBand title={body.title} onBack />}>
      <View style={styles.body} testID={`help-${article.id}`}>
        <Words text={body.short} word={word} ltr={ltr} testID="help-short" />
        <Text variant="small" color={mine ? 'textSecondary' : 'primaryText'} testID="help-who">
          {mine ? t('help.whoCan', { roles: who }) : t('help.notYou', { roles: who })}
        </Text>

        <Card>
          <View style={styles.steps}>
            {body.steps.map((s, i) => (
              <View key={i} style={styles.step}>
                <View style={[styles.num, { backgroundColor: theme.colors.primary50 }]}>
                  <Text variant="small" weight="bold" color="primaryText" tabular>
                    {String(i + 1)}
                  </Text>
                </View>
                <View style={styles.flex}>
                  <Words text={s} word={word} ltr={ltr} testID={`help-step-${i + 1}`} />
                </View>
              </View>
            ))}
          </View>
        </Card>

        {article.route && mine ? (
          <Button
            label={t('help.takeMeThere')}
            icon="externalLink"
            onPress={() => router.push(article.route as Href)}
            testID="help-take-me-there"
          />
        ) : null}

        {body.problems?.length ? (
          <View style={styles.block}>
            <Text variant="h4" weight="semibold">
              {t('help.problems')}
            </Text>
            {body.problems.map((p, i) => (
              <View key={i} style={styles.problem}>
                <Words text={p.q} word={word} ltr={ltr} />
                <Words text={p.a} word={word} ltr={ltr} muted />
              </View>
            ))}
          </View>
        ) : null}

        {article.related?.length ? (
          <MenuGroup title={t('help.related')}>
            {article.related.map((r, i, all) => {
              const a = helpArticle(articles, r);
              return a ? (
                <MenuRow
                  key={r}
                  icon="circleHelp"
                  label={text(a).title}
                  index={i}
                  last={i === all.length - 1}
                  onPress={() => router.push({ pathname: '/help/[id]', params: { id: r } })}
                  testID={`help-related-${r}`}
                />
              ) : null;
            })}
          </MenuGroup>
        ) : null}

        <Button
          label={t('help.askTeam')}
          icon="messageCircle"
          variant="secondary"
          onPress={() => router.push('/support')}
          testID="help-ask-team"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  block: { gap: spacing.md },
  steps: { gap: spacing.md },
  step: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  problem: { gap: spacing.xs },
  ltr: { writingDirection: 'ltr', textAlign: 'left' },
});
