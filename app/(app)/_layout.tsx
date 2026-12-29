import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Gate } from '@/features/auth/Gate';
import { useKeepRemembered } from '@/features/auth/useKeepRemembered';
import { useWorkspace } from '@/features/auth/session';
import { useLiveSync } from '@/features/live/useLiveSync';
import { SideNav, useNavRoots } from '@/features/nav/SideNav';
import { HelpButton, HowItWorks } from '@/features/help/HelpButton';
import { EmptyHelpContext, HeaderHelpContext, NavRootsContext } from '@/ui';
import { useBranchDays } from '@/features/hours/useBranchDays';
import { usePush } from '@/features/notifications/usePush';

/** The "?" every signed-in screen's header shows (Help A to Z). */
const HELP = <HelpButton />;
const EMPTY_HELP = <HowItWorks />;

function LiveStack() {
  const { business, branch, member, role } = useWorkspace();
  useLiveSync(business.id, branch.id, member.id, role === 'owner' || role === 'accountant');
  useBranchDays(branch.id);
  usePush(business.id);
  useKeepRemembered();
  const roots = useNavRoots();
  // Tablets and computers: the side navigation stays put while pages change beside it (phones: the tab bar).
  return (
    <NavRootsContext.Provider value={roots}>
      <HeaderHelpContext.Provider value={HELP}>
        <EmptyHelpContext.Provider value={EMPTY_HELP}>
          <View style={styles.row}>
            <SideNav />
            <View style={styles.page}>
              <Stack screenOptions={{ headerShown: false }} />
            </View>
          </View>
        </EmptyHelpContext.Provider>
      </HeaderHelpContext.Provider>
    </NavRootsContext.Provider>
  );
}

export default function AppLayout() {
  return (
    <Gate area="app">
      <LiveStack />
    </Gate>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  page: { flex: 1, minWidth: 0 },
});
