/** The Console's own login: password, then the code of an authenticator app. The database decides; these only ask it. */
import { AppError, errorCode } from '@/lib/errors';
import { signOutHere, supabase } from '@/lib/supabase';

export interface Door {
  /** The code was typed in this sign-in. */
  coded: boolean;
  console: boolean;
  salon: boolean;
  must: boolean;
  factor: boolean;
  mayConnect: boolean;
  ended: boolean;
  codesLeft: number;
}

const raise = (error: unknown): never => {
  throw new AppError(errorCode(error));
};

/** Which page comes next for this login. */
export async function readDoor(): Promise<Door> {
  const [{ data, error }, level] = await Promise.all([
    supabase.rpc('console_door'),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  if (error) raise(error);
  if (level.error) raise(level.error);
  const d = (data ?? {}) as Record<string, unknown>;
  return {
    coded: level.data?.currentLevel === 'aal2',
    console: d.console === true,
    salon: d.salon === true,
    must: d.must === true,
    factor: d.factor === true,
    mayConnect: d.may_connect === true,
    ended: d.ended === true,
    codesLeft: Number(d.codes_left ?? 0),
  };
}

/** Only digits: people type a code with a space in the middle. */
export const digits = (text: string) => text.replace(/\D/g, '').slice(0, 6);

/** The six numbers of the app. It also counts as "typed just now" for a change of the login. */
export async function typeCode(code: string): Promise<void> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) raise(error);
  const factor = data?.totp[0];
  if (!factor) throw new AppError('sign_in_again');
  await spendCode(factor.id, code);
}

const CODE_ANSWERS = { wrong: 'wrong_app_code', too_many: 'too_many_codes', no_app: 'sign_in_again', cannot_read: 'app_key_not_readable' } as const;

/** Our database looks at the code first and counts wrong ones; without its yes Supabase does not look at a code at all. */
async function spendCode(factorId: string, code: string): Promise<void> {
  const { data, error } = await supabase.rpc('console_check_code', { p_code: code, p_factor: factorId });
  if (error) raise(error);
  if (data !== 'ok') throw new AppError(CODE_ANSWERS[data as keyof typeof CODE_ANSWERS] ?? 'unknown');
  const { error: wrong } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (wrong) throw codeError(wrong);
}

function codeError(error: { code?: string; message: string }): AppError {
  return error.code === 'mfa_verification_failed' || /invalid totp/i.test(error.message)
    ? new AppError('wrong_app_code')
    : new AppError(errorCode(error));
}

export interface NewApp {
  id: string;
  secret: string;
  uri: string;
}

/** Starts connecting an app. One that was started before and never finished goes first. */
export async function startApp(): Promise<NewApp> {
  const { data: had } = await supabase.auth.mfa.listFactors();
  for (const f of had?.all ?? []) {
    if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    issuer: 'Saloqo Console',
    friendlyName: `Saloqo Console ${new Date().toISOString()}`,
  });
  if (error || !data) return raise(error);
  return { id: data.id, secret: data.totp.secret, uri: data.totp.uri };
}

/** The first code of the new app connects it; the database takes the old one away in the same moment. */
export async function connectApp(id: string, code: string): Promise<void> {
  await spendCode(id, code);
}

const BACKUP_ANSWERS = { wrong: 'wrong_backup_code', too_many: 'too_many_codes', sign_in_again: 'sign_in_again' } as const;

export async function spendBackupCode(code: string): Promise<void> {
  const { data, error } = await supabase.rpc('console_use_backup_code', { p_code: code });
  if (error) raise(error);
  if (data === 'ok') return;
  throw new AppError(BACKUP_ANSWERS[data as keyof typeof BACKUP_ANSWERS] ?? 'unknown');
}

export async function newBackupCodes(): Promise<string[]> {
  const { data, error } = await supabase.rpc('console_new_codes');
  if (error) raise(error);
  return data ?? [];
}

async function allow(what: 'password' | 'authenticator'): Promise<void> {
  const { error } = await supabase.rpc('console_allow', { p_what: what });
  if (error) raise(error);
}

export async function changePassword(password: string, code: string): Promise<void> {
  await typeCode(code);
  await allow('password');
  const { error } = await supabase.auth.updateUser({ password });
  if (error) raise(error);
}

export async function allowNewApp(code: string): Promise<void> {
  await typeCode(code);
  await allow('authenticator');
}

/** "Forgot Password": the emailed code signs in only as far as the password does. The app's code is asked next. */
export async function signInWithEmailCode(email: string, code: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'recovery' });
  if (error) raise(error);
}

export const leave = () => signOutHere();
