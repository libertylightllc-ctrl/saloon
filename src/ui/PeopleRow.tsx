/** "With whom?": a circle for each person, Anyone first (redesign, step 4). On a phone the row slides; elsewhere it wraps. */
import { Pressable, StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { Avatar } from './Avatar';
import { chosenProps } from './chosen';
import { ScrollRow } from './ScrollRow';
import { Text } from './Text';

export interface Person {
  id: string;
  name: string;
  testID?: string;
}

export function PeopleRow({
  people,
  anyone,
  anyoneTestID,
  value,
  onChange,
}: {
  people: readonly Person[];
  /** "Any Barber". */
  anyone: string;
  anyoneTestID?: string;
  /** Null: anyone. */
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const { colors } = useTheme();
  const all: { id: string | null; name: string; testID?: string }[] = [{ id: null, name: anyone, testID: anyoneTestID }, ...people];
  return (
    <ScrollRow wraps contentContainerStyle={styles.row} chosen={all.findIndex((p) => p.id === value)}>
      {all.map((p) => {
        const on = p.id === value;
        return (
          <Pressable
            key={p.id ?? '*'}
            onPress={() => onChange(p.id)}
            accessibilityRole="button"
            accessibilityLabel={p.name}
            {...chosenProps(on)}
            testID={p.testID}
            style={({ pressed }) => [styles.person, pressed && styles.pressed]}
          >
            <View style={[styles.ring, { borderColor: on ? colors.primaryAction : 'transparent' }]}>
              <Avatar name={p.name} letters={p.id === null ? '★' : undefined} size={52} />
            </View>
            <Text variant="small" weight={on ? 'bold' : 'medium'} align="center" color={on ? 'primaryText' : 'text'} numberOfLines={2}>
              {p.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollRow>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm, paddingVertical: 2 },
  person: { width: 84, alignItems: 'center', gap: spacing.xs },
  ring: { borderWidth: 3, borderRadius: 32, padding: 2 },
  pressed: { opacity: 0.8 },
});
