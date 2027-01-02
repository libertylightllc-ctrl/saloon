/**
 * A membership load that finishes late must never undo a sign-out or leak into the next person's
 * session on a shared phone.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { warmUpRendering } from '@/ui/testUtils';

import { SessionProvider, useSession } from './session';

// Cold first render outside the first test's 5 s (it timed out once at load ~100, 24 Oct 2026; see testUtils).
warmUpRendering();

type Listener = (event: string, session: unknown) => void;
type Deferred = { promise: Promise<unknown>; resolve: (v: unknown) => void };

const mockDeferred = (): Deferred => {
  let resolve!: (v: unknown) => void;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
};

const mock = {
  listener: null as Listener | null,
  /** The realtime join callback the provider registered, and what the branch row says now. */
  joined: null as ((state: string) => void) | null,
  branchMode: 'gents',
  /** One pending members lookup per user id, resolved by the test. */
  members: new Map<string, Deferred>(),
  /** What sign-out did, in order. */
  steps: [] as string[],
};

const member = (user: string) => ({
  id: `m-${user}`,
  user_id: user,
  business_id: `b-${user}`,
  role: 'owner',
  active: true,
  display_name: user,
  default_branch_id: `br-${user}`,
});

/** A query-builder stand-in: every method chains; awaiting it answers by table and filter. */
function mockBuilder(table: string) {
  const filters: Record<string, string> = {};
  const chain: Record<string, unknown> = {};
  for (const name of ['select', 'order', 'limit', 'single', 'maybeSingle']) chain[name] = () => chain;
  chain.eq = (column: string, value: string) => {
    filters[column] = value;
    return chain;
  };
  chain.then = (onFulfilled: (v: unknown) => unknown, onRejected: (e: unknown) => unknown) => {
    const answer = (): Promise<unknown> => {
      if (table === 'members') {
        const user = filters.user_id!;
        if (!mock.members.has(user)) mock.members.set(user, mockDeferred());
        return mock.members.get(user)!.promise.then((data) => ({ data, error: null }));
      }
      const owner = (filters.id ?? filters.business_id ?? filters.member_id ?? '').replace(/^(b|m)-/, '');
      if (table === 'businesses') return Promise.resolve({ data: { id: `b-${owner}`, timezone: 'Asia/Dubai' }, error: null });
      if (table === 'branches' && filters.id)
        return Promise.resolve({ data: { id: filters.id, mode: mock.branchMode, settings: {} }, error: null });
      if (table === 'branches')
        return Promise.resolve({ data: [{ id: `br-${owner}`, mode: 'gents', settings: {} }], error: null });
      return Promise.resolve({ data: null, error: null });
    };
    return answer().then(onFulfilled, onRejected);
  };
  return chain;
}

jest.mock('@/lib/supabase', () => ({
  signOutHere: () => {
    mock.steps.push('auth.signOut');
    return Promise.resolve();
  },
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: (cb: Listener) => {
        mock.listener = cb;
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
    },
    from: (table: string) => mockBuilder(table),
    rpc: (name: string) => {
      mock.steps.push(`rpc:${name}`);
      return Promise.resolve({ data: null, error: null });
    },
    channel: () => {
      const channel = {
        on: () => channel,
        subscribe: (cb?: (state: string) => void) => {
          mock.joined = cb ?? null;
          return channel;
        },
      };
      return channel;
    },
    removeChannel: () => Promise.resolve(),
  },
}));

// Website notifications: this browser's subscription is dropped on sign-out (Web Push brief, 16 Dec 2026).
jest.mock('@/features/webPush/webPush', () => ({
  arrived: () => undefined,
  leaveOnSignOut: () => {
    mock.steps.push('leaveOnSignOut');
    return Promise.resolve();
  },
}));

function Probe() {
  const s = useSession();
  return (
    <>
      <Text testID="probe">{`${s.status}|${s.member?.user_id ?? '-'}|${s.business?.id ?? '-'}`}</Text>
      <Text testID="notice">{s.notice ?? '-'}</Text>
      <Text testID="mode">{s.branch?.mode ?? '-'}</Text>
      <Text testID="sign-out" onPress={() => void s.signOut()}>
        Sign Out
      </Text>
    </>
  );
}

const session = (user: string) => ({ user: { id: user }, access_token: 't' });
const probe = () => screen.getByTestId('probe').props.children as string;
const flush = () => act(async () => {});

async function start() {
  await render(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );
  await flush();
  expect(probe()).toBe('signedOut|-|-');
}

beforeEach(() => {
  mock.listener = null;
  mock.steps = [];
  mock.members.clear();
  mock.joined = null;
  mock.branchMode = 'gents';
});

it('a load that finishes after sign-out does not sign the device back in', async () => {
  await start();
  await act(async () => mock.listener!('SIGNED_IN', session('ali')));
  expect(probe()).toBe('loading|-|-');

  await act(async () => mock.listener!('SIGNED_OUT', null));
  expect(probe()).toBe('signedOut|-|-');

  // Ali's slow membership answer arrives now.
  await act(async () => mock.members.get('ali')!.resolve(member('ali')));
  await flush();
  expect(probe()).toBe('signedOut|-|-');
});

it("on a shared phone, the previous person's late answer never replaces the new person's salon", async () => {
  await start();
  await act(async () => mock.listener!('SIGNED_IN', session('ali')));
  await act(async () => mock.listener!('SIGNED_OUT', null));
  await act(async () => mock.listener!('SIGNED_IN', session('noor')));

  await act(async () => mock.members.get('noor')!.resolve(member('noor')));
  await flush();
  expect(probe()).toBe('ready|noor|b-noor');

  await act(async () => mock.members.get('ali')!.resolve(member('ali')));
  await flush();
  expect(probe()).toBe('ready|noor|b-noor');
});

it('a normal sign-in still loads the salon', async () => {
  await start();
  await act(async () => mock.listener!('SIGNED_IN', session('sara')));
  await act(async () => mock.members.get('sara')!.resolve(member('sara')));
  await flush();
  expect(probe()).toBe('ready|sara|b-sara');
});

it('a salon-type change made before the live channel joined is picked up when it joins', async () => {
  await start();
  await act(async () => mock.listener!('SIGNED_IN', session('sara')));
  await act(async () => mock.members.get('sara')!.resolve(member('sara')));
  await flush();
  expect(screen.getByTestId('mode').props.children).toBe('gents');
  // The owner switched the branch while this phone was still joining: no change event reaches it.
  mock.branchMode = 'ladies';
  await act(async () => mock.joined!('SUBSCRIBED'));
  await flush();
  expect(screen.getByTestId('mode').props.children).toBe('ladies');
});

it('signing out tells the server to drop this browser’s notifications while still signed in', async () => {
  await start();
  await act(async () => mock.listener!('SIGNED_IN', session('sara')));
  await act(async () => mock.members.get('sara')!.resolve(member('sara')));
  await flush();
  mock.steps = [];
  await act(async () => fireEvent.press(screen.getByTestId('sign-out')));
  await flush();
  expect(mock.steps).toContain('leaveOnSignOut');
  expect(mock.steps.indexOf('leaveOnSignOut')).toBeLessThan(mock.steps.indexOf('auth.signOut'));
});

it('says why when the session ended by itself; nothing after the person signs out', async () => {
  const notice = () => screen.getByTestId('notice').props.children as string;
  await start();
  await act(async () => mock.listener!('SIGNED_IN', session('sara')));
  await act(async () => mock.listener!('SIGNED_OUT', null));
  expect(notice()).toBe('not_signed_in');

  // Signed in again: the message is over. Then the person signs out themselves.
  await act(async () => mock.listener!('SIGNED_IN', session('sara')));
  expect(notice()).toBe('-');
  await act(async () => fireEvent.press(screen.getByTestId('sign-out')));
  await act(async () => mock.listener!('SIGNED_OUT', null));
  await flush();
  expect(notice()).toBe('-');
});

it('a login that is switched off keeps its own reason', async () => {
  await start();
  await act(async () => mock.listener!('SIGNED_IN', session('ali')));
  await act(async () => mock.members.get('ali')!.resolve({ ...member('ali'), active: false }));
  await flush();
  await act(async () => mock.listener!('SIGNED_OUT', null));
  expect(screen.getByTestId('notice').props.children).toBe('disabled');
});
