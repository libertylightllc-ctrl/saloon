// What became of an email to a salon owner (owner, 29 Dec 2026, migration 246): Resend calls this when it was delivered, came back,
// was marked as spam or is late, and the salon's history in the Console shows it. Only calls signed with RESEND_WEBHOOK_SECRET count
// (the owner makes the connection at Resend and saves its key in Supabase); without the key nothing is accepted. Every other email's
// news (sign-in codes, team alerts) is answered with a yes and forgotten.
import { createClient } from 'npm:@supabase/supabase-js@2.109.0';

import { secret } from '../_shared/env.ts';
import { json } from '../_shared/staff.ts';
import { readEvent, signedByResend } from './events.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const key = secret('RESEND_WEBHOOK_SECRET');
  if (!key) return json({ error: 'not_set_up' }, 503);
  const raw = await req.text();
  const head = { id: req.headers.get('svix-id'), time: req.headers.get('svix-timestamp'), signature: req.headers.get('svix-signature') };
  if (raw.length > 200_000 || !(await signedByResend(key, head, raw, Date.now() / 1000))) return json({ error: 'bad_signature' }, 401);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'invalid_body' }, 400);
  }
  const event = readEvent(body);
  if (!event) return json({ ok: true, ours: false });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.rpc('owner_message_event', { p_id: event.id, p_state: event.state, p_at: event.at, p_reason: event.reason });
  // Resend tries again later.
  if (error) {
    console.error(`mail-events: could not save ${event.state}: ${error.message}`);
    return json({ error: 'server_busy' }, 503);
  }
  return json({ ok: true, ours: data === true });
});
