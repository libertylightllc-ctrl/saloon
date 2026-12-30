/** "Your Console Login": password, authenticator app and backup codes. Each change asks for the app's code again. */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, FormError, MenuGroup, MenuRow, TextField, useToast } from '@/ui';

import { allowNewApp, changePassword } from './api';
import { CodeField } from './CodeField';
import { ConsoleShell } from './ConsoleShell';

export type LoginPage = 'menu' | 'password' | 'app' | 'codes';

export function YourLoginMenu({
  email,
  codesLeft,
  onOpen,
  onBack,
  onSignOut,
}: {
  email: string;
  codesLeft: number;
  onOpen: (page: LoginPage) => void;
  onBack: () => void;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ConsoleShell title={t('consoleLogin.yours')} subtitle={email} onBack={onBack} testID="console-login-menu">
      <MenuGroup>
        <MenuRow icon="lock" label={t('consoleLogin.password')} onPress={() => onOpen('password')} testID="console-menu-password" />
        <MenuRow icon="smartphone" label={t('consoleLogin.changeApp')} onPress={() => onOpen('app')} testID="console-menu-app" />
        <MenuRow icon="keyRound" label={t('consoleLogin.newCodes')} value={t('consoleLogin.codesLeft', { n: codesLeft })} onPress={() => onOpen('codes')} testID="console-menu-codes" />
      </MenuGroup>
      <Button label={t('consoleLogin.signOut')} variant="outline" icon="logOut" onPress={onSignOut} testID="console-sign-out" />
    </ConsoleShell>
  );
}

export function PasswordPage({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const change = useMutation({
    mutationFn: () => changePassword(password, code),
    onSuccess: () => {
      toast(t('consoleLogin.passwordDone'));
      onDone();
    },
    onError: () => setCode(''),
  });
  return (
    <ConsoleShell title={t('consoleLogin.password')} subtitle={t('consoleLogin.passwordHint')} onBack={onBack} testID="console-password-page">
      <TextField
        label={t('consoleLogin.passwordNew')}
        hint={t('consoleLogin.passwordRule')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        testID="console-new-password"
      />
      <CodeField value={code} onChange={setCode} />
      <FormError error={change.error} />
      <Button label={t('consoleLogin.password')} size="lg" disabled={password.length < 10 || code.length !== 6} loading={change.isPending} onPress={() => change.mutate()} testID="console-password-save" />
    </ConsoleShell>
  );
}

/** Before a new app is connected: the code of the one in use. */
export function AllowAppPage({ onBack, onAllowed }: { onBack: () => void; onAllowed: () => void }) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const allow = useMutation({ mutationFn: () => allowNewApp(code), onSuccess: onAllowed, onError: () => setCode('') });
  return (
    <ConsoleShell title={t('consoleLogin.changeApp')} subtitle={t('consoleLogin.changeAppHint')} onBack={onBack} testID="console-allow-page">
      <CodeField value={code} onChange={setCode} />
      <FormError error={allow.error} />
      <Button label={t('consoleLogin.next')} size="lg" disabled={code.length !== 6} loading={allow.isPending} onPress={() => allow.mutate()} testID="console-allow-go" />
    </ConsoleShell>
  );
}
