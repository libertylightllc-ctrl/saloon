import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { useWorkspace } from '@/features/auth/session';
import { MemberBadge } from '@/features/customers/MemberBadge';
import { customerNo } from '@/features/customers/number';
import { useCustomerTag } from '@/features/customers/tags';
import { clockText } from '@/lib/clock';
import { lineHeightFor } from '@/lib/fonts';
import type { Language } from '@/lib/i18n';
import { radius, semantic, spacing, typeScale, useTheme, type Tone } from '@/theme';
import { Icon, STATUS_TONE, Text } from '@/ui';

import { linesUnderName, slotLabel, type CalItem } from './layout';

/** Stronger than a status mark in a list: a full colour behind dark words, and a thick edge. */
function useBlockColors(tone: Tone): { fill: string; edge: string } {
  const { colors } = useTheme();
  if (tone === 'primary') return { fill: colors.primary200, edge: colors.primary500 };
  if (tone === 'neutral') return { fill: colors.neutral.n40, edge: colors.neutral.n80 };
  return { fill: semantic[tone].border, edge: semantic[tone].main };
}

/**
 * One visit on the calendar, coloured by its status: the customer, the services and the time ("Busy" for someone
 * else's booking a stylist sees). On a computer a booked visit can be dragged to another time or person; a short
 * press is a tap.
 */
export function CalendarBlock({
  item,
  start,
  end,
  box,
  beside,
  draggable,
  onPress,
  onDrag,
  onDrop,
}: {
  item: CalItem;
  start: number;
  end: number;
  box: ViewStyle;
  /** Another visit at the same time stands next to it: half the width or less. */
  beside?: boolean;
  draggable: boolean;
  onPress: () => void;
  onDrag: (move: { dx: number; dy: number; x: number } | null) => void;
  onDrop: (move: { dx: number; dy: number }) => void;
}) {
  const { t, i18n } = useTranslation();
  const { branch } = useWorkspace();
  // The customer's number beside her name and her Member badge (Release 3.1, H 27 and 30).
  const tag = useCustomerTag(branch.id, item.busy ? null : item.customer_id);
  const ink = useTheme().colors.text;
  const colors = useBlockColors(
    item.busy ? 'neutral' : (STATUS_TONE[item.status as keyof typeof STATUS_TONE] ?? 'neutral'),
  );
  // A drag of a few pixels or more moves the booking; anything shorter is a tap that opens it.
  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(6)
    .onUpdate((e) => onDrag({ dx: e.translationX, dy: e.translationY, x: e.absoluteX }))
    .onEnd((e) => onDrop({ dx: e.translationX, dy: e.translationY }))
    .onFinalize(() => onDrag(null));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((_e, ok) => {
      if (ok) onPress();
    });

  const time = `${clockText(slotLabel(start))}–${clockText(slotLabel(end))}`;
  const name = item.busy ? t('queue.calendar.busy') : (item.customer_name ?? t('queue.guest'));
  const named = tag.number ? `${name} · ${customerNo(tag.number)}` : name;
  // "Bath" or "Groom": which part of a shared visit this block is.
  const part = item.part ? t(`pets.pair.${item.part}`) : null;
  // The name and the start always show, also in 15 minutes: there they share one line. The number and what does not fit are left
  // out, and "Bath" or "Groom" moves in front of the name.
  const high = (v: 'body' | 'small') => lineHeightFor(i18n.language as Language, typeScale[v].fontSize, typeScale[v].lineHeight);
  const fit = Math.min(2, linesUnderName(Number(box.height), high('body'), high('small')));
  const services = item.services.join(', ');
  const lines = fit < 2 ? '' : [part, services].filter(Boolean).join(' · ');
  const from = clockText(slotLabel(start));
  // Beside another visit there is little width: a long name takes a second line where the block is tall enough.
  const nameLines = beside && linesUnderName(Number(box.height) - high('body'), high('body'), high('small')) >= 2 ? 2 : 1;
  const title = part && fit < 2 ? `${part} · ${name}` : fit === 2 && !beside ? named : name;
  const spoken = item.home ? `${named}, ${t('homeVisits.badge')}, ${time}` : [named, part, time].filter(Boolean).join(', ');
  const body = (
    <View style={[styles.inner, { backgroundColor: colors.fill, borderColor: colors.edge }]}>
      <View style={[styles.bar, { backgroundColor: colors.edge }]} />
      <View style={[styles.text, fit === 0 && styles.oneLine]}>
        <View style={styles.nameRow}>
          <Text
            weight="bold"
            numberOfLines={nameLines}
            style={[styles.name, { color: ink }]}
          >
            {title}
          </Text>
          {fit === 0 ? (
            <Text variant="small" weight="semibold" tabular style={{ color: ink }}>
              {from}
            </Text>
          ) : null}
          {item.home ? <Icon name="home" size={14} color={ink} /> : null}
          {fit === 0 || beside ? null : <MemberBadge status={tag.member} compact />}
        </View>
        {lines ? (
          <Text variant="small" weight="medium" numberOfLines={1} style={{ color: ink }}>
            {lines}
          </Text>
        ) : null}
        {fit > 0 ? (
          <Text variant="small" weight="medium" numberOfLines={1} tabular style={{ color: ink }}>
            {fit === 1 && services ? `${from} · ${services}` : beside ? from : time}
          </Text>
        ) : null}
      </View>
    </View>
  );

  if (item.busy) {
    return (
      <View
        style={[styles.block, box]}
        accessibilityLabel={`${name}, ${time}`}
        testID={`cal-busy-${item.id}`}
      >
        {body}
      </View>
    );
  }
  if (draggable) {
    return (
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View
          style={[styles.block, box, Platform.OS === 'web' ? styles.grab : null]}
          accessibilityRole="button"
          accessibilityLabel={spoken}
          testID={`cal-block-${item.id}`}
        >
          {body}
        </View>
      </GestureDetector>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      style={[styles.block, box]}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      testID={`cal-block-${item.id}`}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { position: 'absolute', padding: 1 },
  inner: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: radius.sm,
    borderWidth: 1,
    overflow: 'hidden',
  },
  bar: { width: 5 },
  text: { flex: 1, paddingHorizontal: spacing.xs, paddingVertical: 2, gap: 0 },
  oneLine: { paddingVertical: 0, justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  name: { flexShrink: 1 },
  grab: { cursor: 'grab', userSelect: 'none' } as unknown as ViewStyle,
});
