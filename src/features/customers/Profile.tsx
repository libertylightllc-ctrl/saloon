import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Avatar, Text, useOnBand } from '@/ui';

import { MemberBadge } from './MemberBadge';
import type { MemberStatus } from './memberTone';
import { customerNo } from './number';

/** The customer's avatar, name, number (C-0042), phone (when shown) and Member badge in the header band (H 27, 30). */
export function Profile({
  name,
  phone,
  number,
  member,
}: {
  name: string;
  phone: string | null;
  number?: number | null;
  member?: MemberStatus | null;
}) {
  const onBand = useOnBand();
  return (
    <View style={styles.profile}>
      <Avatar name={name} size={72} ring={onBand} />
      <Text variant="h3" align="center" color={onBand ? 'onHeader' : 'text'}>
        {name}
      </Text>
      {number ? (
        <Text
          variant="small"
          weight="semibold"
          align="center"
          color={onBand ? 'onHeader' : 'text'}
          tabular
          testID="customer-number"
        >
          {customerNo(number)}
        </Text>
      ) : null}
      {phone ? (
        <Text
          variant="small"
          align="center"
          color={onBand ? 'onHeaderMuted' : 'textOnTint'}
          tabular
        >
          {phone}
        </Text>
      ) : null}
      {member ? (
        <View style={styles.badge}>
          <MemberBadge status={member} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { alignItems: 'center', gap: spacing.xs },
  badge: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'center' },
});
