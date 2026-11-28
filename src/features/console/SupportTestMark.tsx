import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSupportSetTest, type AdminSupportThread } from '@/features/support/adminApi';
import { spacing } from '@/theme';
import { Button, FormError, Text, TextField, useToast } from '@/ui';

/**
 * Mark as test (pending work of 28 Nov, 1.4): a test conversation is left out of the waiting count, the alerts, the
 * first reply time and the satisfaction score, and stays listed, marked Test. Marking and unmarking need a reason and
 * are written to Changes. A test salon's conversations are always tests, so there is nothing to mark there.
 */
export function SupportTestMark({ thread, threadId }: { thread: AdminSupportThread; threadId: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const setTest = useSupportSetTest();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  if (thread.test_salon) {
    return (
      <Text variant="small" color="textSecondary" testID="console-support-test-salon">
        {t('console.support.test.fromTestSalon')}
      </Text>
    );
  }
  const next = !thread.test;
  return (
    <View style={styles.box}>
      <Text variant="small" color="textSecondary">
        {thread.test
          ? [t('console.support.test.marked'), thread.test_note].filter(Boolean).join(' · ')
          : t('console.support.test.hint')}
      </Text>
      {asking ? (
        <View style={styles.box}>
          <TextField
            label={t('console.support.reason')}
            value={reason}
            onChangeText={setReason}
            maxLength={200}
            testID="console-support-test-reason"
          />
          <View style={styles.row}>
            <Button
              label={t(next ? 'console.support.test.mark' : 'console.support.test.unmark')}
              size="sm"
              disabled={reason.trim().length < 3}
              loading={setTest.isPending}
              onPress={() =>
                setTest.mutate(
                  { thread: threadId, test: next, reason },
                  {
                    onSuccess: () => {
                      toast(t(next ? 'console.support.test.markedToast' : 'console.support.test.unmarkedToast'));
                      setAsking(false);
                      setReason('');
                    },
                  },
                )
              }
              testID="console-support-test-confirm"
            />
            <Button label={t('common.cancel')} variant="ghost" size="sm" onPress={() => setAsking(false)} />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <Button
            label={t(next ? 'console.support.test.mark' : 'console.support.test.unmark')}
            variant="ghost"
            size="sm"
            onPress={() => setAsking(true)}
            testID="console-support-test"
          />
        </View>
      )}
      <FormError error={setTest.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
