/** A salon for Release 7's booking tests: its booking page is on, two people work there, and one service each test uses. */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, employeeOf, type Mode, type Owner, type StaffLogin } from './api';
import { SERVICE } from './catalog';
import { expect } from './fixtures';
import { ok } from './petSalon';
import { id } from './ui';

export interface Salon7 {
  owner: Owner;
  front: StaffLogin;
  sara: StaffLogin;
  adam: StaffLogin;
  saraId: string;
  adamId: string;
  serviceId: string;
  service: string;
  slug: string;
}

/** The usual price is AED 80.00 and 60 minutes, with no time after it. */
export async function salon7(mode: Mode, rules?: Partial<Record<'min_notice_min' | 'days_ahead' | 'answer_hours', number> & Record<'approve_first' | 'waitlist_on' | 'groups_on', boolean>>): Promise<Salon7> {
  const owner = await createOwner(mode, { openingCash: 50_000 });
  const front = await createStaff(owner, 'cashier', { name: 'Huda' });
  const sara = await createStaff(owner, 'staff', { name: 'Sara' });
  const adam = await createStaff(owner, 'staff', { name: 'Adam' });
  const [saraId, adamId] = await Promise.all([employeeOf(sara.memberId), employeeOf(adam.memberId)]);
  ok(await admin.from('employees').update({ active: false }).eq('business_id', owner.businessId).not('id', 'in', `(${saraId},${adamId})`).select('id'));
  const service = SERVICE[mode].name;
  const row = ok(
    await admin
      .from('services')
      .update({ price_minor: 8_000, duration_min: 60, buffer_min: 0 })
      .eq('business_id', owner.businessId)
      .eq('name', service)
      .select('id')
      .single(),
  );
  const slug = `r7-${owner.branchId.slice(0, 12)}`;
  const now = ok(await admin.from('branches').select('settings').eq('id', owner.branchId).single());
  ok(
    await admin
      .from('branches')
      .update({ booking_slug: slug, settings: { ...(now!.settings as object), online_booking: true } })
      .eq('id', owner.branchId)
      .select('id')
      .single(),
  );
  if (rules) {
    const p = { min_notice_min: 30, days_ahead: 30, answer_hours: 12, approve_first: false, waitlist_on: false, ...rules };
    ok(await owner.client.rpc('save_booking_rules', { p_branch: owner.branchId, p }));
  }
  return { owner, front, sara, adam, saraId, adamId, serviceId: row!.id as string, service, slug };
}

/** Hair Length (one of two) and Extras (a wash) on the service. */
export const addOns = async (s: Salon7) =>
  ok(
    await s.owner.client.rpc('save_service_options', {
      p_service: s.serviceId,
      p_groups: [
        {
          name: 'Hair Length',
          pick: 'one',
          required: true,
          items: [
            { name: 'Short', price_minor: 0, minutes: 0 },
            { name: 'Long', price_minor: 3_000, minutes: 30 },
          ],
        },
        { name: 'Extras', pick: 'any', required: false, items: [{ name: 'Hair Wash', price_minor: 1_500, minutes: 15 }] },
      ],
    }),
  );

/** Both people are busy the whole of that day. Returns Sara's booking of the evening, to be cancelled later. */
export async function fillDay(s: Salon7, day = dubaiDate(3)): Promise<string> {
  const at = (employee: string, hour: string, minutes: number, name: string) => ({
    business_id: s.owner.businessId,
    branch_id: s.owner.branchId,
    customer_name: name,
    employee_id: employee,
    status: 'booked',
    source: 'phone',
    scheduled_at: `${day}T${hour}:00+04:00`,
    duration_min: minutes,
    business_date: day,
  });
  const rows = ok(
    await admin
      .from('appointments')
      .insert([
        at(s.saraId, '00:00', 1_020, 'Full Day'),
        at(s.saraId, '17:00', 420, 'Layla Evening'),
        at(s.adamId, '00:00', 1_440, 'Full Day'),
      ])
      .select('id, customer_name'),
  )!;
  return rows.find((r) => r.customer_name === 'Layla Evening')!.id as string;
}

/** A visitor's name and number on the booking page. */
export async function visitorDetails(page: Page, name: string, phone = '+971 50 765 4321') {
  await id(page, 'field-name').fill(name);
  await id(page, 'field-phone').fill(phone);
}

export async function openPage(page: Page, s: Salon7) {
  await page.goto(`/b/${s.slug}`);
  await expect(id(page, 'booking-salon')).toBeVisible({ timeout: 30_000 });
}
