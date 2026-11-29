/**
 * Refunds and disputed card payments (still-open brief of 29 Nov 2026, Part 2.4). The platform owner records part of a
 * bank transfer back, with a reason: the payment stays, says what was refunded and what is left, never more than that,
 * and is in Changes; the owner's invoice lists the refund. A card payment Creem says is disputed (its signed
 * dispute.created) leaves the salon 7 more days: the owner sees "Payment failed · access until <date>" on Home and in
 * Plan & billing, and is emailed. The webhook runs from this repository's functions (GitHub's run; the local stack may
 * serve another copy).
 */
import { createHmac, randomUUID } from 'crypto';

import { admin, createOwner, dubaiDate, makePlatformAdmin, userClient } from './support/api';
import { SUPABASE_URL } from './support/env';
import { expect, test } from './support/fixtures';
import { id, ownerOn, printedText } from './support/ui';

/** The local signing secret the webhook accepts on the local stack only (supabase/config.toml). */
const LOCAL_SECRET = 'local-creem-webhook';
const send = (body: string) =>
  fetch(`${SUPABASE_URL}/functions/v1/creem-webhook`, {
    method: 'POST',
    headers: { 'creem-signature': createHmac('sha256', LOCAL_SECRET).update(body).digest('hex'), 'content-type': 'application/json' },
    body,
  });
const plain = (s: string) => s.replace(/[⁦-⁩ ]/g, (c) => (c === ' ' ? ' ' : ''));

test('part of a bank transfer refunded with a reason: the payment stays, the invoice lists the refund', async ({ page, mode, device }) => {
  const owner = await createOwner(mode, { plan: false });
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const office = await userClient(platform.email, platform.password);
  const { error } = await office.rpc('admin_activate', {
    p_business: owner.businessId,
    p_months: 1,
    p_amount_minor: 5000,
    p_note: 'Bank transfer ref 9001',
    p_method: 'bank',
  });
  expect(error).toBeNull();
  const reason = `Closed for two weeks (${owner.code})`;

  // Console → Overview → this month's payments → the payment: AED 20.00 back.
  const desk = await device();
  await ownerOn(desk, mode, platform.email, platform.password);
  await desk.goto('/console');
  await id(desk, 'console-plan-income-month').click();
  const payment = id(desk, `console-payment-${owner.code}-5000`);
  await payment.click();
  await expect(id(desk, 'console-payment-refund-amount')).toHaveValue('50.00');
  await id(desk, 'console-payment-refund-amount').fill('20.00');
  await id(desk, 'console-payment-reason').fill(reason);
  await id(desk, 'console-payment-refund').click();
  await expect(payment).toContainText(/Refunded AED.20\.00 · AED.30\.00 left/);
  await expect(payment).toContainText('Part refunded');

  // Not more than is left: the server says no too.
  await payment.click();
  await expect(id(desk, 'console-payment-refund-amount')).toHaveValue('30.00');
  await id(desk, 'console-payment-refund-amount').fill('30.01');
  await id(desk, 'console-payment-reason').fill('The rest of it');
  await expect(id(desk, 'console-payment-refund')).toBeDisabled();
  const { data: events } = await admin.from('plan_events').select('id').eq('business_id', owner.businessId).eq('kind', 'activate');
  const tooMuch = await office.rpc('admin_record_refund', { p_event: events![0]!.id, p_amount_minor: 3001, p_reason: 'The rest of it' });
  expect(tooMuch.error?.message).toBe('invalid_amount');

  // In Changes, with the reason.
  await desk.goto('/console');
  await id(desk, 'console-tab-audit').click();
  await expect(desk.locator('[data-testid="audit-payment:refund"]').filter({ hasText: reason })).toContainText(
    /AED.20\.00 refunded of the payment of AED.50\.00 on .* \(AED.30\.00 left\)/,
  );

  // The owner's invoice lists it.
  const { data: rows } = await admin.from('plan_invoices').select('number').eq('business_id', owner.businessId);
  const number = rows![0]!.number as string;
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/plan');
  await id(page, `invoice-download-${number}`).click();
  await expect.poll(async () => plain(await printedText(page))).toContain(number);
  const pdf = plain(await printedText(page));
  expect(pdf).toMatch(/Total paid\s+AED 50\.00/);
  expect(pdf).toMatch(/Refunded on .*\s+− AED 20\.00/);
  expect(pdf).toMatch(/Paid after refunds\s+AED 30\.00/);
});

test('a disputed card payment: 7 more days, shown to the owner, and an email', async ({ page, mode }) => {
  const owner = await createOwner(mode, { plan: false });
  const request = randomUUID();
  const { error } = await admin
    .from('card_payments')
    .insert({ id: request, business_id: owner.businessId, mode: 'test', months: 1, amount_minor: 1997, currency: 'USD' });
  if (error) throw error;
  const order = `ord_${request.slice(0, 8)}`;
  const checkout = `ch_${request.slice(0, 8)}`;
  const paid = JSON.stringify({
    eventType: 'checkout.completed',
    object: { id: checkout, request_id: request, metadata: { request_id: request }, order: { id: order, amount_paid: 1997, currency: 'USD' }, mode: 'test' },
  });
  expect(await (await send(paid)).json()).toMatchObject({ result: 'paid' });

  // Creem: the payment is disputed.
  const dispute = JSON.stringify({ eventType: 'dispute.created', object: { id: `dp_${request.slice(0, 8)}`, order: { id: order }, checkout: { id: checkout } } });
  const answer = await send(dispute);
  expect(answer.status).toBe(200);
  expect(await answer.json()).toMatchObject({ result: 'grace', until: dubaiDate(7) });
  expect(await (await send(dispute)).json()).toMatchObject({ result: 'duplicate' });

  // Home and Plan & billing say until when.
  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'plan-grace')).toContainText('Payment failed · access until');
  await page.goto('/plan');
  await expect(id(page, 'plan-status-line')).toContainText('Payment failed · access until');

  // plan-alert took the owner's email.
  await expect
    .poll(
      async () => {
        const { data } = await admin.from('owner_emails').select('claimed_at').eq('business_id', owner.businessId).eq('kind', 'payment_failed');
        return (data ?? []).filter((e) => e.claimed_at).length;
      },
      { timeout: 30_000 },
    )
    .toBe(1);
});
