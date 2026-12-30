/** Sign in to the Console, and "Forgot Password". Neither opens the Console by itself: the authenticator app's code comes after. */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { sendResetCode, signInOwner } from '@/features/auth/api';
import { Button, FormError, Text, TextField } from '@/ui';

import { signInWithEmailCode } from './api';
import { ConsoleShell } from './ConsoleShell';

function Email({ value, onChange }: { value: string; onChange: (email: string) => void }) {
  const { t } = useTranslation();
  return (
    <TextField label={t('auth.fields.email')} value={value} onChangeText={onChange} autoCapitalize="none" keyboardType="email-address" autoComplete="email" testID="console-email" />
  );
}

export function SignInPage({ notice, onForgot }: { notice: string | null; onForgot: () => void }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const signIn = useMutation({ mutationFn: () => signInOwner(email, password) });
  const go = () => {
    if (email.trim() && password) signIn.mutate();
  };
  return (
    <ConsoleShell title={t('consoleLogin.signIn')} subtitle={t('consoleLogin.signInHint')} testID="console-sign-in">
      {notice && !signIn.error ? (
        <Text accessibilityRole="alert" testID="console-notice">
          {notice}
        </Text>
      ) : null}
      <Email value={email} onChange={setEmail} />
      <TextField
        label={t('auth.fields.password')}
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={go}
        secureTextEntry
        autoComplete="current-password"
        testID="console-password"
      />
      <FormError error={signIn.error} />
      <Button label={t('consoleLogin.signIn')} size="lg" disabled={!email.trim() || !password} loading={signIn.isPending} onPress={go} testID="console-sign-in-go" />
      <Button label={t('consoleLogin.forgot')} variant="ghost" onPress={onForgot} testID="console-forgot" />
    </ConsoleShell>
  );
}

export function ForgotPage({ onBack, onSignedIn }: { onBack: () => void; onSignedIn: () => void }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const send = useMutation({ mutationFn: () => sendResetCode(email) });
  const enter = useMutation({ mutationFn: () => signInWithEmailCode(email, code), onMutate: onSignedIn });
  return (
    <ConsoleShell title={t('auth.forgot.title')} subtitle={t('consoleLogin.forgotHint')} onBack={onBack} testID="console-forgot-page">
      <Email value={email} onChange={setEmail} />
      {send.isSuccess ? (
        <>
          <Text>{t('auth.forgot.enterCode', { email: email.trim() })}</Text>
          <TextField label={t('consoleLogin.emailCode')} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" testID="console-email-code" />
          <FormError error={enter.error} />
          <Button label={t('consoleLogin.next')} size="lg" disabled={!code.trim()} loading={enter.isPending} onPress={() => enter.mutate()} testID="console-email-code-go" />
        </>
      ) : (
        <>
          <FormError error={send.error} />
          <Button label={t('auth.forgot.send')} size="lg" disabled={!email.trim()} loading={send.isPending} onPress={() => send.mutate()} testID="console-email-code-send" />
        </>
      )}
    </ConsoleShell>
  );
}
