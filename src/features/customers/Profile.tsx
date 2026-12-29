import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { showPhone } from '@/lib/phone';
import { spacing } from '@/theme';
import { Avatar, Text } from '@/ui';

import { MemberBadge } from './MemberBadge';
import type { MemberStatus } from './memberTone';
import { customerNo } from './number';

/** The customer's circle, name, Member badge, number (C-0042) and phone (when shown), first on their page (H 27, 30). */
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
  const { business } = useWorkspace();
  return (
    <View style={styles.profile}>
      <Avatar name={name} size={60} />
      <View style={styles.words}>
        <View style={styles.row}>
          <Text variant="h3" style={styles.shrink}>
            {name}
          </Text>
          {member ? <MemberBadge status={member} /> : null}
        </View>
        <View style={styles.row}>
          {number ? (
            <Text variant="small" color="textSecondary" tabular testID="customer-number">
              {customerNo(number)}
            </Text>
          ) : null}
          {phone ? (
            <Text variant="small" color="textSecondary" tabular>
              {showPhone(phone, business.country_code)}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  words: { flex: 1, minWidth: 0, gap: 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.md, rowGap: 2 },
  shrink: { flexShrink: 1 },
});
