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
import { radius, spacing, typeScale } from '@/theme';
import { Icon, STATUS_TONE, Text, useToneColors } from '@/ui';

import { linesUnderName, slotLabel, type CalItem } from './layout';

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
  draggable,
  onPress,
  onDrag,
  onDrop,
}: {
  item: CalItem;
  start: number;
  end: number;
  box: ViewStyle;
  draggable: boolean;
  onPress: () => void;
  onDrag: (move: { dx: number; dy: number } | null) => void;
  onDrop: (move: { dx: number; dy: number }) => void;
}) {
  const { t, i18n } = useTranslation();
  const { branch } = useWorkspace();
  // The customer's number beside her name and her Member badge (Release 3.1, H 27 and 30).
  const tag = useCustomerTag(branch.id, item.busy ? null : item.customer_id);
  const colors = useToneColors(
    item.busy ? 'neutral' : (STATUS_TONE[item.status as keyof typeof STATUS_TONE] ?? 'neutral'),
  );
  // A drag of a few pixels or more moves the booking; anything shorter is a tap that opens it.
  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(6)
    .onUpdate((e) => onDrag({ dx: e.translationX, dy: e.translationY }))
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
  // A part of a visit is often short: what does not fit is left out, and "Bath" or "Groom" moves in front of the name.
  const high = (v: 'small' | 'micro') => lineHeightFor(i18n.language as Language, typeScale[v].fontSize, typeScale[v].lineHeight);
  const fit = item.visit ? linesUnderName(Number(box.height), high('small'), high('micro')) : 2;
  const lines = fit < 2 ? '' : [part, item.services.join(', ')].filter(Boolean).join(' · ');
  const spoken = item.home ? `${named}, ${t('homeVisits.badge')}, ${time}` : [named, part, time].filter(Boolean).join(', ');
  const body = (
    <View style={[styles.inner, { backgroundColor: colors.fill, borderColor: colors.border }]}>
      <View style={[styles.bar, { backgroundColor: colors.ink }]} />
      <View style={styles.text}>
        <View style={styles.nameRow}>
          <Text
            variant="small"
            weight="semibold"
            numberOfLines={1}
            style={[styles.name, { color: colors.ink }]}
          >
            {part && fit < 2 ? `${part} · ${named}` : named}
          </Text>
          {item.home ? <Icon name="home" size={12} color={colors.ink} /> : null}
          <MemberBadge status={tag.member} compact />
        </View>
        {lines ? (
          <Text variant="micro" numberOfLines={1} style={{ color: colors.ink }}>
            {lines}
          </Text>
        ) : null}
        {fit > 0 ? (
          <Text variant="micro" numberOfLines={item.visit ? 1 : 2} tabular style={{ color: colors.ink }}>
            {time}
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
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  bar: { width: 3 },
  text: { flex: 1, paddingHorizontal: spacing.xs, paddingVertical: 2, gap: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  name: { flexShrink: 1 },
  grab: { cursor: 'grab', userSelect: 'none' } as unknown as ViewStyle,
});
