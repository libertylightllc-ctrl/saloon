/**
 * Settings → Packages, Memberships and Loyalty made professional (Release 3.1, Arafath's brief of 20 Dec 2026, parts B,
 * C, D and H 31): lists like Services with Active and Stopped Selling; an empty state with an example and a big button;
 * the form with one service picker, a live summary, validity buttons, Cancel and Save fixed at the bottom and the reason
 * Save is off; Duplicate saved only with Save (choice 8); a delete sheet of its own whose sentence follows who holds it
 * now; Sell Again; the membership rules loaded back on Edit; the points rule in the salon's own numbers with its live
 * example; number fields that refuse what they can't take and say why, never changing it.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { id, ownerOn, tab, text } from './support/ui';

async function openSetting(page: Page, row: 'packages' | 'memberships' | 'loyalty') {
  await tab(page, 'more');
  await id(page, `more-${row}`).click();
}

/** "AED 250.00" as the app writes it (the space is a no-break space; Playwright reads both as a space). */
const aed = (minor: number) => `AED ${(minor / 100).toFixed(2)}`;

async function serviceId(owner: Owner, name: string) {
  const { data } = await admin
    .from('services')
    .select('id')
    .eq('business_id', owner.businessId)
    .eq('name', name)
    .single();
  return data!.id as string;
}

test('packages: the first one from the empty state, its summary and validity, a copy not saved, deleted completely', async ({
  page,
  mode,
}) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const name = `Ten ${svc.name}s ${uid().slice(-4)}`;
  await ownerOn(page, mode, owner.email, owner.password);
  await openSetting(page, 'packages');

  // Nothing on sale yet: an example for the salon's type (owner, 20 Dec 2026) and a big button.
  const example = mode === 'gents' ? '5 haircuts' : '10 blow-dries';
  await expect(
    text(page, `Sell sessions upfront at a better price, for example ${example}.`),
  ).toBeVisible();
  await id(page, 'package-create-first').click();

  // Save is off and says why: the first thing missing.
  await expect(id(page, 'package-save')).toHaveAttribute('aria-disabled', 'true');
  await expect(id(page, 'package-why')).toHaveText('Add a name');
  await id(page, 'package-name').fill(name);
  await expect(id(page, 'package-why')).toHaveText('Choose at least one service');

  // The picker: search, "No service matches", a tick gives 10 sessions on top with a stepper.
  await id(page, 'package-service-search').fill('zzqq');
  await expect(id(page, 'package-no-match')).toHaveText('No service matches “zzqq”.');
  await id(page, 'package-service-search').fill(svc.name);
  await id(page, `package-service-${svc.name}`).click();
  await expect(id(page, `package-sessions-${svc.name}`)).toContainText('10');
  await expect(id(page, 'package-why')).toHaveText('Add a price');

  // The live summary: 10 sessions at the normal price against AED 200.
  await id(page, 'package-price').fill('200');
  const value = 10 * svc.price;
  const saves = Math.round(((value - 20_000) * 100) / value);
  await expect(id(page, 'package-summary')).toContainText(
    `Normal value ${aed(value)} · You charge ${aed(20_000)} · Customer saves ${saves}% · ${aed(2_000)} per session`,
  );

  // Validity: 6 months, then Custom; the months field refuses what it can't take and keeps it as typed.
  await id(page, 'package-validity-6').click();
  await id(page, 'package-validity-custom').click();
  await expect(id(page, 'package-validity-months')).toHaveValue('6');
  await id(page, 'package-validity-months').fill('75');
  await expect(text(page, 'Enter a number from 1 to 60')).toBeVisible();
  await expect(id(page, 'package-save')).toHaveAttribute('aria-disabled', 'true');
  await id(page, 'package-validity-months').fill('0.5');
  await expect(id(page, 'package-validity-months')).toHaveValue('0.5');
  await expect(text(page, 'Whole numbers only, for example 1')).toBeVisible();
  await id(page, 'package-validity-months').fill('9');
  await id(page, 'package-save').click();

  // The card: what it includes, validity, counts; Edit, Delete and More Actions.
  const card = id(page, `package-row-${name}`);
  await expect(card).toContainText(`${svc.name} × 10`);
  await expect(card).toContainText('Valid 9 months');
  await expect(id(page, `package-counts-${name}`)).toHaveText('0 active · 0 sold');

  // Duplicate opens the form filled in as "Name (Copy)"; Cancel saves nothing.
  await id(page, `package-more-${name}`).click();
  await id(page, 'package-duplicate').click();
  await expect(id(page, 'package-name')).toHaveValue(`${name} (Copy)`);
  await expect(id(page, `package-sessions-${svc.name}`)).toContainText('10');
  await id(page, 'package-cancel').click();
  await expect(card).toBeVisible();
  await expect(id(page, `package-row-${name} (Copy)`)).toHaveCount(0);
  const { count } = await admin
    .from('packages')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', owner.businessId);
  expect(count).toBe(1);

  // Delete: a sheet of its own; never sold, so it is deleted completely and Stopped Selling stays empty.
  await id(page, `package-delete-${name}`).click();
  await expect(text(page, 'Delete Package', true)).toBeVisible();
  await expect(id(page, 'package-delete-text')).toHaveText(
    'Nobody has bought this package. It will be deleted completely.',
  );
  await expect(id(page, 'package-delete-confirm')).toHaveText('Delete');
  await id(page, 'package-delete-confirm').click();
  await expect(card).toHaveCount(0);
  await id(page, 'package-tab-stopped').click();
  await expect(id(page, 'package-empty-stopped')).toBeVisible();
  await expect
    .poll(
      async () =>
        (await admin.from('packages').select('id').eq('business_id', owner.businessId)).data
          ?.length,
    )
    .toBe(0);
});

test('a package a customer holds: the delete sheet says so, it moves to Stopped Selling and is sold again', async ({
  page,
  mode,
}) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const name = `Five ${svc.name}s`;
  const price = 5 * svc.price;
  const { data: pkg, error } = await owner.client.rpc('save_package', {
    p: {
      business_id: owner.businessId,
      name,
      price_minor: price,
      valid_months: 3,
      shareable: false,
      all_branches: true,
      branch_ids: [],
      items: [{ service_id: await serviceId(owner, svc.name), sessions: 5 }],
    },
  });
  if (error) throw error;
  const { data: customer } = await admin
    .from('customers')
    .insert({
      business_id: owner.businessId,
      name: `Huda ${uid().slice(-4)}`,
      phone: '+971 50 765 4321',
    })
    .select('id')
    .single();
  const { error: saleError } = await owner.client.rpc('create_sale', {
    p: {
      branch_id: owner.branchId,
      client_ref: crypto.randomUUID(),
      customer_id: customer!.id,
      lines: [{ kind: 'package', package_id: pkg, qty: 1 }],
      payments: [{ method: 'cash', amount_minor: price }],
    },
  });
  if (saleError) throw saleError;
  await ownerOn(page, mode, owner.email, owner.password);
  await openSetting(page, 'packages');

  await expect(id(page, `package-counts-${name}`)).toHaveText('1 active · 1 sold');
  await id(page, `package-delete-${name}`).click();
  await expect(id(page, 'package-delete-text')).toHaveText(
    '1 customer holds this package now. It stops selling and moves to Stopped Selling; their sessions keep working until they end.',
  );
  await expect(id(page, 'package-delete-confirm')).toHaveText('Stop Selling');
  await id(page, 'package-delete-confirm').click();
  await expect(id(page, `package-row-${name}`)).toHaveCount(0);
  await expect
    .poll(
      async () =>
        (
          await admin
            .from('packages')
            .select('status')
            .eq('id', pkg as string)
            .single()
        ).data?.status,
    )
    .toBe('deleted');

  // Stopped Selling: Sell Again puts it back on sale.
  await id(page, 'package-tab-stopped').click();
  await id(page, `package-sell-again-${name}`).click();
  await expect(id(page, `package-row-${name}`)).toHaveCount(0);
  await id(page, 'package-tab-active').click();
  await expect(id(page, `package-row-${name}`)).toBeVisible();
  await expect
    .poll(
      async () =>
        (
          await admin
            .from('packages')
            .select('status')
            .eq('id', pkg as string)
            .single()
        ).data?.status,
    )
    .toBe('active');
});

test('a membership: summaries for each benefit, the rules refused until right, saved and loaded back on Edit', async ({
  page,
  mode,
}) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const name = 'Monthly Care';
  await ownerOn(page, mode, owner.email, owner.password);
  await openSetting(page, 'memberships');

  // Each look's own example (owner, 20 Dec 2026).
  const example = mode === 'gents' ? '4 haircuts' : '4 blow-dries';
  await expect(
    text(
      page,
      `Charge a monthly fee for set visits or a discount, for example ${example} a month.`,
    ),
  ).toBeVisible();
  await id(page, 'membership-new').click();
  await id(page, 'membership-name').fill(name);
  await id(page, `membership-service-${svc.name}`).click();
  await expect(id(page, `membership-chosen-${svc.name}`)).toBeVisible();
  await id(page, 'membership-price').fill('300');

  // 4 visits a month, valued at the first service's price.
  await expect(id(page, 'membership-summary')).toContainText(
    `4 visits worth ${aed(svc.price)} each; normal price ${aed(4 * svc.price)}`,
  );

  // 20% off: what the service costs with it.
  await id(page, 'membership-benefit-percent_off').click();
  await id(page, 'membership-percent').fill('20');
  await expect(id(page, 'membership-summary')).toContainText(
    `A ${aed(svc.price)} ${svc.name} costs ${aed((svc.price * 4) / 5)}`,
  );

  // Unlimited, with the rules: visits a day starts at 1 and refuses 1.5.
  await id(page, 'membership-benefit-unlimited').click();
  await id(page, 'membership-visit-value').fill('50');
  await expect(id(page, 'membership-daily-limit')).toHaveValue('1');
  await id(page, 'membership-daily-limit').fill('1.5');
  await expect(text(page, 'Whole numbers only, for example 2')).toBeVisible();
  await expect(id(page, 'membership-save')).toHaveAttribute('aria-disabled', 'true');
  await id(page, 'membership-daily-limit').fill('2');
  await id(page, 'membership-joining-fee').fill('100');
  await id(page, 'membership-min-months').fill('1');
  await expect(text(page, 'Enter a number from 2 to 36')).toBeVisible();
  await expect(id(page, 'membership-save')).toHaveAttribute('aria-disabled', 'true');
  await id(page, 'membership-min-months').fill('3');
  await id(page, 'membership-max-pause').fill('30');
  await id(page, 'membership-terms').fill('Not shared · one visit a day');
  await id(page, 'membership-save').click();

  await expect(id(page, `membership-row-${name}`)).toContainText(`Unlimited ${svc.name}`);
  const { data: saved } = await admin
    .from('memberships')
    .select('benefit, daily_limit, joining_fee_minor, min_months, max_pause_days, terms')
    .eq('business_id', owner.businessId)
    .single();
  expect(saved).toMatchObject({
    benefit: 'unlimited',
    daily_limit: 2,
    joining_fee_minor: 10_000,
    min_months: 3,
    max_pause_days: 30,
    terms: 'Not shared · one visit a day',
  });

  // Edit loads the rules back.
  await id(page, `membership-edit-${name}`).click();
  await expect(id(page, 'membership-daily-limit')).toHaveValue('2');
  await expect(id(page, 'membership-joining-fee')).toHaveValue('100.00');
  await expect(id(page, 'membership-min-months')).toHaveValue('3');
  await expect(id(page, 'membership-max-pause')).toHaveValue('30');
  await expect(id(page, 'membership-terms')).toHaveValue('Not shared · one visit a day');
  await id(page, 'membership-cancel').click();
  await expect(id(page, `membership-row-${name}`)).toBeVisible();
});

test('loyalty: a line under each type, the points rule in the salon’s own numbers with its example, 0.8 refused', async ({
  page,
  mode,
}) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await openSetting(page, 'loyalty');

  await expect(
    text(page, 'Points for money spent; customers swap them for money off.'),
  ).toBeVisible();
  await expect(text(page, 'No stamps or points are given.')).toBeVisible();

  // Points: "0.8" stays as typed, the field says why, Save is off.
  await id(page, 'loyalty-kind-points').click();
  await id(page, 'loyalty-points-earn').fill('0.8');
  await expect(id(page, 'loyalty-points-earn')).toHaveValue('0.8');
  await expect(text(page, 'Whole numbers only, for example 1')).toBeVisible();
  await expect(id(page, 'loyalty-save')).toHaveAttribute('aria-disabled', 'true');

  // Earn 200 points for every AED 200; 100 points = AED 10 off (the defaults).
  await id(page, 'loyalty-points-every').fill('200');
  await id(page, 'loyalty-points-earn').fill('300000');
  await expect(text(page, 'Enter a number from 1 to 200000')).toBeVisible();
  // One point is "1 point" (word check 7).
  await id(page, 'loyalty-points-earn').fill('1');
  await expect(id(page, 'loyalty-earn-rule')).toHaveText('Earn 1 point for every AED 200.00 spent');
  await id(page, 'loyalty-points-earn').fill('200');
  await expect(id(page, 'loyalty-earn-rule')).toHaveText(
    'Earn 200 points for every AED 200.00 spent',
  );
  await expect(id(page, 'loyalty-reward-rule')).toHaveText('100 points = AED 10.00 off');
  await expect(id(page, 'loyalty-example')).toHaveText(
    'A visit of AED 200.00 earns 200 points = AED 20.00 back (10%)',
  );
  await id(page, 'loyalty-save').click();
  await expect(text(page, 'Saved')).toBeVisible();
  await expect
    .poll(
      async () =>
        (
          await admin
            .from('loyalty_settings')
            .select('points_on, points_earn, points_earn_minor')
            .eq('business_id', owner.businessId)
            .single()
        ).data,
    )
    .toEqual({ points_on: true, points_earn: 200, points_earn_minor: 20_000 });

  // Both: the stamp card's preview, the free-service sentence, and Save says a service is needed.
  await id(page, 'loyalty-kind-both').click();
  await id(page, 'loyalty-stamps-needed').fill('5');
  await expect(id(page, 'loyalty-preview-stamps')).toContainText('Buy 5, the next one is free');
  await expect(
    text(page, 'The next counted service is free (up to its normal price).'),
  ).toBeVisible();
  await expect(id(page, 'loyalty-why')).toHaveText('Choose at least one service');
  await id(page, `loyalty-stamp-service-${svc.name}`).click();
  await id(page, 'loyalty-save').click();
  await expect(text(page, 'Saved').first()).toBeVisible();
  await expect
    .poll(
      async () =>
        (
          await admin
            .from('loyalty_settings')
            .select('stamps_on, stamps_needed')
            .eq('business_id', owner.businessId)
            .single()
        ).data,
    )
    .toEqual({ stamps_on: true, stamps_needed: 5 });
});
