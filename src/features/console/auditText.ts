import { countryName } from '@/lib/countries';
import { isCurrency } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { STAGES } from '@/features/support/stage';

import { privacySentence } from './auditPrivacy';
import { languageName } from './ownerMessage';

import type { AuditRow } from './api';

type Translate = (key: string, values?: Record<string, unknown>) => string;
type Day = (date: string, pattern: string) => string;
type Values = Record<string, unknown> | null;

/** Platform settings by their name in the log, as Console → Settings calls them. */
const FIELDS = [
  'billing_enabled',
  'public_free_days',
  'pilot_free_days',
  'pilot_max_salons',
  'whatsapp_number',
  'whatsapp_message',
  'reporting_currency',
  // Settings → Company (still-open brief of 29 Nov 2026, Part 1.1).
  'company_name',
  'company_name_ar',
  'company_type',
  'company_authority',
  'licence_number',
  'licence_expires_on',
  'company_address',
  'company_address_ar',
  'company_trn',
  'support_email',
  'support_phone',
  'support_hours',
];
/** Too long to show both ways: only that it changed. */
const LONG = ['whatsapp_message', 'company_address', 'company_address_ar'];

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const text = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));

function value(v: unknown, t: Translate): string {
  if (typeof v === 'boolean') return t(v ? 'console.audit.on' : 'console.audit.off');
  return text(v) ?? '—';
}

/** "Pilot places: 20 → 15 · Billing: on → off", only what changed. */
function settingsLine(before: Values, after: Values, t: Translate): string {
  const keys = FIELDS.filter((k) => after && k in after && JSON.stringify(before?.[k]) !== JSON.stringify(after[k]));
  if (keys.length === 0) return t('console.audit.nothingChanged');
  return keys
    .map((k) => {
      const label = t(`console.audit.field.${k}`);
      return LONG.includes(k) ? t('console.audit.textChanged', { label }) : t('console.audit.changed', { label, before: value(before?.[k], t), after: value(after?.[k], t) });
    })
    .join(' · ');
}

type Lengths = Record<string, { branch_minor: number; login_minor: number }> | null;

/**
 * A price list change (Part 2.1): "Prices, QAR: added (1 month: QAR 50 a branch, QAR 10 each extra login · …)",
 * "Prices, AED: 1 month a branch AED 50 → AED 55", "Prices, QAR: taken off the list".
 */
function pricesLine(b: Record<string, unknown>, a: Record<string, unknown>, t: Translate): string {
  const currency = text(a.currency) ?? text(b.currency) ?? '—';
  const before = (b.lengths ?? null) as Lengths;
  const after = (a.lengths ?? null) as Lengths;
  const money = (minor: number) => (isCurrency(currency) ? formatMoney(minor, currency) : `${currency} ${minor / 100}`);
  const length = (m: string) => t(`plan.monthsOption.${m}`);
  let changes: string;
  if (!after) changes = t('console.audit.prices.removed');
  else if (!before)
    changes = t('console.audit.prices.added', {
      list: ['1', '6', '12']
        .filter((m) => after[m])
        .map((m) => t('console.audit.prices.length', { length: length(m), branch: money(after[m]!.branch_minor), login: money(after[m]!.login_minor) }))
        .join(' · '),
    });
  else {
    const parts = ['1', '6', '12'].flatMap((m) =>
      (['branch_minor', 'login_minor'] as const)
        .filter((k) => before[m]?.[k] !== after[m]?.[k])
        .map((k) =>
          t('console.audit.prices.part', {
            length: length(m),
            what: t(k === 'branch_minor' ? 'console.audit.prices.branch' : 'console.audit.prices.login'),
            from: before[m] ? money(before[m]![k]) : '—',
            to: after[m] ? money(after[m]![k]) : '—',
          }),
        ),
    );
    changes = parts.length ? parts.join(' · ') : t('console.audit.nothingChanged');
  }
  const line = t('console.audit.prices.line', { currency, changes });
  return text(a.reason) ? `${line} · ${text(a.reason)}` : line;
}

type PlanLengths = Record<string, { branch_minor: number; person_minor: number }>;

/** "Standard prices, Starter: 3 Months a branch USD 29.97 → USD 32.97 · reason" (22 Dec 2026). */
function planPricesLine(b: Record<string, unknown>, a: Record<string, unknown>, t: Translate): string {
  const before = (b.lengths ?? {}) as PlanLengths;
  const after = (a.lengths ?? {}) as PlanLengths;
  const parts = ['3', '6', '12'].flatMap((m) =>
    (['branch_minor', 'person_minor'] as const)
      .filter((k) => before[m]?.[k] !== after[m]?.[k])
      .map((k) =>
        t('console.audit.prices.part', {
          length: t(`plan.length.${m}`),
          what: t(k === 'branch_minor' ? 'console.audit.prices.branch' : 'console.audit.plans.person'),
          from: before[m] ? formatMoney(before[m][k], 'USD') : '—',
          to: after[m] ? formatMoney(after[m][k], 'USD') : '—',
        }),
      ),
  );
  const plan = a.plan === 'existing' ? null : t(`plan.names.${String(a.plan)}`);
  return [
    t('console.audit.plans.prices', { list: [t(`console.plansCard.lists.${String(a.list)}`), plan].filter(Boolean).join(', '), changes: parts.join(' · ') || t('console.audit.nothingChanged') }),
    text(a.reason),
  ]
    .filter(Boolean)
    .join(' · ');
}

type Rates = { country_code: string; rate_bps: number }[] | undefined;

/**
 * "Tax: registered for VAT · GB 20% added · AE 5% → 0% · reason" (Settings → Tax, Part 2.3): what changed between the
 * two saved forms.
 */
function taxLine(b: Record<string, unknown>, a: Record<string, unknown>, t: Translate): string {
  const pct = (bps: number) => String(bps / 100);
  const parts: string[] = [];
  if (Boolean(b.vat_registered) !== Boolean(a.vat_registered))
    parts.push(t(a.vat_registered ? 'console.audit.tax.registered' : 'console.audit.tax.unregistered'));
  const before = new Map(((b.rates as Rates) ?? []).map((r) => [r.country_code, r.rate_bps]));
  const after = new Map(((a.rates as Rates) ?? []).map((r) => [r.country_code, r.rate_bps]));
  for (const country of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    const from = before.get(country);
    const to = after.get(country);
    if (from === undefined && to !== undefined) parts.push(t('console.audit.tax.added', { country, rate: pct(to) }));
    else if (to === undefined && from !== undefined) parts.push(t('console.audit.tax.removed', { country, rate: pct(from) }));
    else if (from !== to) parts.push(t('console.audit.tax.changed', { country, from: pct(from!), to: pct(to!) }));
  }
  const line = t('console.audit.tax.line', { changes: parts.length ? parts.join(' · ') : t('console.audit.nothingChanged') });
  return text(a.reason) ? `${line} · ${text(a.reason)}` : line;
}

/** "30-day free period" from the record's note, in the reader's language when it is one Saloqo wrote. */
function freeLength(note: unknown, t: Translate): string {
  const days = /^(\d+)-day free (period|trial)$/.exec(text(note) ?? '');
  return days ? t('console.audit.freeDays', { count: Number(days[1]) }) : (text(note) ?? '—');
}

/** The raw form, for a kind of change this console does not know yet. */
function raw(r: AuditRow, t: Translate): string {
  const show = (v: Values) => (v ? Object.entries(v).map(([k, x]) => `${k}: ${x === null ? '—' : String(x)}`).join(', ') : '—');
  return [[r.action, r.salon ?? r.subject].filter(Boolean).join(' · '), t('console.audit.change', { before: show(r.before), after: show(r.after) })].join(' · ');
}

/**
 * A change in the platform owners' log (Console → Changes) as a sentence (final brief E2): "Pilot places: 20 → 15",
 * "Nebriix: free period changed from 1 Nov to 24 Nov 2026 (30-day free period)".
 */
export function auditSentence(r: AuditRow, t: Translate, day: Day, language = 'en'): string {
  const salon = r.salon ?? r.subject ?? '—';
  const b = r.before ?? {};
  const a = r.after ?? {};
  const long = (d: string) => day(d, 'd MMM yyyy');
  // Privacy requests, deletions, retention and terms (still-open brief, Part 3).
  const privacy = privacySentence(r, t, long);
  if (privacy !== undefined) return privacy ?? raw(r, t);
  switch (r.action) {
    case 'settings':
    case 'settings:contact':
    case 'settings:currency':
      return settingsLine(r.before, r.after, t);
    case 'settings:company': {
      // "Company: Legal name: — → Cedar Labs FZ-LLC · Address changed · Company registered" (Part 1.1).
      const line = t('console.audit.company', { changes: settingsLine(r.before, r.after, t) });
      return text(a.reason) ? `${line} · ${text(a.reason)}` : line;
    }
    case 'settings:prices':
      return pricesLine(b, a, t);
    case 'settings:new_plans': {
      const line = a.on === true ? t('console.audit.plans.on', { count: Number(a.kept_old_price) || 0 }) : t('console.audit.plans.off');
      return [line, text(a.reason)].filter(Boolean).join(' · ');
    }
    case 'settings:plan_prices':
      return planPricesLine(b, a, t);
    case 'settings:lower_country': {
      const country = r.subject ? countryName(r.subject, language) : '—';
      return [t(a.included === true ? 'console.audit.plans.countryOn' : 'console.audit.plans.countryOff', { country }), text(a.reason)].filter(Boolean).join(' · ');
    }
    case 'plan:country': {
      const name = (v: unknown) => (text(v) ? countryName(String(v), language) : '—');
      const line = t(a.whole_salon === true ? 'console.audit.plans.salonCountry' : 'console.audit.plans.priceCountry', { salon, from: name(b.country), to: name(a.country) });
      return [line, text(a.reason)].filter(Boolean).join(' · ');
    }
    case 'settings:tax':
      return taxLine(b, a, t);
    // Salons' sales tax by country (brief B12): "CA-BC: PST 7% → 8% from 2027-01-01 · reason".
    case 'settings:tax_rate': {
      if (typeof a.tax_code !== 'string') return raw(r, t);
      const line = t('console.audit.taxRate', { where: r.subject ?? '—', code: a.tax_code, from: String(b.rate ?? '—'), to: String(a.rate ?? '—'), date: text(a.valid_from) ?? '—' });
      return text(a.reason) ? `${line} · ${text(a.reason)}` : line;
    }
    case 'settings:tax_level': {
      const level = (v: unknown) => t(`console.salesTax.levels.${text(v) ?? 'not_yet'}` as 'console.salesTax.levels.full');
      const line = t('console.audit.taxLevel', { country: r.subject ?? '—', from: level(b.support_level), to: level(a.support_level) });
      return text(a.reason) ? `${line} · ${text(a.reason)}` : line;
    }
    case 'free_period:record': {
      if (!isDate(b.until) || !isDate(a.until)) return raw(r, t);
      const from = b.until.slice(0, 4) === a.until.slice(0, 4) ? day(b.until, 'd MMM') : long(b.until);
      return t('console.audit.freePeriod', { salon, from, to: long(a.until), length: freeLength(a.note, t) });
    }
    case 'access:pilot':
      return isDate(a.free_until) ? t('console.audit.pilot', { salon, date: long(a.free_until) }) : raw(r, t);
    case 'access:extend':
      return isDate(a.free_until) ? t('console.audit.extend', { salon, date: long(a.free_until) }) : raw(r, t);
    case 'access:set_end':
      if (!isDate(a.free_until)) return raw(r, t);
      return isDate(b.free_until)
        ? t('console.audit.setEnd', { salon, from: long(b.free_until), to: long(a.free_until) })
        : t('console.audit.setEndNew', { salon, date: long(a.free_until) });
    case 'access:end_now':
      return t('console.audit.endNow', { salon });
    case 'access:comp':
      return t('console.audit.comp', { salon });
    case 'access:note':
      return text(a.admin_note) ? t('console.audit.note', { salon, note: text(a.admin_note) }) : t('console.audit.noteRemoved', { salon });
    // Bring Your Data (Release 5): the team's work on a salon's file.
    case 'import:open_file':
      return t('console.audit.importOpened', { salon });
    case 'import:done':
      return t('console.audit.importDone', { salon });
    case 'import:returned':
      return t('console.audit.importReturned', { salon });
    case 'pilot_code:create': {
      const values = {
        code: r.subject ?? '—',
        length: t('console.audit.freeDays', { count: Number(a.days) || 0 }),
        uses: t('console.audit.uses', { count: Number(a.max_uses) || 1 }),
      };
      return isDate(a.expires_on) ? t('console.audit.codeMadeUntil', { ...values, date: long(a.expires_on) }) : t('console.audit.codeMade', values);
    }
    case 'pilot_code:disable':
      return t('console.audit.codeOff', { code: r.subject ?? '—' });
    case 'pilot_application:approve':
      return t('console.audit.approved', { salon, code: text(a.code) ?? '—' });
    case 'pilot_application:decline':
      return t('console.audit.declined', { salon });
    case 'account:setup_reminder':
    case 'account:delete':
    case 'account:keep':
    case 'account:kept':
    case 'account:deleted': {
      // Someone with no salon (owner's brief C7): "Layla: setup reminder sent (العربية)", "Layla: account to be deleted on
      // 5 Dec 2026 · Never set up a salon", "Layla: signed in again, the account stays".
      const who = r.subject ?? '—';
      const reason = text(a.reason) ?? text(b.reason) ?? '—';
      if (r.action === 'account:setup_reminder') return t('console.audit.account.setupReminder', { who, language: languageName(text(a.language) ?? 'en') });
      if (r.action === 'account:delete') return t('console.audit.account.delete', { who, reason, date: isDate(a.after) ? long(a.after) : '—' });
      if (r.action === 'account:keep') return t('console.audit.account.keep', { who });
      if (r.action === 'account:deleted') return t('console.audit.account.deleted', { who, reason });
      const because = a.because === 'salon' ? 'keptSalon' : a.because === 'gone' ? 'keptGone' : 'keptSignedIn';
      return t(`console.audit.account.${because}`, { who });
    }
    case 'salon:reopen':
      // "Palm Salon: reopened · The owner paid again" (owner's brief C5), with the paid time given back (2.5).
      return isDate(a.paid_until)
        ? t('console.audit.reopenedPaid', { salon, reason: text(a.reason) ?? '—', date: long(a.paid_until) })
        : t('console.audit.reopened', { salon, reason: text(a.reason) ?? '—' });
    case 'salon:test':
      return t(a.test === true ? 'console.audit.testOn' : 'console.audit.testOff', { salon });
    case 'salon:contact': {
      // "Palm Salon: WhatsApp message to the owner opened, the free period ends 28 Nov 2026" (owner's brief, Part B6);
      // opened, not sent: what happens in WhatsApp is not known here.
      // Written and sent in the Console itself (29 Dec 2026).
      if (a.channel === 'sent') return t('console.audit.contact.sent', { salon });
      if (a.channel !== 'whatsapp' && a.channel !== 'email') return raw(r, t);
      // From a salon's card (C3): about nothing ending.
      if (a.until === undefined && a.ending === undefined) return t(`console.audit.contact.${a.channel}General`, { salon });
      if (!isDate(a.until)) return raw(r, t);
      return t(`console.audit.contact.${a.channel}`, { salon, what: t(a.ending === 'pilot' ? 'console.audit.contact.pilot' : 'console.audit.contact.free'), date: long(a.until) });
    }
    case 'plan_request:decline':
    case 'plan_request:offer': {
      // "Palm Salon: plan request (6 months) declined · message to the owner: …" / "… answered with a pilot until 28 Dec
      // 2026" (owner's brief C4).
      const months = typeof b.months === 'number' ? t('console.plans.months', { count: b.months }) : '—';
      if (r.action === 'plan_request:decline') return t('console.audit.request.declined', { salon, months, message: text(a.message) ?? '—' });
      if (!isDate(a.until)) return raw(r, t);
      return t(a.pilot === true ? 'console.audit.request.pilot' : 'console.audit.request.free', { salon, months, date: long(a.until) });
    }
    case 'payment:mark': {
      // "Asil Trims: payment of USD 42.99 on 12 Oct 2026 marked Test: paid by us to try it" (owner's brief A4).
      const code = text(a.currency);
      const amount = typeof a.amount_minor === 'number' && code && isCurrency(code) ? formatMoney(a.amount_minor, code) : '—';
      const values = { salon, amount, date: isDate(a.paid_on) ? long(a.paid_on) : '—', reason: text(a.reason) ?? '—' };
      if (a.mark === 'test' || a.mark === 'void') return t(`console.audit.paymentMarked.${a.mark}`, values);
      return t('console.audit.paymentCounted', values);
    }
    case 'billing:on': {
      // "Billing switched on with 14 days' notice for 3 salons (until 13 Dec 2026)" / "Billing switched on now: 3 salons
      // stopped" (Part 2.5).
      const salons = t('console.billing.salons', { count: typeof a.salons === 'number' ? a.salons : 0 });
      if (a.way === 'notice') return t('console.audit.billingOnNotice', { salons, date: isDate(a.until) ? long(a.until) : '—' });
      return t('console.audit.billingOnNow', { salons });
    }
    case 'payment:refund':
    case 'payment:dispute': {
      // "Palm Salon: AED 20.00 refunded of the payment of AED 50.00 on 29 Nov 2026 (AED 30.00 left): closed two weeks";
      // "Palm Salon: card payment of USD 19.97 disputed · access until 6 Dec 2026" (Part 2.4).
      const code = text(a.currency);
      const m = (v: unknown) => (typeof v === 'number' && code && isCurrency(code) ? formatMoney(v, code) : '—');
      if (r.action === 'payment:dispute') return t('console.audit.paymentDisputed', { salon, amount: m(a.amount_minor), date: isDate(a.until) ? long(a.until) : '—' });
      const left = typeof a.paid_minor === 'number' && typeof a.refunded_minor === 'number' ? a.paid_minor - a.refunded_minor : null;
      const date = isDate(a.paid_on) ? long(a.paid_on) : '—';
      return t('console.audit.paymentRefunded', { salon, amount: m(a.amount_minor), paid: m(a.paid_minor), date, remaining: m(left), reason: text(a.reason) ?? '—' });
    }
    case 'support:stage': {
      // "Support conversation with Layla, Palm Salon: Waiting for you → Solved (Answered by phone)" (owner's brief,
      // Part E1). The subject is who wrote; a visitor has no salon.
      const stage = (s: unknown) => (STAGES.includes(s as never) ? t(`console.support.stage.${String(s)}`) : '—');
      const values = {
        who: r.subject ?? t('console.support.someone'),
        where: r.salon ?? t('console.support.visitor'),
        from: stage(b.stage),
        to: stage(a.stage),
      };
      const reason = text(a.reason);
      return reason ? t('console.audit.supportStageReason', { ...values, reason }) : t('console.audit.supportStage', values);
    }
    case 'support:whatsapp':
      // "Answered Layla, Palm Salon on WhatsApp" (Part E3): kept in the conversation; WhatsApp then opened with it.
      // Opened with only the greeting (28 Nov, 1.1): "WhatsApp opened to Layla, Palm Salon".
      return t(a.answer === false ? 'console.audit.supportWhatsAppOpened' : 'console.audit.supportWhatsApp', {
        who: r.subject ?? t('console.support.someone'),
        where: r.salon ?? t('console.support.visitor'),
      });
    case 'support:test':
      // "Support conversation with Omar, Cedar Cuts marked as a test · Our own test" (28 Nov, 1.4).
      return t(a.test === true ? 'console.audit.supportTestOn' : 'console.audit.supportTestOff', {
        who: r.subject ?? t('console.support.someone'),
        where: r.salon ?? t('console.support.visitor'),
        reason: text(a.reason) ?? '—',
      });
    case 'support:saved_reply': {
      // Saved replies added, changed (renamed: both names) or removed (Part E3).
      const title = text(a.title) ?? text(b.title) ?? r.subject ?? '—';
      if (r.before === null) return t('console.audit.savedReplyAdded', { title });
      if (a.removed === true) return t('console.audit.savedReplyRemoved', { title });
      return text(b.title) && b.title !== a.title
        ? t('console.audit.savedReplyRenamed', { from: text(b.title), title })
        : t('console.audit.savedReplyChanged', { title });
    }
    default:
      return raw(r, t);
  }
}
