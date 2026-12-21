/**
 * Help (Help A to Z, Part 2): every article, grouped, with a word search that needs no AI. Opened from the "?" on a
 * screen, it puts that screen's articles first; with a single one, it goes straight to it.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/features/auth/session';
import { spacing } from '@/theme';
import {
  Button,
  HeaderBand,
  type IconName,
  MenuGroup,
  MenuRow,
  Screen,
  SearchBar,
  Text,
} from '@/ui';

import { articlesForScreen, searchArticles } from './find';
import { HELP_GROUPS, type HelpArticle, type HelpGroup } from './model';
import { useHelpArticles, useHelpText } from './useHelp';

const GROUP_ICON: Record<HelpGroup, IconName> = {
  start: 'sparkles',
  staff: 'users',
  services: 'scissors',
  bookings: 'calendar',
  sales: 'receipt',
  customers: 'user',
  prepaid: 'creditCard',
  money: 'wallet',
  stock: 'package',
  pay: 'banknote',
  reports: 'chart',
  plan: 'circleHelp',
};

export function HelpScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { role } = useSession();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { text, word } = useHelpText();
  const articles = useHelpArticles();
  const [query, setQuery] = useState('');
  const here = useMemo(
    () => (from ? articlesForScreen(articles, from, role) : []),
    [articles, from, role],
  );
  const found = useMemo(
    () => searchArticles(articles, query, text, word),
    [articles, query, text, word],
  );
  const open = (a: HelpArticle) => router.push({ pathname: '/help/[id]', params: { id: a.id } });

  // One article for the screen: open it straight away (Back returns to the full list).
  const only = here.length === 1 ? here[0] : undefined;
  useEffect(() => {
    if (only) router.push({ pathname: '/help/[id]', params: { id: only.id } });
  }, [only, router]);

  const rows = (list: readonly HelpArticle[], prefix: string) =>
    list.map((a, i) => (
      <MenuRow
        key={a.id}
        icon={GROUP_ICON[a.group]}
        label={text(a).title}
        index={i}
        last={i === list.length - 1}
        onPress={() => open(a)}
        testID={`${prefix}-${a.id}`}
      />
    ));

  return (
    <Screen header={<HeaderBand title={t('help.title')} onBack />}>
      <View style={styles.body}>
        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder={t('help.search')}
          testID="help-search"
        />
        {query.trim() ? (
          found.length ? (
            <MenuGroup>{rows(found.slice(0, 12), 'help-found')}</MenuGroup>
          ) : (
            <View style={styles.body}>
              <Text color="textSecondary" testID="help-no-match">
                {t('help.noMatch')}
              </Text>
              <Button
                label={t('help.askTeam')}
                icon="messageCircle"
                variant="secondary"
                onPress={() => router.push('/support')}
              />
            </View>
          )
        ) : (
          <>
            {here.length > 1 ? (
              <MenuGroup title={t('help.forThisScreen')}>{rows(here, 'help-here')}</MenuGroup>
            ) : null}
            {HELP_GROUPS.map((g) => {
              const list = articles.filter(
                (a) => a.group === g && (!role || a.roles.includes(role)),
              );
              return list.length ? (
                <MenuGroup key={g} title={t(`help.groups.${g}`)}>
                  {rows(list, 'help-article')}
                </MenuGroup>
              ) : null;
            })}
            <Button
              label={t('help.askTeam')}
              icon="messageCircle"
              variant="secondary"
              onPress={() => router.push('/support')}
              testID="help-ask-team"
            />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
});
