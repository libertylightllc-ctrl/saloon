// Emails the platform owner when a salon asks for its plan (owner, 2026-10-04), when someone writes to Help &
// support (2026-10-12; a conversation waiting for a person, also to hello@saloqo.com since the console brief's E2,
// 27 Nov 2026) and when a salon applies for the pilot (2026-10-25; also to hello@saloqo.com), through Resend from
// no-reply@saloqo.com. Since the console brief's C4 (28 Nov 2026) it also emails a salon owner when the console answers
// their plan request (a payment recorded, free time or a pilot offered, the request declined), in their language, with
// replies going to hello@saloqo.com; and (C7) someone who signed up but has no salon: a setup reminder, or the warning
// before their account is deleted. It also deletes those accounts once the warning is 30 days old (as delete-account
// does), unless they came back first. Since the still-open brief of 29 Nov 2026 (Part 1) every email ends with the
// company's name and address from Console → Settings → Company (Arabic in an Arabic email), owners' replies go to its
// support email when one is set, and platform owners get one email from 30 days before the company licence expires. Since
// Part 3.2 it also removes stored files queued by a privacy request (a staff member's documents), and deletes the data
// of a closed salon 30 days after the console asked for it (its stored files, then everything else). Called by the database when a request is made (dispatch_plan_alerts) and every 10 minutes as a
// retry; safe to call any time: each request is told once. Needs the RESEND_API_KEY secret (the owner sets it); without
// it nothing is sent and the requests wait. EMAIL_ENDPOINT overrides Resend on the local stack only (mail-sink). Since
// the redesign brief's Part 4.7 (12 Dec 2026) every email also carries an HTML version in the Midnight & Mint layout
// (../_shared/emailLayout.ts), its link to the console as a mint button; the plain text is sent as before. Since the new
// salon alert (29 Dec 2026, migration 244) a new salon, a chosen plan, a card payment and a pilot application go to
// hello@saloqo.com, at most 20 a day and then one summary (./console.ts); the older emails for a plan request and an
// application go only when the database could not write that alert.
import { createClient } from 'npm:@supabase/supabase-js@2.109.0';

import {
  companyFooter,
  replyAddress,
  withCompany,
  type EmailCompany,
} from '../_shared/companyFooter.ts';
import { emailHtml, type EmailButton } from '../_shared/emailLayout.ts';
import { localOnly, secret } from '../_shared/env.ts';
import { logHealth } from '../_shared/health.ts';
import { OWNER_EMAIL_TEXT } from '../_shared/ownerEmailText.ts';
import { cors, json } from '../_shared/staff.ts';
import { plainName } from '../_shared/plainName.ts';
import { consoleMessage, type ConsoleEmail } from './console.ts';
import { consoleSite, setOwnAddress } from './consoleSite.ts';
import { byInbox, loginMessage, type LoginEvent } from './login.ts';
import { backupMessage, type BackupAlert } from './backup.ts';
import { copyMessage, type CopyWarning } from './copy.ts';
import { licenceMessage, type LicenceReminder } from './licence.ts';
import { fromTeam, limitReached, neverArrived, ownerEmailMessage, tryNumber, type OwnerEmail } from './owner.ts';
import { pilotMessage, type PilotAlert } from './pilot.ts';
import { deleteDueSalons, removeQueuedFiles, type DueSalon, type QueuedFile } from './privacy.ts';

const RESEND = 'https://api.resend.com/emails';
const SITE = 'https://www.saloqo.com';
/** Pilot applications and support conversations waiting for a person also go to the address on the website. */
const HELLO = 'hello@saloqo.com';

interface Alert {
  event_id: string;
  salon: string;
  code: string;
  country_code: string;
  owner_name: string | null;
  owner_email: string | null;
  people: number;
  included_people: number;
  base_minor: number;
  extra_person_minor: number;
  monthly_minor: number;
  months: number;
  note: string | null;
  currency: string;
  /** Starter, Advanced, Team or the old price (22 Dec 2026), with the amount asked; null before the new plans. */
  plan?: string | null;
  amount_minor?: number | null;
  admin_emails: string[] | null;
}

/** What each message builder gives: the subject, the plain text and, when it links to the console, its button. */
interface Email {
  subject: string;
  text: string;
  button?: EmailButton;
}

const DECIMALS: Record<string, number> = {
  KWD: 3,
  BHD: 3,
  OMR: 3,
  JOD: 3,
  TND: 3,
  JPY: 0,
  VND: 0,
  CLP: 0,
};

function money(minor: number, currency: string): string {
  const d = DECIMALS[currency] ?? 2;
  return `${currency} ${(minor / 10 ** d).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}

function message(a: Alert): Email {
  // Priced by people, per salon: the base covers the first few; each person after that adds the extra.
  const total = a.monthly_minor * a.months;
  const extra = Math.max(a.people - a.included_people, 0);
  const monthly = extra
    ? `${money(a.base_minor, a.currency)} for ${a.included_people} people + ${extra} × ${money(a.extra_person_minor, a.currency)}`
    : `${money(a.base_minor, a.currency)} for up to ${a.included_people} people`;
  const planName = a.plan
    ? { starter: 'Starter', advanced: 'Advanced', team: 'Team', existing: 'today’s price' }[a.plan]
    : null;
  const lines = [
    `${plainName(a.salon)} asked to switch on their plan${planName ? `, ${planName},` : ''} for ${a.months} month(s).`,
    '',
    planName && a.amount_minor != null
      ? `Amount: ${money(a.amount_minor, 'USD')} for ${a.months} months, before any tax`
      : `Amount: ${money(total, a.currency)} (${monthly} = ${money(a.monthly_minor, a.currency)} a month × ${a.months} month(s))`,
    `People who sign in: ${a.people}`,
    `Salon code (payment reference): ${a.code}`,
    `Country: ${a.country_code}`,
    `Owner: ${[plainName(a.owner_name), a.owner_email].filter(Boolean).join(' · ') || '—'}`,
    ...(a.note ? [`Their note: ${a.note}`] : []),
    '',
    `When the payment arrives, record it: ${consoleSite()}/admin`,
  ];
  return {
    subject: `Plan request: ${plainName(a.salon)} · ${a.months} month(s)`,
    text: lines.join('\n'),
    button: { label: 'Record the payment', url: `${consoleSite()}/admin` },
  };
}

interface SupportAlert {
  thread_id: string;
  who: string | null;
  email: string | null;
  salon: string | null;
  salon_code: string | null;
  preview: string | null;
  admin_emails: string[] | null;
}

function supportMessage(a: SupportAlert): Email {
  const who = plainName(a.who) || 'Someone';
  const from = a.salon ? `${plainName(a.salon)} · ${a.salon_code}` : 'not signed in';
  const answer = `${consoleSite()}/console?tab=support&thread=${a.thread_id}`;
  const lines = [
    `${who} (${from}) is waiting for a person in Help & Support:`,
    '',
    a.preview ?? '',
    '',
    ...(a.email ? [`Their email: ${a.email}`] : []),
    `Answer in the console: ${answer}`,
  ];
  return {
    subject: `Support: ${who} (${from}) is waiting for a reply`,
    text: lines.join('\n'),
    button: { label: 'Answer in the console', url: answer },
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const key = secret('RESEND_API_KEY');
  // Without a key the requests stay waiting (and are sent once the key is set).
  if (!key) return json({ sent: 0, skipped: 'no_key' });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  // Once the Console has a login of its own, the team's links open its own address. Unread, they open the website as before.
  const own = await admin.from('platform_admins').select('user_id').not('connected_at', 'is', null).limit(1);
  setOwnAddress((own.data ?? []).length > 0);
  const { data, error } = await admin.rpc('claim_plan_alerts');
  if (error) return json({ error: error.message }, 500);
  const alerts = (data ?? []) as Alert[];

  const support = await admin.rpc('claim_support_alerts');
  if (support.error) return json({ error: support.error.message }, 500);
  const supportAlerts = (support.data ?? []) as SupportAlert[];

  const pilot = await admin.rpc('claim_pilot_alerts');
  if (pilot.error) return json({ error: pilot.error.message }, 500);
  const pilotAlerts = (pilot.data ?? []) as PilotAlert[];

  const owners = await admin.rpc('claim_owner_emails', { p_tells: true });
  if (owners.error) return json({ error: owners.error.message }, 500);
  const ownerEmails = (owners.data ?? []) as OwnerEmail[];

  // The company under every email (Part 1.2); the emails still go when it cannot be read.
  const companyRead = await admin.rpc('site_company');
  if (companyRead.error)
    console.error(`plan-alert: could not read the company details: ${companyRead.error.message}`);
  const company = companyRead.error ? null : (companyRead.data as EmailCompany | null);

  const endpoint = localOnly('EMAIL_ENDPOINT') || RESEND;
  // Why the last one was not sent, and whether the email service may still have taken it (for the emails to owners).
  let problem = { why: '', unclear: false };
  // The email service's limit for the day is reached: the emails to owners wait 3 hours instead of being tried.
  let limit = false;
  // Each email is written to the console's System health (B10): what it was, and sent or why not; never the address.
  const send = async (
    what: string,
    to: string[],
    mail: Email,
    replyTo?: string,
    language = 'en',
    once?: string,
    from = 'Saloqo <no-reply@saloqo.com>',
  ): Promise<boolean> => {
    const { subject } = mail;
    const text = withCompany(mail.text, company, language);
    // The same words in the HTML layout, right to left in Arabic and Urdu; the company (companyFooter's lines after
    // its dash) goes in the small print.
    const footer = companyFooter(company, language).split('\n').slice(1);
    const html = emailHtml(subject, mail.text, { button: mail.button, language, footer });
    if (to.length === 0) {
      await logHealth(admin, 'email', false, `${what}: no one to send it to`);
      return false;
    }
    const status = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        // The same number for a second try: the email service then sends it only once.
        ...(once ? { 'Idempotency-Key': once } : {}),
      },
      body: JSON.stringify({
        from,
        to,
        subject,
        text,
        html,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    })
      .then(async (r) => {
        if (r.status === 429) limit = limit || limitReached(await r.text().catch(() => ''));
        return r.status;
      })
      .catch((e) => (neverArrived(e) ? 0 : -1));
    const ok = status >= 200 && status < 300;
    const why = status > 0
      ? `the email service answered ${status}`
      : 'the email service could not be reached';
    problem = { why, unclear: status === -1 || status === 409 || (status >= 500 && status !== 503) };
    await logHealth(admin, 'email', ok, ok ? what : `${what}: ${why}`);
    return ok;
  };
  let sent = 0;
  for (const a of supportAlerts) {
    if (
      await send(
        'Support alert',
        [...new Set([...(a.admin_emails ?? []), HELLO])],
        supportMessage(a),
      )
    )
      sent++;
    else {
      console.error(
        `plan-alert: could not email support thread ${a.thread_id}; it goes back to the queue`,
      );
      await admin.rpc('unclaim_support_alert', { p_thread: a.thread_id });
    }
  }
  for (const a of alerts) {
    const ok = await send('Plan request', a.admin_emails ?? [], message(a));
    if (ok) sent++;
    else {
      console.error(`plan-alert: could not email ${a.event_id}; it goes back to the queue`);
      await admin.rpc('unclaim_plan_alert', { p_event: a.event_id });
    }
  }
  // New salon alert: a failure to read them does not stop the rest.
  const consoleRead = await admin.rpc('claim_console_emails');
  if (consoleRead.error)
    console.error(`plan-alert: could not read the Console alerts: ${consoleRead.error.message}`);
  const consoleEmails = (consoleRead.error ? [] : (consoleRead.data ?? [])) as ConsoleEmail[];
  for (const e of consoleEmails) {
    if (await send('Console alert', [HELLO], consoleMessage(e), undefined, 'en', `console-${e.email_id}`))
      sent++;
    else {
      console.error(`plan-alert: could not email Console alert ${e.email_id}; it is tried again`);
      await admin.rpc('unclaim_console_email', { p_email: e.email_id });
    }
  }
  // A change of a Console login goes to its own inbox. One that fails stays waiting and is tried again.
  const loginRead = await admin.rpc('claim_console_login_events');
  if (loginRead.error) console.error(`plan-alert: could not read the Console login changes: ${loginRead.error.message}`);
  for (const events of byInbox((loginRead.error ? [] : (loginRead.data ?? [])) as LoginEvent[])) {
    if (!(await send('Console login change', [events[0]!.email], loginMessage(events), undefined, 'en', `console-login-${events[0]!.id}`))) continue;
    sent++;
    for (const e of events) await admin.rpc('console_login_emailed', { p_id: e.id });
  }
  // An application whose email failed is not re-sent (it stays in the console's Pilot tab).
  for (const a of pilotAlerts) {
    if (
      await send(
        'Pilot application',
        [...new Set([...(a.admin_emails ?? []), HELLO])],
        pilotMessage(a),
      )
    )
      sent++;
    else
      console.error(`plan-alert: could not email pilot application ${a.id}; it is in the console`);
  }
  // An owner whose account is gone has no address: nothing to retry.
  for (const e of ownerEmails) {
    const texts =
      OWNER_EMAIL_TEXT[e.language as keyof typeof OWNER_EMAIL_TEXT] ?? OWNER_EMAIL_TEXT.en;
    const mail = ownerEmailMessage(e, texts, 'Saloqo', SITE);
    const ok = !limit && (await send(
      'Owner email',
      e.email ? [e.email] : [],
      mail,
      replyAddress(company, HELLO),
      e.language,
      tryNumber(e),
      fromTeam(e.kind) ? `Team Saloqo <${HELLO}>` : undefined,
    ));
    if (ok) sent++;
    else if (e.email)
      console.error(`plan-alert: could not email owner email ${e.id}; it goes back to the queue`);
    const result = ok ? 'sent' : !e.email ? 'no_address' : limit ? 'limit' : problem.unclear ? 'unclear' : 'failed';
    const saved = await admin.rpc('owner_email_result', {
      p_email: e.id,
      p_result: result,
      p_why: ok || !e.email ? null : limit ? 'the daily limit of the email service is reached' : problem.why,
    });
    if (saved.error)
      console.error(`plan-alert: could not save what became of owner email ${e.id}`);
  }
  // 1.3: the company licence, once from 30 days before it expires; claimed again on the next run when it failed. A
  // failure to read it does not stop the rest.
  const licence = await admin.rpc('claim_licence_reminder');
  if (licence.error)
    console.error(`plan-alert: could not check the company licence: ${licence.error.message}`);
  const reminders = (licence.error ? [] : (licence.data ?? [])) as LicenceReminder[];
  for (const r of reminders) {
    if (await send('Licence reminder', r.admin_emails ?? [], licenceMessage(r, consoleSite()))) sent++;
    else {
      console.error('plan-alert: could not email the licence reminder; it is tried again');
      await admin.rpc('unclaim_licence_reminder');
    }
  }
  // A night without a backup copy (26 hours), or no first one 48 hours after setting up: once a day until one comes;
  // claimed again when the email failed.
  const missed = await admin.rpc('claim_backup_alert');
  if (missed.error)
    console.error(`plan-alert: could not check the backups: ${missed.error.message}`);
  const backups = (missed.error ? [] : (missed.data ?? [])) as BackupAlert[];
  for (const b of backups) {
    if (await send('Backup warning', b.admin_emails ?? [], backupMessage(b, new Date()))) sent++;
    else {
      console.error('plan-alert: could not email the backup warning; it is tried again');
      await admin.rpc('unclaim_backup_alert');
    }
  }
  // The nightly locked copy (migration 257): no good one, the store's key ends soon, or the database is filling up.
  const copyCheck = await admin.rpc('claim_copy_warnings');
  if (copyCheck.error) console.error(`plan-alert: could not check the nightly copy: ${copyCheck.error.message}`);
  const copies = (copyCheck.error ? [] : (copyCheck.data ?? [])) as CopyWarning[];
  for (const c of copies) {
    if (await send('Nightly copy warning', c.admin_emails ?? [], copyMessage(c))) sent++;
    else {
      console.error('plan-alert: could not email the nightly copy warning; it is tried again');
      await admin.rpc('unclaim_copy_warning', { p_kind: c.kind });
    }
  }
  // Still-open brief, Part 3.2: stored files of a privacy request (a staff member's documents); a failure stays queued.
  const filesRemoved = await removeQueuedFiles({
    queued: async (limit) => {
      const { data, error } = await admin
        .from('file_deletions')
        .select('id, bucket, path')
        .is('done_at', null)
        .order('created_at')
        .limit(limit);
      if (error) console.error(`plan-alert: could not read the files to remove: ${error.message}`);
      return (data ?? []) as QueuedFile[];
    },
    remove: async (bucket, paths) =>
      (await admin.storage.from(bucket).remove(paths)).error?.message ?? null,
    done: async (ids) => {
      for (let i = 0; i < ids.length; i += 100) {
        const { error } = await admin
          .from('file_deletions')
          .update({ done_at: new Date().toISOString() })
          .in('id', ids.slice(i, i + 100));
        if (error) console.error(`plan-alert: could not mark removed files: ${error.message}`);
      }
    },
  });
  // Part 3.2: closed salons whose data is due to be deleted. A failure is taken again 30 minutes later.
  const salonsDeleted = await deleteDueSalons({
    due: async () => {
      const { data, error } = await admin.rpc('claim_salon_deletions');
      if (error) console.error(`plan-alert: could not read the salons to delete: ${error.message}`);
      return (data ?? []) as DueSalon[];
    },
    list: async (bucket, folder, offset) => {
      const { data, error } = await admin.storage
        .from(bucket)
        .list(folder, { limit: 1000, offset });
      // A folder has no id of its own.
      return error
        ? error.message
        : (data ?? []).map((e) => ({ name: e.name, folder: e.id === null }));
    },
    remove: async (bucket, paths) =>
      (await admin.storage.from(bucket).remove(paths)).error?.message ?? null,
    purge: async (id) =>
      (await admin.rpc('purge_salon', { p_deletion: id })).error?.message ?? null,
  });
  // C7: accounts with no salon whose warning was sent 30 days ago, and who did not come back. Their details go and the
  // sign-in is soft-deleted, as when someone deletes their own account; a failure is tried again in an hour.
  const due = await admin.rpc('claim_account_deletions');
  if (due.error) return json({ error: due.error.message }, 500);
  let deleted = 0;
  for (const { user_id } of (due.data ?? []) as { user_id: string }[]) {
    const data = await admin.rpc('delete_account_data', { p_user: user_id });
    const gone = data.error ? data.error : (await admin.auth.admin.deleteUser(user_id, true)).error;
    if (gone) {
      // Still listed in Console → Accounts → No salon, past its date, until it works.
      console.error(`plan-alert: could not delete account ${user_id}: ${gone.message}`);
      continue;
    }
    await admin.rpc('finish_account_deletion', { p_user: user_id });
    deleted++;
  }
  return json({
    sent,
    deleted,
    filesRemoved,
    salonsDeleted,
    waiting:
      alerts.length +
      supportAlerts.length +
      pilotAlerts.length +
      consoleEmails.length +
      ownerEmails.length +
      reminders.length +
      backups.length +
      copies.length -
      sent,
  });
});
