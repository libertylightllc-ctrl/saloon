// "Wrong Address?" (owner, 29 Dec 2026): an owner who mistyped the email at sign-up puts the right one on the account. Only for an
// address nobody ever confirmed, only with the password, and never for staff logins. The new address is not confirmed by this: the
// app sends the usual link there. A confirmed address changes in Profile, where both inboxes say yes.
import { createClient } from 'npm:@supabase/supabase-js@2.109.0';

import { callerOf, cors, fail, json } from '../_shared/staff.ts';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('method_not_allowed', 405);
  const auth = { persistSession: false, autoRefreshToken: false };
  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth });
  const caller = await callerOf(admin, req);
  if (caller instanceof Response) return caller;

  let body: { email?: unknown; password?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return fail('invalid_body');
  }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!EMAIL.test(email) || email.length > 254 || email.endsWith('.staff.internal') || !password) return fail('invalid_body');

  // An owner, or someone who signed up and has not set up a salon yet.
  const members = await admin.from('members').select('role').eq('user_id', caller.id);
  if (members.error) return fail('server_busy', 503);
  if (members.data.length && !members.data.some((m) => m.role === 'owner')) return fail('not_allowed', 403);
  const { data: user } = await admin.auth.admin.getUserById(caller.id);
  const old = user.user?.email?.toLowerCase();
  if (!old || old.endsWith('.staff.internal')) return fail('not_allowed', 403);
  const confirmed = await admin.rpc('email_confirmed', { p_user: caller.id });
  if (confirmed.error) return fail('server_busy', 503);
  if (confirmed.data !== false) return fail('not_allowed', 403);

  // The password, so a phone left signed in cannot be used to take the account over.
  const check = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth });
  const { error: wrong } = await check.auth.signInWithPassword({ email: old, password });
  if (wrong) return wrong.status === 429 ? fail('rate_limited', 429) : fail('wrong_current_password');
  await check.auth.signOut({ scope: 'local' }).catch(() => undefined);

  const taken = await admin.rpc('email_taken', { p_email: email });
  if (taken.error) return fail('server_busy', 503);
  if (taken.data) return fail('email_taken');
  const { error } = await admin.auth.admin.updateUserById(caller.id, { email });
  if (error) return error.code === 'email_exists' || /already/i.test(error.message) ? fail('email_taken') : fail('server_busy', 503);
  return json({ ok: true });
});
