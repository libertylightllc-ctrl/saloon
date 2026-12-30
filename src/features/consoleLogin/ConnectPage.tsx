/** Connects an authenticator app: scan the picture (or type the key on the same phone), then the app's first code. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { QrImage } from '@/features/card/QrImage';
import { spacing } from '@/theme';
import { Button, FormError, QueryState, Text } from '@/ui';

import { connectApp, startApp } from './api';
import { CodeField } from './CodeField';
import { ConsoleShell } from './ConsoleShell';
import { CopyButton } from './CopyButton';

/** "ABCD EFGH …": easier to type on a phone. */
const inFours = (secret: string) => secret.replace(/(.{4})(?=.)/g, '$1 ');

export function ConnectPage({ onDone, onBack, onSignOut }: { onDone: () => void; onBack?: () => void; onSignOut?: () => void }) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  // Asked for once: every ask makes another key.
  const app = useQuery({ queryKey: ['console-new-app'], queryFn: startApp, staleTime: Infinity, gcTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const connect = useMutation({ mutationFn: () => connectApp(app.data!.id, code), onSuccess: onDone, onError: () => setCode('') });
  const go = () => {
    if (app.data && code.length === 6) connect.mutate();
  };
  return (
    <ConsoleShell title={t('consoleLogin.connectTitle')} subtitle={t('consoleLogin.connectSubtitle')} onBack={onBack} testID="console-connect-page">
      <QueryState query={app}>
        {({ uri, secret }) => (
          <>
            <Text>{t('consoleLogin.connectScan')}</Text>
            <View style={styles.qr}>
              <QrImage text={uri} size={208} testID="console-qr" />
            </View>
            <Text>{t('consoleLogin.connectSamePhone')}</Text>
            <Text variant="bodyStrong" selectable testID="console-secret">
              {inFours(secret)}
            </Text>
            <View style={styles.row}>
              <CopyButton text={secret} label={t('consoleLogin.copyKey')} testID="console-copy-key" />
              <Button label={t('consoleLogin.openApp')} size="sm" variant="outline" icon="smartphone" onPress={() => void Linking.openURL(uri)} testID="console-open-app" />
            </View>
            <CodeField value={code} onChange={setCode} onDone={go} />
            <FormError error={connect.error} />
            <Button label={t('consoleLogin.connect')} size="lg" disabled={code.length !== 6} loading={connect.isPending} onPress={go} testID="console-connect-go" />
          </>
        )}
      </QueryState>
      {onSignOut ? <Button label={t('consoleLogin.signOut')} variant="ghost" onPress={onSignOut} testID="console-connect-sign-out" /> : null}
    </ConsoleShell>
  );
}

const styles = StyleSheet.create({
  qr: { alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
