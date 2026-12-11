/**
 * Under the hero's buttons, three short promises with a check; under the hero, the strip of four equal facts (global
 * pricing brief of 12 Dec 2026, A4.3, A4.4, as scripts/site/sections-top.mjs). "7 languages" is a fixed label:
 * hovering it (web) or tapping it shows the list, and screen readers hear the list with the label.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { LANGUAGES } from '@/lib/i18n';
import { brandPalette as B, spacing } from '@/theme';
import { Icon, Text, type IconName } from '@/ui';

/** "No card needed" only where the page talks about paying (the website; the phone apps do not). */
export function HeroChecks({ card }: { card: boolean }) {
  const { t } = useTranslation();
  const keys = card ? (['card', 'setup', 'export'] as const) : (['setup', 'export'] as const);
  return (
    <View style={styles.checks} testID="landing-checks">
      {keys.map((k) => (
        <View key={k} style={styles.check}>
          <Icon name="check" size={14} color={B.teal} strokeWidth={2.6} />
          <Text variant="small" style={styles.tealLine}>
            {t(`auth.landing.checks.${k}`)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const FACTS: { key: 'booking' | 'languages' | 'devices' | 'private'; icon: IconName }[] = [
  { key: 'booking', icon: 'calendar' },
  { key: 'languages', icon: 'globe' },
  { key: 'devices', icon: 'smartphone' },
  { key: 'private', icon: 'shield' },
];

/** Four equal columns; two by two on a phone. */
export function HeroFacts({ compact }: { compact: boolean }) {
  const { t } = useTranslation();
  // Tapped open (stays until tapped again) or hovered with a mouse; hover alone must not undo a click.
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const open = pinned || hovered;
  const names = LANGUAGES.map((l) => l.nativeName).join(', ');
  return (
    <View style={[styles.facts, compact && styles.factsCompact]} testID="landing-facts">
      {FACTS.map((f) => {
        const label = (
          <>
            <Icon name={f.icon} size={20} color={B.teal} />
            <Text variant="bodyStrong" style={[styles.onNavy, styles.flex, f.key === 'languages' && styles.dotted]} testID={`landing-fact-${f.key}`}>
              {t(`auth.landing.facts.${f.key}`)}
            </Text>
          </>
        );
        return (
          <View key={f.key} style={[styles.fact, compact && styles.factCompact, f.key === 'languages' && open && styles.raised]}>
            {f.key === 'languages' ? (
              <Pressable
                style={styles.factRow}
                onPress={() => setPinned((p) => !p)}
                onHoverIn={() => setHovered(true)}
                onHoverOut={() => setHovered(false)}
                accessibilityRole="button"
                accessibilityLabel={`${t('auth.landing.facts.languages')}: ${names}`}
                accessibilityState={{ expanded: open }}
                testID="landing-languages"
              >
                {label}
              </Pressable>
            ) : (
              <View style={styles.factRow}>{label}</View>
            )}
            {f.key === 'languages' && open ? (
              <View style={styles.pop} testID="landing-languages-list" aria-hidden>
                {LANGUAGES.map((l) => (
                  <Text key={l.code} style={styles.popLine}>
                    {l.nativeName}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  checks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs },
  check: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tealLine: { color: B.tealSoft },
  facts: {
    flexDirection: 'row',
    width: '100%',
    gap: spacing.xl,
    marginTop: spacing['2xl'],
    paddingTop: spacing.xl,
    borderTopWidth: 1,
    borderTopColor: B.navyLine,
  },
  factsCompact: { flexWrap: 'wrap', rowGap: spacing.lg, columnGap: spacing.lg, marginTop: 0 },
  fact: { flex: 1, minWidth: 0 },
  // Two to a row on a phone: half the row less half the gap.
  factCompact: { flexBasis: '45%', flexGrow: 1 },
  raised: { zIndex: 10 },
  factRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flexShrink: 1 },
  onNavy: { color: B.onNavy },
  dotted: { textDecorationLine: 'underline', textDecorationStyle: 'dotted' },
  // Above the label: the hero clips what hangs below it.
  pop: {
    position: 'absolute',
    bottom: '100%',
    start: 0,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 14,
    backgroundColor: B.card,
    boxShadow: B.cardShadow,
  },
  popLine: { color: B.ink, lineHeight: 28 },
});
