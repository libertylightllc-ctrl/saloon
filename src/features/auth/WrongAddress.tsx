/**
 * "Wrong Address?" (owner, 29 Dec 2026): an owner who mistyped the email at sign-up never gets the link, and Profile cannot help,
 * because the old address must confirm a change too. Only for an address that was never confirmed, and with the password (the
 * correct-email function checks both). The new address still has to be confirmed with the link that goes there.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Button, FormError, Text, TextField } from '@/ui';

import { correctEmail } from './api';
import { EmailQuestion } from './EmailQuestion';
import { meantEmail } from './emailTypo';

const LOOKS_RIGHT = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function WrongAddress({ email }: { email: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState('');
  const [password, setPassword] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: (to: string) => correctEmail(to, password),
    onSuccess: () => {
      setOpen(false);
      setNext('');
      setPassword('');
      void client.invalidateQueries({ queryKey: ['email-confirmed'] });
    },
  });
  const typed = next.trim().toLowerCase();
  const meant = asked !== null && asked === typed ? meantEmail(typed) : null;
  const send = () => {
    if (asked !== typed && meantEmail(typed)) return setAsked(typed);
    change.mutate(typed);
  };
  if (!open) {
    return (
      <View style={styles.link}>
        {change.isSuccess ? (
          <Text variant="small" testID="wrong-address-done">
            {t('auth.confirmEmail.wrongDone', { email })}
          </Text>
        ) : null}
        <Button label={t('auth.confirmEmail.wrong')} size="sm" variant="ghost" onPress={() => setOpen(true)} testID="wrong-address" />
      </View>
    );
  }
  return (
    <View style={styles.form} testID="wrong-address-form">
      <Text variant="small" color="textSecondary">
        {t('auth.confirmEmail.wrongHint')}
      </Text>
      <TextField label={t('profile.newEmail')} value={next} onChangeText={setNext} autoCapitalize="none" keyboardType="email-address" autoComplete="email" testID="wrong-address-email" />
      <TextField label={t('profile.currentPassword')} value={password} onChangeText={setPassword} secureTextEntry testID="wrong-address-password" />
      <FormError error={change.error} testID="wrong-address-error" />
      {meant ? (
        <EmailQuestion
          meant={meant}
          onYes={() => {
            setNext(meant);
            change.mutate(meant);
          }}
          onNo={() => change.mutate(typed)}
        />
      ) : null}
      <View style={styles.row}>
        <Button
          label={t('auth.confirmEmail.wrongSend')}
          size="sm"
          disabled={!LOOKS_RIGHT.test(typed) || typed === email || password.length === 0}
          loading={change.isPending}
          onPress={send}
          testID="wrong-address-send"
        />
        <Button label={t('common.cancel')} size="sm" variant="ghost" onPress={() => setOpen(false)} testID="wrong-address-cancel" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md, marginTop: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  link: { alignItems: 'flex-start', gap: spacing.xs },
});
