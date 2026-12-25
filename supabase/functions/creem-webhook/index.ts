// Creem tells us about payments (2026-10-20): checkout.completed extends the plan, refund.created marks the payment
// refunded and records the refund against the plan payment, once per refund (console Part 2.4), and dispute.created
// leaves the salon 7 more days and tells its owners (Creem has no "payment failed" notice for a one-off payment: it is
// paid at checkout or not at all). Every request must carry a valid creem-signature (HMAC-SHA256 of the
// raw body with the webhook secret; test and live each have their own); anything else gets 401 and changes nothing.
// Creem retries for up to a day: the database makes the same event harmless the second time.
import { createClient } from 'npm:@supabase/supabase-js@2.109.0';

import { monthsOfProduct, salonCodeField, sameHex, signature } from '../_shared/creem.ts';
import { localOnly, secret } from '../_shared/env.ts';
import { logHealth } from '../_shared/health.ts';
import { refusedRequest } from '../_shared/refused.ts';
import { json } from '../_shared/staff.ts';

interface Event {
  id?: string;
  eventType?: string;
  object?: Record<string, unknown> & {
    id?: string;
    request_id?: string;
    metadata?: Record<string, string>;
    mode?: string;
    order?: {
      id?: string;
      amount?: number;
      amount_paid?: number;
      amount_due?: number;
      tax_amount?: number;
      currency?: string;
      product?: string;
      transaction?: string;
      // Only when the customer paid in their own currency: what they were charged.
      fx_currency?: string;
      fx_amount_paid?: number;
    };
    product?: { id?: string };
    customer?: { email?: string; country?: string };
    custom_fields?: unknown;
    checkout?: { id?: string; request_id?: string; metadata?: Record<string, string> };
    refund_amount?: number;
    refund_currency?: string;
  };
}

/** What the customer was charged in their own currency, if it was not the payment's. */
function charged(order: NonNullable<Event['object']>['order']) {
  const own = order?.fx_currency && order.fx_amount_paid != null;
  return {
    charged_minor: own ? order.fx_amount_paid : null,
    charged_currency: own ? order.fx_currency : null,
  };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const raw = await req.text();
  const given = (req.headers.get('creem-signature') ?? '').trim().toLowerCase();
  const secrets = [
    secret('CREEM_WEBHOOK_SECRET'),
    secret('CREEM_TEST_WEBHOOK_SECRET'),
    localOnly('CREEM_WEBHOOK_SECRET_LOCAL'),
  ].filter((s): s is string => Boolean(s));
  let valid = false;
  for (const s of secrets) if (given && sameHex(given, await signature(raw, s))) valid = true;
  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  // Every notice is written to the console's System health (B10), refused ones too.
  if (!valid) {
    const r = refusedRequest(given, req.headers.get('user-agent'), raw);
    await logHealth(admin, 'card_webhook', false, r.detail, r);
    return json({ error: 'bad signature' }, 401);
  }

  const event = JSON.parse(raw) as Event;
  const o = event.object ?? {};
  const mode = o.mode === 'prod' || o.mode === 'live' ? 'live' : 'test';
  // "checkout.completed (live)"; a notice without a mode (a refund) is not guessed at.
  const what = `${event.eventType ?? 'unknown'}${o.mode ? ` (${mode})` : ''}`;

  if (event.eventType === 'checkout.completed') {
    const { data, error } = await admin.rpc('card_payment_completed', {
      p: {
        request_id: o.metadata?.request_id ?? o.request_id ?? null,
        checkout_id: o.id ?? null,
        order_id: o.order?.id ?? null,
        months: monthsOfProduct(o.product?.id ?? o.order?.product),
        salon_code: o.metadata?.salon_code ?? salonCodeField(o.custom_fields),
        mode,
        // What Creem really received (after any discount, with any tax); the order's amount is before the discount.
        paid_minor: o.order?.amount_paid ?? o.order?.amount_due ?? o.order?.amount ?? null,
        paid_currency: o.order?.currency ?? null,
        email: o.customer?.email ?? null,
        // For the Payments and Tax page: the tax Creem added, where the customer is, and Creem's own number.
        tax_minor: o.order?.tax_amount ?? null,
        customer_country: o.customer?.country ?? null,
        transaction_id: o.order?.transaction ?? null,
        ...charged(o.order),
      },
    });
    // A database failure is answered 500, so Creem tries again later.
    await logHealth(admin, 'card_webhook', !error, error ? `${what}: ${error.message}` : what);
    if (error) return json({ error: error.message }, 500);
    return json(data);
  }
  if (event.eventType === 'refund.created') {
    const { data, error } = await admin.rpc('card_payment_refunded', {
      p: {
        request_id: o.checkout?.metadata?.request_id ?? o.checkout?.request_id ?? null,
        checkout_id: o.checkout?.id ?? null,
        order_id: o.order?.id ?? null,
        refund_id: o.id ?? null,
        refund_minor: o.refund_amount ?? null,
        refund_currency: o.refund_currency ?? null,
        // The refund is in the currency the customer paid in; the database takes its share of the payment.
        ...charged(o.order),
      },
    });
    await logHealth(admin, 'card_webhook', !error, error ? `${what}: ${error.message}` : what);
    if (error) return json({ error: error.message }, 500);
    return json(data);
  }
  if (event.eventType === 'dispute.created') {
    const { data, error } = await admin.rpc('card_payment_disputed', {
      p: {
        request_id: o.checkout?.metadata?.request_id ?? o.checkout?.request_id ?? null,
        checkout_id: o.checkout?.id ?? null,
        order_id: o.order?.id ?? null,
      },
    });
    await logHealth(admin, 'card_webhook', !error, error ? `${what}: ${error.message}` : what);
    if (error) return json({ error: error.message }, 500);
    return json(data);
  }
  await logHealth(admin, 'card_webhook', true, `${what}: not used`);
  return json({ ignored: event.eventType ?? null });
});
