/** The second step: the code of the authenticator app, or a backup code when the phone is lost. */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, FormError, TextField } from '@/ui';

import { spendBackupCode, typeCode } from './api';
import { CodeField } from './CodeField';
import { ConsoleShell } from './ConsoleShell';

export function CodePage({ onLost, onSignOut }: { onLost: () => void; onSignOut: () => void }) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const check = useMutation({ mutationFn: () => typeCode(code), onError: () => setCode('') });
  const go = () => {
    if (code.length === 6) check.mutate();
  };
  return (
    <ConsoleShell title={t('consoleLogin.codeTitle')} subtitle={t('consoleLogin.codeSubtitle')} testID="console-code-page">
      <CodeField value={code} onChange={setCode} onDone={go} autoFocus />
      <FormError error={check.error} />
      <Button label={t('consoleLogin.next')} size="lg" disabled={code.length !== 6} loading={check.isPending} onPress={go} testID="console-code-go" />
      <Button label={t('consoleLogin.lost')} variant="ghost" onPress={onLost} testID="console-lost" />
      <Button label={t('consoleLogin.signOut')} variant="ghost" onPress={onSignOut} testID="console-code-sign-out" />
    </ConsoleShell>
  );
}

export function BackupCodePage({ onBack, onUsed }: { onBack: () => void; onUsed: () => void }) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const spend = useMutation({ mutationFn: () => spendBackupCode(code), onSuccess: onUsed });
  return (
    <ConsoleShell title={t('consoleLogin.backupTitle')} subtitle={t('consoleLogin.backupSubtitle')} onBack={onBack} testID="console-backup-page">
      <TextField
        label={t('consoleLogin.backupLabel')}
        hint={t('consoleLogin.backupHint')}
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        testID="console-backup-code"
      />
      <FormError error={spend.error} />
      <Button label={t('consoleLogin.backupUse')} size="lg" disabled={code.trim().length < 10} loading={spend.isPending} onPress={() => spend.mutate()} testID="console-backup-go" />
    </ConsoleShell>
  );
}
