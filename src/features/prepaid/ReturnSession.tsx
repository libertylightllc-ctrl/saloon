/**
 * A sale's line done with a package session or a membership visit (Release 3): how it was paid, "Returned" once given
 * back, and for the owner or a manager "Return Session" / "Return Visit" for one used by mistake (the owner, 17 Dec): with
 * a reason, logged; the session goes back on the package, stops counting as a service done, and its commission comes
 * off this month as a refund's does. Release 3.1: the return is a clear button under the line.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, StatusPill, Text, TextField, useToast } from '@/ui';

import { useReturnSession } from './balances';

interface UsedLine {
  id: string;
  kind: string;
  name_snapshot: string;
  returned_on: string | null;
}

export function SessionLine({
  line,
  branchId,
  onReturned,
}: {
  line: UsedLine;
  branchId: string;
  onReturned: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, role } = useWorkspace();
  const back = useReturnSession(business.id, branchId);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  if (line.kind !== 'package_use' && line.kind !== 'membership_use') return null;
  const pkg = line.kind === 'package_use';
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Text variant="small" color="textSecondary" style={styles.flex}>
          {pkg ? t('prepaid.packages.fromPackage') : t('prepaid.checkout.fromMembership')}
        </Text>
        {line.returned_on ? (
          <View testID="session-returned">
            <StatusPill tone="neutral" label={t('prepaid.common.returned')} />
          </View>
        ) : null}
      </View>
      {/* Release 3.1 (brief part E): a clear button of its own under the line, not a small link beside it. */}
      {!line.returned_on && can(role, 'manageBalances') ? (
        <View style={styles.action}>
          <Button
            label={pkg ? t('prepaid.packages.returnSession') : t('prepaid.memberships.returnVisit')}
            icon="rotate"
            size="md"
            variant="secondary"
            onPress={() => setOpen(true)}
            testID={`return-session-${line.name_snapshot}`}
          />
        </View>
      ) : null}
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={pkg ? t('prepaid.packages.returnSession') : t('prepaid.memberships.returnVisit')}
      >
        <View style={styles.form}>
          <Text variant="bodyStrong">
            {pkg ? t('prepaid.packages.returnConfirm') : t('prepaid.memberships.returnConfirm')}
          </Text>
          <Text variant="small" color="textSecondary">
            {pkg ? t('prepaid.packages.returnHint') : t('prepaid.memberships.returnHint')}
          </Text>
          <TextField
            label={t('sales.reason')}
            hint={t('prepaid.common.reasonHint')}
            value={reason}
            onChangeText={setReason}
            maxLength={200}
            testID="return-reason"
          />
          <FormError error={back.error} />
          <Button
            label={pkg ? t('prepaid.packages.returnSession') : t('prepaid.memberships.returnVisit')}
            variant="danger"
            disabled={reason.trim().length < 3}
            loading={back.isPending}
            onPress={() =>
              back.mutate(
                { sale_line_id: line.id, reason: reason.trim() },
                {
                  onSuccess: () => {
                    toast(t('compliance.saved'));
                    setOpen(false);
                    onReturned();
                  },
                },
              )
            }
            testID="return-confirm"
          />
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  action: { flexDirection: 'row' },
  flex: { flex: 1 },
  form: { gap: spacing.md },
});
