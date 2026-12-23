/** A salon with packages, memberships, loyalty and gift cards in use (prepaid clarity, 23 Dec 2026), for its flows. */
import { expect } from '@playwright/test';

import { admin, createOwner, type Owner, type SalonMode } from './api';
import { SERVICE } from './catalog';

export interface PrepaidSalon {
  owner: Owner;
  svc: (typeof SERVICE)[SalonMode & keyof typeof SERVICE];
  serviceId: string;
  /** The customer who holds everything, and the package and membership names. */
  customerId: string;
  packageName: string;
  membershipName: string;
  /** What she has: 9 of 10 sessions, 4 visits, and a point for each AED she paid. */
  points: number;
  /** The sale of the package and the membership, and the visit after it. */
  soldId: string;
  visitId: string;
}

export async function saleOf(owner: Owner, lines: object[], paid: number, more: object = {}) {
  const { data, error } = await owner.client.rpc('create_sale', {
    p: {
      branch_id: owner.branchId,
      client_ref: crypto.randomUUID(),
      lines,
      payments: paid ? [{ method: 'cash', amount_minor: paid }] : [],
      ...more,
    },
  });
  if (error) throw error;
  return data as { sale_id: string; gift_cards?: { code: string; token: string }[] };
}

export async function receiptPath(saleId: string) {
  const { data, error } = await admin.from('sales').select('receipt_token').eq('id', saleId).single();
  if (error) throw error;
  return `/r/${data.receipt_token as string}`;
}

export async function prepaidSalon(
  mode: 'gents' | 'ladies',
  opts: { businessName?: string; receiptLanguage?: string } = {},
): Promise<PrepaidSalon> {
  const owner = await createOwner(mode, { openingCash: 10_000, businessName: opts.businessName });
  if (opts.receiptLanguage) {
    const { error } = await admin
      .from('branches')
      .update({ receipt_language: opts.receiptLanguage })
      .eq('id', owner.branchId);
    if (error) throw error;
  }
  const svc = SERVICE[mode];
  const ok = <T>(r: { data: T; error: unknown }) => {
    expect(r.error).toBeNull();
    return r.data;
  };
  const { data: service } = await admin
    .from('services')
    .select('id')
    .eq('business_id', owner.businessId)
    .eq('name', svc.name)
    .single();
  const serviceId = service!.id as string;
  const { data: customer } = await admin
    .from('customers')
    .insert({ business_id: owner.businessId, name: 'Rania Karim', phone: '+971 50 765 4321' })
    .select('id')
    .single();
  const customerId = customer!.id as string;
  const packageName = `Ten ${svc.name}s`;
  const membershipName = `${svc.name} Club`;
  const terms = 'Not refundable after 7 days.';
  const packageId = ok(
    await owner.client.rpc('save_package', {
      p: {
        business_id: owner.businessId,
        name: packageName,
        price_minor: svc.price * 8,
        valid_months: 6,
        shareable: true,
        all_branches: true,
        terms,
        items: [{ service_id: serviceId, sessions: 10 }],
      },
    }),
  );
  const membershipId = ok(
    await owner.client.rpc('save_membership', {
      p: {
        business_id: owner.businessId,
        name: membershipName,
        monthly_price_minor: 24_900,
        benefit: 'visits',
        visits_per_month: 4,
        service_ids: [serviceId],
        all_branches: true,
      },
    }),
  );
  ok(
    await owner.client.rpc('save_loyalty', {
      p: {
        business_id: owner.businessId,
        stamps_on: false,
        points_on: true,
        points_per_unit: 1,
        points_reward_points: 100,
        points_reward_minor: 1000,
        points_min: 100,
        all_branches: true,
      },
    }),
  );
  const cut = { kind: 'service', service_id: serviceId, qty: 1 };
  await saleOf(owner, Array(12).fill(cut), svc.price * 12, { customer_id: customerId });
  const { sale_id: soldId } = await saleOf(
    owner,
    [
      { kind: 'package', package_id: packageId, qty: 1 },
      { kind: 'membership', membership_id: membershipId, qty: 1 },
    ],
    svc.price * 8 + 24_900,
    { customer_id: customerId },
  );
  const { data: item } = await admin
    .from('customer_package_items')
    .select('id, customer_packages!inner(customer_id)')
    .eq('customer_packages.customer_id', customerId)
    .single();
  const { sale_id: visitId } = await saleOf(
    owner,
    [{ kind: 'package_use', customer_package_item_id: item!.id }],
    0,
    { customer_id: customerId },
  );
  const balances = ok(
    await owner.client.rpc('customer_balances', { p_branch: owner.branchId, p_customer: customerId }),
  ) as { loyalty: { points: number } };
  return { owner, svc, serviceId, customerId, packageName, membershipName, points: balances.loyalty.points, soldId, visitId };
}
