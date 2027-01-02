/**
 * Who is signed in, for which business and branch. Everything role- or branch-dependent reads
 * this. It follows the branch row live, so an owner switching gents ↔ ladies re-themes every
 * signed-in device, and a disabled login is signed out.
 */
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { arrivedFromLink } from '@/lib/analytics';
import { setBranchDays, type BranchDays } from '@/lib/branchDay';
import type { Tables } from '@/lib/database.types';
import { errorCode, functionError, type ErrorCode } from '@/lib/errors';
import { redrawTexts, setTaxTerms } from '@/lib/i18n';
import { formatBps, setActiveCurrency } from '@/lib/money';
import type { BranchRules, Role } from '@/lib/permissions';
import { queryClient } from '@/lib/queryClient';
import { finishBeforeLeaving } from './afterSignOut';
import { askEmailConfirmed } from './api';
import { forget } from './quickSwitch';
import { endedHere, rememberEnded, signedInHereBefore, useSiteCookie } from './siteCookie';
import { registeredPushToken } from '@/features/notifications/pushToken';
import { arrived, leaveOnSignOut } from '@/features/webPush/webPush';
import { signOutHere, supabase } from '@/lib/supabase';

export type Member = Tables<'members'>;
export type Business = Tables<'businesses'>;
export type Branch = Tables<'branches'>;

export type SessionStatus = 'loading' | 'signedOut' | 'needsSetup' | 'ready' | 'error';

interface SessionValue {
  status: SessionStatus;
  session: Session | null;
  member: Member | null;
  /** The salon, with the time zone of the branch on screen (a branch may have its own; the salon's is salonTimezone). */
  business: Business | null;
  salonTimezone: string | null;
  branch: Branch | null;
  role: Role | null;
  employeeId: string | null;
  rules: BranchRules;
  /** Why the last session ended or failed to load (disabled login, no internet…). */
  notice: ErrorCode | null;
  /** A platform owner with no open salon (never had one, or theirs was closed): they go to the platform console. */
  platformOnly: boolean;
  clearNotice: () => void;
  /** The branch's own day: when it ends and its time zone (null: calendar days in the salon's time zone). */
  days: BranchDays | null;
  /** When each of the branch's days starts, and its time zone (branch_days), after a change or a new day. */
  setDays: (days: BranchDays) => void;
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Deletes the signed-in person's account (delete-account function), then signs them out. */
  deleteAccount: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

interface Loaded {
  member: Member | null;
  business: Business | null;
  branch: Branch | null;
  /** The signed-in person's employee row (barbers, stylists, cashiers), if any. */
  employeeId: string | null;
  days: BranchDays | null;
}

const NOBODY: Loaded = { member: null, business: null, branch: null, employeeId: null, days: null };

/** Without an answer the days are calendar days in the salon's time zone, so signing in never waits on it failing. */
async function loadDays(branchId: string): Promise<BranchDays | null> {
  const { data } = await supabase.rpc('branch_days', { p_branch: branchId });
  return (data as unknown as BranchDays | null) ?? null;
}

async function loadMembership(userId: string): Promise<Loaded> {
  const { data: member, error } = await supabase
    .from('members')
    .select('*')
    .eq('user_id', userId)
    .order('created_at')
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!member) return NOBODY;
  if (!member.active) return { ...NOBODY, member };

  const [{ data: business, error: bError }, { data: branches, error: brError }, { data: employee }, early] = await Promise.all([
    supabase.from('businesses').select('*').eq('id', member.business_id).single(),
    supabase.from('branches').select('*').eq('business_id', member.business_id).order('created_at'),
    supabase.from('employees').select('id').eq('member_id', member.id).maybeSingle(),
    member.default_branch_id ? loadDays(member.default_branch_id) : null,
  ]);
  if (bError) throw bError;
  if (brError) throw brError;
  const branch = branches?.find((b) => b.id === member.default_branch_id) ?? branches?.[0] ?? null;
  const days = branch && branch.id !== member.default_branch_id ? await loadDays(branch.id) : early;
  return { member, business, branch, employeeId: employee?.id ?? null, days };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [loaded, setLoaded] = useState<Loaded>(NOBODY);
  const [platformOnly, setPlatformOnly] = useState(false);
  const [notice, setNotice] = useState<ErrorCode | null>(null);
  const userId = session?.user.id ?? null;
  const loadedFor = useRef<string | null>(null);
  /**
   * Bumped whenever the signed-in person changes (sign-out, another sign-in) and on every load.
   * A membership load that finishes after that belongs to the past and is dropped — otherwise a
   * slow answer could put a signed-out device, or the next person on a shared phone, into the
   * previous person's salon.
   */
  const generation = useRef(0);
  const currentUser = useRef<string | null>(null);
  const currentMember = useRef<string | null>(null);
  const linkSignInSeen = useRef(false);
  /**
   * Set while this person deletes their own account. The server switches their login off before it answers, and the
   * live member watch can sign them out first: that is then expected, and they are told the account was deleted
   * (not "This login is disabled").
   */
  const deleting = useRef(false);
  /** This page is signing out itself; any other sign-out (the session ended or was ended elsewhere) is told to the person. */
  const leaving = useRef(false);

  const endSession = useCallback(async () => {
    leaving.current = true;
    // The audit row is sent with the current token; the local session is cleared right away so a
    // closed app or a slow network can never leave this device signed in.
    const logged = supabase.rpc('log_access', { p_event: 'sign_out', p_device: Platform.OS }).then(
      () => undefined,
      () => undefined,
    );
    // This phone stops getting the signed-out person's pushes.
    const token = registeredPushToken();
    const unregistered = token
      ? supabase.rpc('unregister_push_token', { p_token: token }).then(
          () => undefined,
          () => undefined,
        )
      : Promise.resolve();
    // And this browser stops getting their website notifications (told to the server while still signed in).
    const leftWeb = leaveOnSignOut(deleting.current);
    const told = Promise.all([logged, unregistered, leftWeb]);
    finishBeforeLeaving(told);
    // Signing out means leaving this device: it no longer offers a PIN switch to this person.
    if (currentMember.current) await forget(currentMember.current).catch(() => undefined);
    await signOutHere();
    queryClient.clear();
    await told;
  }, []);

  /** Asked for by the person: nothing to explain afterwards. */
  const signOut = useCallback(async () => {
    setNotice(null);
    rememberEnded('left');
    await endSession();
  }, [endSession]);

  const reload = useCallback(async () => {
    if (!userId) return;
    const mine = ++generation.current;
    const stale = () => mine !== generation.current || currentUser.current !== userId;
    try {
      const next = await loadMembership(userId);
      if (stale()) return;
      if (next.member && !next.member.active) {
        // A platform owner whose salon was closed keeps the console; anyone else switched off is signed out.
        const { data: owner } = deleting.current ? { data: false } : await supabase.rpc('is_platform_admin');
        if (stale()) return;
        if (owner === true) {
          setLoaded(NOBODY);
          setPlatformOnly(true);
          setStatus('needsSetup');
          return;
        }
        setNotice(deleting.current ? 'account_deleted' : 'disabled');
        rememberEnded(deleting.current ? 'left' : 'disabled');
        await endSession();
        return;
      }
      setPlatformOnly(false);
      // Before the screens draw: every amount shows in this salon's currency.
      setActiveCurrency(next.business?.currency);
      setBranchDays(next.days);
      setLoaded(next);
      setStatus(next.member ? 'ready' : 'needsSetup');
    } catch (error) {
      if (stale()) return;
      setNotice(errorCode(error));
      setStatus('error');
    }
  }, [userId, endSession]);

  useEffect(() => {
    const ended = () => {
      setNotice((was) => was ?? (deleting.current ? 'account_deleted' : 'not_signed_in'));
      // Another tab's own sign-out is told here once, but is no reason to keep.
      if (!deleting.current && !endedHere()) rememberEnded('not_signed_in');
    };
    const follow = (next: Session | null) => {
      const user = next?.user.id ?? null;
      if (user !== currentUser.current) {
        currentUser.current = user;
        generation.current++;
        if (user) arrived(user);
      }
      setSession(next);
    };
    supabase.auth.getSession().then(({ data }) => {
      follow(data.session);
      if (!data.session) {
        // Signed in here last time and never signed out: the session ran out or was ended elsewhere meanwhile.
        // Or another page here noticed it first and the reason was not read yet.
        const why = endedHere();
        if (why === 'disabled') setNotice('disabled');
        else if (why === 'not_signed_in' || (why === null && signedInHereBefore())) ended();
        setStatus('signedOut');
      }
    });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      follow(next);
      if (event === 'SIGNED_OUT' && !leaving.current) ended();
      if (event === 'SIGNED_IN') {
        leaving.current = false;
        rememberEnded(null);
        setNotice((was) => (was === 'not_signed_in' ? null : was));
      }
      if (!next) {
        loadedFor.current = null;
        setActiveCurrency(null);
        setBranchDays(null);
        setLoaded(NOBODY);
        setStatus('signedOut');
      }
      // On the web, start-up takes a link's sign-in from the address. If it finishes before this listener is added, the
      // sign-in arrives as INITIAL_SESSION instead of SIGNED_IN (it did once in the confirm-email test, under load).
      const fromLink = event === 'INITIAL_SESSION' && next !== null && arrivedFromLink !== null && !linkSignInSeen.current;
      if (event === 'SIGNED_IN' || fromLink) {
        linkSignInSeen.current = true;
        // A sign-in from the emailed link confirms the address (owner's fix list C2), also before the salon is set up.
        if (next && !next.user.email?.endsWith('.staff.internal')) {
          queryClient
            .fetchQuery({ queryKey: ['email-confirmed', next.user.id], queryFn: askEmailConfirmed, staleTime: 0 })
            .catch(() => undefined);
        }
        supabase.rpc('log_access', { p_event: 'sign_in', p_device: Platform.OS }).then(
          () => undefined,
          () => undefined,
        );
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (userId && loadedFor.current !== userId) {
      loadedFor.current = userId;
      setStatus('loading');
      void reload();
    }
  }, [userId, reload]);

  // Follow the branch (salon type, settings) and my own member row (disabled) live.
  const branchId = loaded.branch?.id;
  const memberId = loaded.member?.id;
  useEffect(() => {
    currentMember.current = memberId ?? null;
  }, [memberId]);
  useEffect(() => {
    if (!branchId || !memberId) return;
    const channel = supabase
      .channel(`session-${memberId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'branches', filter: `id=eq.${branchId}` },
        (payload) =>
          setLoaded((prev) => (prev.branch?.id === branchId ? { ...prev, branch: { ...prev.branch, ...(payload.new as Branch) } } : prev)))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'members', filter: `id=eq.${memberId}` },
        () => void reload())
      // A change made before the channel finished joining, or while the phone was asleep or offline, sends no
      // event: every (re)join reads the branch again so the salon type and settings catch up.
      .subscribe((state) => {
        if (state !== 'SUBSCRIBED') return;
        void supabase
          .from('branches')
          .select('*')
          .eq('id', branchId)
          .maybeSingle()
          .then(({ data }) => {
            if (data) setLoaded((prev) => (prev.branch?.id === branchId ? { ...prev, branch: { ...prev.branch, ...data } } : prev));
          });
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [branchId, memberId, reload]);

  const deleteAccount = useCallback(async () => {
    deleting.current = true;
    try {
      const { error } = await supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
      if (error) throw await functionError(error);
      setNotice('account_deleted');
      rememberEnded('left');
      await endSession();
    } finally {
      deleting.current = false;
    }
  }, [endSession]);

  // The branch's tax words in every text ({{tax}}, {{taxId}}, {{rate}}): set before the screens draw; screens that
  // did not redraw for the branch change draw again.
  const taxName = loaded.branch?.tax_name ?? 'VAT';
  const taxIdLabel = loaded.branch?.tax_id_label ?? 'TRN';
  const taxRate = formatBps(loaded.branch?.tax_rate_bps ?? 500);
  const taxChanged = useMemo(() => setTaxTerms({ name: taxName, idLabel: taxIdLabel, rate: taxRate }), [taxName, taxIdLabel, taxRate]);
  useEffect(() => {
    if (taxChanged) redrawTexts();
  }, [taxChanged, taxName, taxIdLabel, taxRate]);

  const setDays = useCallback((days: BranchDays) => {
    setBranchDays(days);
    setLoaded((prev) => ({ ...prev, days }));
  }, []);

  useSiteCookie(status);

  const value = useMemo<SessionValue>(() => {
    const settings = (loaded.branch?.settings ?? {}) as Record<string, unknown>;
    return {
      status,
      session,
      member: loaded.member,
      business: loaded.business && loaded.days ? { ...loaded.business, timezone: loaded.days.timezone } : loaded.business,
      salonTimezone: loaded.business?.timezone ?? null,
      branch: loaded.branch,
      employeeId: loaded.employeeId,
      role: (loaded.member?.role as Role | undefined) ?? null,
      rules: {
        staffCanSell: settings.staff_can_sell === true,
        staffBookSelf: settings.staff_book_self !== false,
        staffSeePhones: settings.staff_see_phones === true,
      },
      notice,
      platformOnly,
      clearNotice: () => {
        setNotice(null);
        if (endedHere() !== 'left') rememberEnded(null);
      },
      days: loaded.days,
      setDays,
      reload,
      signOut,
      deleteAccount,
    };
  }, [status, session, loaded, notice, platformOnly, setDays, reload, signOut, deleteAccount]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}

/** For screens inside the signed-in area, where a business and branch always exist. */
export function useWorkspace() {
  const s = useSession();
  if (!s.member || !s.business || !s.branch || !s.role) {
    throw new Error('useWorkspace used outside the signed-in area');
  }
  return {
    member: s.member,
    business: s.business,
    branch: s.branch,
    role: s.role,
    rules: s.rules,
    employeeId: s.employeeId,
  };
}
