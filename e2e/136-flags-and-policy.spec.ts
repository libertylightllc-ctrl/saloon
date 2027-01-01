/**
 * Release 7 C-1: the cancellation policy from the owner's words to the customer's tick, and a customer who is marked
 * "Deposit Required" or "Blocked From Online Booking". The customer is never told that they are blocked.
 */
import type { Page } from '@playwright/test';

import en from '../src/locales/en.json';
import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { ok } from './support/petSalon';
import { openPage, salon7, visitorDetails, type Salon7 } from './support/salon7';
import { customerRules, id, ownerOn, staffOn, tab, text } from './support/ui';

const EN = 'Please cancel at least 24 hours before your visit, so that someone else can have the time.';
const AR = 'يُرجى الإلغاء قبل الموعد بـ 24 ساعة على الأقل.';
const CHANGED = 'Please cancel at least 48 hours before your visit.';

/** The rules as they are, with these changes: the server wants all of them. */
const RULES = { min_notice_min: 30, days_ahead: 30, answer_hours: 12, approve_first: false, waitlist_on: false };

const pick = async (page: Page, s: Salon7, time: string) => {
  await id(page, `booking-service-${s.service}`).click();
  await id(page, `booking-day-${dubaiDate(3)}`).click();
  await id(page, `booking-time-${time}`).click();
};
/** From now on this page books as one that was opened before Release 7 C-1. */
const older = (page: Page) =>
  page.route('**/rpc/public_book', async (route) => {
    const body = route.request().postDataJSON() as { p: Record<string, unknown> };
    expect(body.p.page).toBe(240);
    delete body.p.page;
    await route.continue({ postData: JSON.stringify(body) });
  });
const lastBooking = async (s: Salon7) =>
  ok(await admin.from('appointments').select('id, policy_at, booking_policies(language, words)').eq('branch_id', s.owner.branchId).order('created_at', { ascending: false }).limit(1).single()) as unknown as {
    id: string;
    policy_at: string | null;
    booking_policies: { language: string; words: string } | null;
  };

test('Cancellation Policy: the owner writes it, the customer ticks it, the booking keeps it when the words change', async ({ page, mode, device }) => {
  test.setTimeout(180_000);
  const s = await salon7(mode);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto('/settings/booking-rules');
  await expect(id(page, 'policy-words')).toHaveCount(0);
  await id(page, 'rule-policy').click();
  await id(page, 'booking-rules-save').click();
  await expect(id(page, 'form-error')).toContainText(en.errors.policy_words_required);
  await id(page, 'policy-language-en').click();
  await id(page, 'policy-words').fill(EN);
  await id(page, 'policy-language-ar').click();
  await expect(id(page, 'policy-words')).toHaveValue('');
  await id(page, 'policy-words').fill(AR);
  await id(page, 'booking-rules-save').click();
  await expect(text(page, en.bookingRules.saved)).toBeVisible();

  // Without the tick there is no booking.
  const visitor = await device();
  await openPage(visitor, s);
  await pick(visitor, s, '12:00');
  await visitorDetails(visitor, 'Omar Visitor');
  await expect(id(visitor, 'booking-policy')).toHaveText(EN);
  await expect(id(visitor, 'booking-policy-missing')).toBeVisible();
  await expect(id(visitor, 'booking-submit')).toBeDisabled();
  await id(visitor, 'booking-policy-tick').click();
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'my-booking-policy')).toContainText(EN);
  await expect(id(visitor, 'my-booking-policy')).toContainText('Agreed on');
  const first = await lastBooking(s);
  expect(first.policy_at).not.toBeNull();
  expect(first.booking_policies).toEqual({ language: 'en', words: EN });

  // The words change while someone else is booking: they read the new ones and tick again.
  const second = await device();
  await openPage(second, s);
  await pick(second, s, '14:00');
  await visitorDetails(second, 'Lina Visitor', '+971 50 765 4322');
  await id(second, 'booking-policy-tick').click();
  ok(await s.owner.client.rpc('save_booking_rules', { p_branch: s.owner.branchId, p: { ...RULES, policy_on: true, policy: { en: CHANGED, ar: AR } } }));
  await id(second, 'booking-submit').click();
  await expect(id(second, 'form-error')).toContainText(en.errors.policy_changed);
  await expect(id(second, 'booking-policy')).toHaveText(CHANGED);
  await expect(id(second, 'booking-submit')).toBeDisabled();
  await id(second, 'booking-policy-tick').click();
  await id(second, 'booking-submit').click();
  await expect(id(second, 'my-booking-policy')).toContainText(CHANGED);
  await visitor.reload();
  await expect(id(visitor, 'my-booking-policy')).toContainText(EN);

  // The front desk sees when it was ticked, and the words.
  const desk = await device();
  await staffOn(desk, mode, s.owner.code, s.front.username, s.front.password);
  await tab(desk, 'queue');
  await id(desk, 'queue-day-week').click();
  await id(desk, `queue-more-${first.id}`).click();
  await expect(id(desk, 'visit-policy-when')).toContainText('Agreed on');
  await id(desk, 'visit-policy-read').click();
  await expect(id(desk, 'visit-policy-words')).toHaveText(EN);

  // Switched off: nothing is asked any more; the booking keeps its words.
  ok(await s.owner.client.rpc('save_booking_rules', { p_branch: s.owner.branchId, p: { ...RULES, policy_on: false } }));
  const third = await device();
  await openPage(third, s);
  await pick(third, s, '16:00');
  await expect(id(third, 'booking-policy')).toHaveCount(0);
  await expect(id(third, 'booking-submit')).toBeEnabled();
  await visitor.reload();
  await expect(id(visitor, 'my-booking-policy')).toContainText(EN);
});

test('Booking Flags: a blocked customer is asked to call, the front desk sees the flag but not the reason, and it comes off', async ({ page, mode, device }) => {
  test.setTimeout(180_000);
  const s = await salon7(mode);
  ok(await admin.from('branches').update({ phone: '+97143216540' }).eq('id', s.owner.branchId).select('id'));
  const customer = ok(
    await admin.from('customers').insert({ business_id: s.owner.businessId, name: 'Omar Visitor', phone: '+971507654321', no_show_count: 3 }).select('id').single(),
  )!.id as string;
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto(`/customers/${customer}`);
  await customerRules(page);
  await expect(id(page, 'flag-suggest')).toContainText('3 bookings missed');
  await id(page, 'flag-set-blocked').click();
  await expect(id(page, 'flag-save')).toBeDisabled();
  await id(page, 'flag-reason-missed_visits').click();
  await id(page, 'flag-save').click();
  await expect(id(page, 'flag-card-blocked')).toContainText(en.flags.reasons.missed_visits);
  await expect(id(page, 'flag-suggest')).toHaveCount(0);
  await id(page, 'flag-set-deposit').click();
  await id(page, 'flag-reason-late_cancellation').click();
  await id(page, 'flag-save').click();
  await expect(id(page, 'flag-card-deposit')).toBeVisible();

  const visitor = await device();
  await openPage(visitor, s);
  await pick(visitor, s, '12:00');
  await visitorDetails(visitor, 'Someone Else');
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'form-error')).toContainText(en.errors.please_call);
  await expect(id(visitor, 'booking-please-call')).toBeVisible();
  // Beside the button just pressed, not under the form where nobody sees it (found on live, 28 Dec 2026).
  await expect(id(visitor, 'form-error')).toBeInViewport({ ratio: 1 });
  await expect(visitor.locator('body')).not.toContainText(/blocked|missed/i);
  expect(ok(await admin.from('appointments').select('id').eq('branch_id', s.owner.branchId))).toEqual([]);
  // A page that was open before this release sends no page number: it gets words it already has, never a code.
  await older(visitor);
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'form-error')).toHaveText(en.errors.booking_unavailable);
  await expect(id(visitor, 'booking-please-call')).toHaveCount(0);
  await visitor.unroute('**/rpc/public_book');

  const desk = await device();
  await staffOn(desk, mode, s.owner.code, s.front.username, s.front.password);
  await desk.goto(`/customers/${customer}`);
  await expect(id(desk, 'flag-card-blocked')).toBeVisible();
  await expect(id(desk, 'flag-card-deposit')).toBeVisible();
  await expect(desk.locator('body')).not.toContainText('Three missed visits');
  await expect(id(desk, 'flag-remove-blocked')).toHaveCount(0);
  // The team can still book, and is reminded of the deposit.
  await desk.goto(`/appointment/new?kind=booking&customer=${customer}&customerName=Omar%20Visitor`);
  await expect(id(desk, 'deposit-note')).toBeVisible();

  await id(page, 'flag-remove-blocked').click();
  await expect(id(page, 'flag-card-blocked')).toHaveCount(0);
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'my-booking-status')).toBeVisible();
  const log = ok(await admin.from('audit_log').select('action').eq('business_id', s.owner.businessId).eq('entity_type', 'customer_flag'))!;
  expect(log.map((r) => r.action).sort()).toEqual(['create', 'create', 'delete']);
});

test('A block without a phone number says that it cannot work yet, and works as soon as there is one', async ({ page, mode, device }) => {
  test.setTimeout(180_000);
  const s = await salon7(mode);
  const customer = ok(await admin.from('customers').insert({ business_id: s.owner.businessId, name: 'Omar Visitor' }).select('id').single())!.id as string;
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto(`/customers/${customer}`);
  await customerRules(page);
  await id(page, 'flag-set-deposit').click();
  await expect(id(page, 'flag-reason-other')).toBeVisible();
  await expect(id(page, 'flag-no-number')).toHaveCount(0);
  await id(page, 'flag-reason-late_cancellation').click();
  await id(page, 'flag-save').click();
  await expect(id(page, 'flag-card-deposit')).toBeVisible();
  await id(page, 'flag-set-blocked').click();
  await expect(id(page, 'flag-no-number')).toHaveText(en.flags.noNumber);
  await id(page, 'flag-reason-missed_visits').click();
  await id(page, 'flag-save').click();
  await expect(id(page, 'flag-idle')).toHaveText(en.flags.noNumber);

  const visitor = await device();
  await openPage(visitor, s);
  await pick(visitor, s, '12:00');
  await visitorDetails(visitor, 'Omar Visitor');
  ok(await admin.from('customers').update({ phone: '+971507654321' }).eq('id', customer).select('id'));
  await page.reload();
  await expect(id(page, 'flag-card-blocked')).toBeVisible();
  await expect(id(page, 'flag-idle')).toHaveCount(0);
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'form-error')).toContainText(en.errors.please_call);
});
