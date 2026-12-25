/**
 * A Pet Grooming salon with a bather and a groomer (Release 6B): Full Groom is AED 200 and 90 minutes for a large pet
 * (AED 100 and 60 for a small one), 40% of both the bath's: 35 + 55 minutes, AED 80 + 120. Bina baths (10%), Sami grooms
 * (20%). The customer is Rania Haddad with Max (large) and Bella (small).
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, employeeOf, type Owner, type StaffLogin } from './api';
import { expect } from './fixtures';
import { PIN, north } from './home';
import { id } from './ui';

export interface PetSalon {
  owner: Owner;
  bather: StaffLogin;
  groomer: StaffLogin;
  batherId: string;
  groomerId: string;
  groomId: string;
  nailId: string;
  customerId: string;
  max: string;
  bella: string;
}

export const ok = <T>(r: { data: T; error: unknown }) => {
  expect(r.error).toBeNull();
  return r.data;
};

export async function petSalon(opts: { shared?: boolean; openingCash?: number } = {}): Promise<PetSalon> {
  const owner = await createOwner('pets', { openingCash: opts.openingCash });
  const bather = await createStaff(owner, 'staff', { name: 'Bina', commissionBps: 1_000 });
  const groomer = await createStaff(owner, 'staff', { name: 'Sami', commissionBps: 2_000 });
  const [batherId, groomerId] = await Promise.all([employeeOf(bather.memberId), employeeOf(groomer.memberId)]);
  // The team sees its clients' numbers, for the On My Way message.
  const now = ok(await admin.from('branches').select('settings').eq('id', owner.branchId).single());
  ok(await admin.from('branches').update({ settings: { ...(now!.settings as object), staff_see_phones: true } }).eq('id', owner.branchId).select('id').single());
  ok(await admin.from('employees').update({ role_title: 'bather' }).eq('id', batherId).select('id').single());
  ok(await admin.from('employees').update({ active: false }).eq('business_id', owner.businessId).not('id', 'in', `(${batherId},${groomerId})`).select('id'));
  const services = ok(await admin.from('services').select('id, name').eq('business_id', owner.businessId))!;
  const of = (name: string) => services.find((s) => s.name === name)!.id as string;
  const groomId = of('Full Groom');
  const nailId = of('Nail Trim');
  ok(await admin.from('services').update({ buffer_min: 0 }).in('id', [groomId, nailId]).select('id'));
  const part = opts.shared === false ? null : 4_000;
  ok(
    await admin
      .from('services')
      .update({ price_minor: 20_000, duration_min: 90, bath_time_bps: part, bath_price_bps: part })
      .eq('id', groomId)
      .select('id')
      .single(),
  );
  ok(
    await owner.client.rpc('save_size_prices', {
      p: {
        service_id: groomId,
        sizes: [
          { size: 'small', price_minor: 10_000, duration_min: 60 },
          { size: 'large', price_minor: 20_000, duration_min: 90 },
        ],
      },
    }),
  );
  // Nothing to say about vaccinations here: they have their own tests.
  ok(await owner.client.rpc('save_pet_settings', { p: { business_id: owner.businessId, vaccinations_chosen: true, required_dog: [], required_cat: [] } }));
  const customer = ok(
    await admin.from('customers').insert({ business_id: owner.businessId, name: 'Rania Haddad', phone: '+971501118001' }).select('id').single(),
  );
  const customerId = customer!.id as string;
  const pet = async (name: string, size: string) =>
    ok(await owner.client.rpc('save_pet', { p: { customer_id: customerId, name, kind: 'dog', size, coat: 'short' } })) as string;
  return { owner, bather, groomer, batherId, groomerId, groomId, nailId, customerId, max: await pet('Max', 'large'), bella: await pet('Bella', 'small') };
}

/** A visit of Max (and Bella), made as the front desk's screen does. Returns the visits' ids. */
export async function visit(
  s: PetSalon,
  p: { pets?: { pet_id: string; employee_id?: string; bather_id?: string; one_person?: boolean }[]; at?: string; kind?: 'booking' | 'walk_in' } = {},
): Promise<string[]> {
  const pets = p.pets ?? [{ pet_id: s.max, employee_id: s.groomerId, bather_id: s.batherId }];
  const data = ok(
    await s.owner.client.rpc('save_group_booking', {
      p: {
        branch_id: s.owner.branchId,
        kind: p.kind ?? 'walk_in',
        customer_id: s.customerId,
        how: 'after',
        ...(p.at ? { scheduled_at: p.at } : {}),
        pets: pets.map((x) => ({ service_ids: [s.groomId], ...x })),
      },
    }),
  );
  return (data as { ids: string[] }).ids;
}

/** Half an hour from now, still today in Dubai. */
export const soon = () => new Date(Math.min(Date.now() + 30 * 60_000, Date.parse(`${dubaiDate(0)}T23:59:00+04:00`))).toISOString();

/** A finished visit `days` ago, written straight into the test database. */
export async function pastVisit(s: PetSalon, petId: string, days: number) {
  const day = dubaiDate(-days);
  ok(
    await admin
      .from('appointments')
      .insert({
        business_id: s.owner.businessId,
        branch_id: s.owner.branchId,
        customer_id: s.customerId,
        customer_name: 'Rania Haddad',
        employee_id: s.groomerId,
        pet_id: petId,
        status: 'completed',
        source: 'phone',
        scheduled_at: `${day}T10:00:00+04:00`,
        duration_min: 60,
        business_date: day,
      })
      .select('id')
      .single(),
  );
}

export async function peopleOf(visitId: string) {
  const { data } = await admin.from('appointments').select('employee_id, bather_id, bath_min, duration_min, status').eq('id', visitId).single();
  return data!;
}

/** Home Service on: AED 30 within 10 km, Full Groom also at home (a large pet AED 250 and 100 minutes there). */
export async function withVan(s: PetSalon): Promise<{ addressId: string; slug: string }> {
  ok(await s.owner.client.rpc('save_home_service', { p_branch: s.owner.branchId, p: { home_service: true, ...PIN, travel_min: 30, staff_home_pay: true } }));
  ok(
    await s.owner.client.rpc('save_area', {
      p: { branch_id: s.owner.branchId, name: 'Near Us', shape: 'radius', radius_m: 10_000, fee_kind: 'fixed', fee_minor: 3_000, min_order_minor: 0 },
    }),
  );
  ok(await admin.from('services').update({ place: 'both' }).eq('id', s.groomId).select('id').single());
  ok(
    await admin
      .from('service_size_prices')
      .update({ home_price_minor: 25_000, home_duration_min: 100 })
      .eq('service_id', s.groomId)
      .eq('size', 'large')
      .select('size'),
  );
  const addressId = ok(
    await s.owner.client.rpc('save_address', {
      p: {
        branch_id: s.owner.branchId,
        customer_id: s.customerId,
        country_code: 'AE',
        lines: { building: 'Villa 12', street: 'Street 9', area: 'Al Safa 2', city: 'Dubai' },
        ...north(6),
      },
    }),
  ) as string;
  ok(await s.owner.client.rpc('set_online_booking', { p_branch: s.owner.branchId, p_on: true }));
  const branch = ok(await admin.from('branches').select('booking_slug').eq('id', s.owner.branchId).single());
  return { addressId, slug: branch!.booking_slug as string };
}

/** Keeps WhatsApp closed; `opened()` gives the links the page would have opened. */
export async function catchWhatsApp(page: Page) {
  await page.context().route(/wa\.me|whatsapp\.com/, (route) => route.abort());
  await page.evaluate(() => {
    const w = window as unknown as { opened: string[] };
    w.opened = [];
    window.open = (url) => {
      w.opened.push(String(url));
      return null;
    };
  });
  return () => page.evaluate(() => (window as unknown as { opened: string[] }).opened.map((u) => decodeURIComponent(u)));
}

/** Nothing on the page is wider than the phone. */
export async function expectFits(page: Page, what: string) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, `${what} is wider than the phone`).toBeLessThanOrEqual(1);
}

export const row = (page: Page, visitId: string) => id(page, `queue-row-${visitId}`);
