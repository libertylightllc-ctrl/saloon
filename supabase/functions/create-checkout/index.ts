// Pay for the plan by card (owner, 2026-10-20): the app asks for a Creem checkout for N months; the database works
// out the amount (the salon's people now) and records the payment as pending; Creem gives a checkout page to open.
// When Creem says it is paid, creem-webhook extends the plan. The Creem key never leaves the server.
// CREEM_API_BASE (local only) points at the creem-sink stand-in on the local stack.
import { createClient } from 'npm:@supabase/supabase-js@2.109.0';

import {
  API_BASE,
  checkoutBody,
  priceCheckStart,
  productFor,
  type CheckoutStart,
  type ListPrice,
} from '../_shared/creem.ts';
import { localOnly, secret } from '../_shared/env.ts';
import { cors, fail, json } from '../_shared/staff.ts';

const SITE = 'https://www.saloqo.com';

/** Where Creem sends the owner back: the plan screen on saloqo.com (or the local app on the local stack). */
function returnUrl(asked: unknown, requestId: string): string {
  const fallback = `${SITE}/plan`;
  const url = typeof asked === 'string' ? asked : fallback;
  const allowed =
    url.startsWith(`${SITE}/`) ||
    url.startsWith('https://saloqo.com/') ||
    (Boolean(localOnly('CREEM_API_BASE')) && /^http:\/\/localhost:\d+\//.test(url));
  const base = allowed ? url.split('?')[0] : fallback;
  return `${base}?paid=${requestId}`;
}

/** Asks Creem for the checkout page; the answer to give the app when it cannot. */
async function openCheckout(
  start: CheckoutStart,
  successUrl: string,
): Promise<{ id?: string; checkout_url: string } | Response> {
  const product = productFor(start);
  // The local stand-in has the test key only: a stand-in for the live key could be uploaded over the real one.
  const sink = localOnly('CREEM_API_BASE');
  const key = secret(start.mode === 'live' && !sink ? 'CREEM_API_KEY' : 'CREEM_TEST_API_KEY');
  if (!product || !key) return fail('card_unavailable', 503);
  const base = sink ?? API_BASE[start.mode];
  const res = await fetch(`${base}/v1/checkouts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key },
    body: JSON.stringify(checkoutBody(start, product, successUrl)),
  }).catch(() => null);
  const checkout =
    res && res.ok ? ((await res.json()) as { id?: string; checkout_url?: string }) : null;
  if (!checkout?.checkout_url) {
    console.error('creem checkout failed', res?.status, res && (await res.text().catch(() => '')));
    return fail('server_busy', 502);
  }
  return { id: checkout.id, checkout_url: checkout.checkout_url };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth) return fail('not_signed_in', 401);
  const body = (await req.json().catch(() => ({}))) as {
    business_id?: string;
    months?: number;
    plan?: string;
    return_url?: string;
    price_check?: { list?: string; plan?: string; months?: number };
  };

  // As the owner: the database checks the role and works out the amount.
  const asOwner = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  if (body.price_check) {
    // Platform owners only: the database refuses the price lists to anyone else.
    const lists = await asOwner.rpc('admin_plan_lists');
    if (lists.error) {
      const refused = lists.error.message.includes('not_allowed');
      return fail(refused ? 'not_allowed' : 'server_busy', refused ? 403 : 503);
    }
    const prices = ((lists.data as { prices?: ListPrice[] } | null)?.prices ?? []) as ListPrice[];
    const check = priceCheckStart(prices, body.price_check, crypto.randomUUID());
    if (!check) return fail('invalid_amount');
    const opened = await openCheckout(check, `${SITE}/console?tab=settings`);
    if (opened instanceof Response) return opened;
    return json({ checkout_url: opened.checkout_url, amount_minor: check.amount_minor });
  }

  const { data, error } = await asOwner.rpc('card_checkout_start', {
    p_business: body.business_id,
    p_months: body.months,
    ...(body.plan ? { p_plan: body.plan } : {}),
  });
  if (error) {
    const code =
      /card_unavailable|not_allowed|invalid_amount|email_unconfirmed|phone_missing|phone_other_country|plan_change_waiting|too_many_people|old_price_ended|credit_over_price/.exec(
        error.message,
      )?.[0] ?? 'unknown';
    return fail(code, code === 'not_allowed' ? 403 : 400);
  }
  const start = data as CheckoutStart;
  const checkout = await openCheckout(start, returnUrl(body.return_url, start.request_id));
  if (checkout instanceof Response) return checkout;

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  await admin.rpc('card_checkout_opened', {
    p_id: start.request_id,
    p_checkout_id: checkout.id ?? null,
  });
  return json({ checkout_url: checkout.checkout_url, request_id: start.request_id });
});
