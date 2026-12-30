/**
 * Everything at the Console's own address goes through here. It opens only for a Console login: password, then the code of the
 * authenticator app. A salon login is signed out again and told where salons sign in. The database holds the same line by itself:
 * without the code no Console function answers, whatever this page shows.
 */
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Splash } from '@/features/auth/Gate';
import { useSession } from '@/features/auth/session';
import { onConsoleAddress } from '@/lib/consoleHost';
import { BrandLook } from '@/theme';
import { Button, FormError, useToast } from '@/ui';

import { leave, readDoor } from './api';
import { BackupCodesPage } from './BackupCodesPage';
import { BackupCodePage, CodePage } from './CodePages';
import { ConnectPage } from './ConnectPage';
import { ConsoleShell } from './ConsoleShell';
import { ForgotPage, SignInPage } from './SignInPages';
import { YourLoginContext } from './YourLoginContext';
import { AllowAppPage, PasswordPage, YourLoginMenu, type LoginPage } from './YourLoginPages';

const CHECK_EVERY = 10 * 60_000;

type Refusal = 'notHere' | 'ended';

export function ConsoleDoor({ children }: { children: ReactNode }) {
  if (!onConsoleAddress) return <>{children}</>;
  return (
    <BrandLook>
      <Door>{children}</Door>
    </BrandLook>
  );
}

function Door({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { session, status, notice, signOut } = useSession();
  const [why, setWhy] = useState<Refusal | null>(null);
  const [forgot, setForgot] = useState(false);
  const [newPassword, setNewPassword] = useState(false);
  const user = session?.user.id ?? null;

  if (!session || !user) {
    if (status === 'loading') return <Splash />;
    if (forgot) {
      return (
        <ForgotPage
          onBack={() => setForgot(false)}
          onSignedIn={() => {
            setWhy(null);
            setNewPassword(true);
          }}
        />
      );
    }
    const words = why ? t(`consoleLogin.${why}`) : notice ? t(`errors.${notice}`) : null;
    return <SignInPage notice={words} onForgot={() => setForgot(true)} />;
  }
  const reset = () => {
    setForgot(false);
    setNewPassword(false);
  };
  return (
    // A new person starts from the beginning.
    <Inside
      key={user}
      user={user}
      token={session.access_token}
      email={session.user.email ?? ''}
      newPassword={newPassword}
      onPasswordDone={reset}
      onRefused={(reason) => {
        setWhy(reason);
        reset();
      }}
      onSignOut={() => {
        setWhy(null);
        reset();
        void signOut();
      }}
    >
      {children}
    </Inside>
  );
}

function Inside({
  user,
  token,
  email,
  newPassword,
  onPasswordDone,
  onRefused,
  onSignOut,
  children,
}: {
  user: string;
  token: string;
  email: string;
  newPassword: boolean;
  onPasswordDone: () => void;
  onRefused: (why: Refusal) => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const client = useQueryClient();
  const [lost, setLost] = useState(false);
  const [page, setPage] = useState<LoginPage | null>(null);
  const [allowed, setAllowed] = useState(false);
  const door = useQuery({
    queryKey: ['console-door', user, token],
    queryFn: async () => {
      const now = await readDoor();
      const refused: Refusal | null = !now.console || now.salon ? 'notHere' : now.ended ? 'ended' : null;
      if (refused) {
        onRefused(refused);
        await leave();
      }
      return { ...now, user, refused };
    },
    // A new token of the same person is no reason to show an empty page.
    placeholderData: keepPreviousData,
    refetchInterval: CHECK_EVERY,
    refetchOnWindowFocus: 'always',
    staleTime: 0,
  });
  const again = () => void client.invalidateQueries({ queryKey: ['console-door'] });
  // Never what the page knew of the person before.
  const d = door.data?.user === user ? door.data : undefined;

  if (door.error && !d) {
    return (
      <ConsoleShell title={t('consoleLogin.name')} testID="console-door-error">
        <FormError error={door.error} />
        <Button label={t('common.retry')} onPress={again} />
      </ConsoleShell>
    );
  }
  if (!d || d.refused) return <Splash />;

  if (d.must && !(d.coded && d.factor)) {
    if (d.factor && !lost) return <CodePage onLost={() => setLost(true)} onSignOut={onSignOut} />;
    if (!d.factor && d.mayConnect) return <ConnectPage onDone={again} onSignOut={onSignOut} />;
    return (
      <BackupCodePage
        onBack={d.factor ? () => setLost(false) : onSignOut}
        onUsed={() => {
          setLost(false);
          again();
        }}
      />
    );
  }
  const close = () => {
    setPage(null);
    setAllowed(false);
    again();
  };
  const first = d.must && d.codesLeft === 0;
  if (first || page === 'codes') {
    // Kept open once the codes are on the page, although the database then says there are ten.
    return <BackupCodesPage first={first} onMade={() => setPage('codes')} onDone={close} onBack={first ? undefined : () => setPage('menu')} />;
  }
  if (newPassword || page === 'password') {
    const done = () => {
      onPasswordDone();
      close();
    };
    return <PasswordPage onBack={done} onDone={done} />;
  }
  if (page === 'app') {
    if (!allowed) return <AllowAppPage onBack={() => setPage('menu')} onAllowed={() => setAllowed(true)} />;
    return (
      <ConnectPage
        onBack={close}
        onDone={() => {
          toast(t('consoleLogin.changeAppDone'));
          close();
        }}
      />
    );
  }
  if (page === 'menu') {
    return <YourLoginMenu email={email} codesLeft={d.codesLeft} onOpen={setPage} onBack={close} onSignOut={onSignOut} />;
  }
  return <YourLoginContext.Provider value={() => setPage('menu')}>{children}</YourLoginContext.Provider>;
}
