/** The frame of the Console's own pages: Saloqo's navy with a white card, and the word Console beside the logo. */
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NavyBackdrop } from '@/features/landing/parts';
import { LanguageButton } from '@/features/settings/LanguageSheet';
import { useHideBootShell } from '@/lib/bootShell';
import { usePageMeta } from '@/lib/pageMeta';
import { brandPalette as B, spacing } from '@/theme';
import { BackButton, BrandLogo, OnBandContext, Text } from '@/ui';

export function ConsoleShell({
  title,
  subtitle,
  onBack,
  testID,
  children,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  testID: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  useHideBootShell();
  usePageMeta(`${title} – ${t('consoleLogin.name')}`, null, { noindex: true });
  return (
    <View style={styles.root} testID={testID}>
      <StatusBar style="light" />
      <NavyBackdrop glowAt={['50%', '20%']} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.grow, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing['2xl'] }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.column}>
            <View style={styles.top}>
              {onBack ? (
                <OnBandContext.Provider value>
                  <BackButton onPress={onBack} />
                </OnBandContext.Provider>
              ) : null}
              <View style={styles.lockup}>
                <BrandLogo height={32} />
                <View style={styles.tag}>
                  <Text variant="bodyStrong" style={styles.tagText}>
                    {t('consoleLogin.tag')}
                  </Text>
                </View>
              </View>
              <LanguageButton onBand />
            </View>
            <View style={styles.card}>
              <View style={styles.head}>
                <Text variant="h2" style={styles.ink} accessibilityRole="header">
                  {title}
                </Text>
                {subtitle ? <Text style={styles.inkMuted}>{subtitle}</Text> : null}
              </View>
              {children}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: B.navy },
  flex: { flex: 1 },
  grow: { flexGrow: 1, alignItems: 'center', paddingHorizontal: spacing.lg },
  column: { width: '100%', maxWidth: 480, gap: spacing['2xl'] },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  lockup: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  tag: { borderRadius: 8, backgroundColor: B.teal, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  tagText: { color: B.navy },
  card: { padding: spacing['2xl'], gap: spacing.xl, borderRadius: 24, backgroundColor: B.card, boxShadow: B.cardShadow },
  head: { gap: spacing.xs },
  ink: { color: B.ink },
  inkMuted: { color: B.inkMuted },
});
