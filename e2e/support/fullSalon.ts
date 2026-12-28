/** A salon with rows in every list, long names and big amounts: what a page looks like in real use (143-every-page-fits). */
import { admin, createStaff, dubaiDate, employeeOf, sellCustom, type Mode, type Owner, type StaffLogin } from './api';
import { countDay, moreServices, soldOn } from './azCheck';
import { ok, petSalon, visit } from './petSalon';
import { prepaidSalon, receiptPath, saleOf } from './prepaid';

export interface FullSalon {
  owner: Owner;
  front: StaffLogin;
  stylist: StaffLogin;
  manager: StaffLogin;
  sale: string;
  expense: string;
  bill: string;
  closedDay: string;
  service: string;
  item: string;
  person: string;
  customer: string;
  slug: string;
  /** Pages a customer opens from a message: the receipt, the gift card and the booking. */
  links: string[];
}

const LONG = ['Mariam Abdulrahman', 'Khalid', 'Christopher Fernandez', 'Noura', 'Yousef', 'Salma', 'Hamdan'];

export async function fullSalon(mode: Mode): Promise<FullSalon> {
  const s = await prepaidSalon(mode, { businessName: 'Rose Garden Beauty Salon And Spa Dubai' });
  const { owner } = s;
  const front = await createStaff(owner, 'cashier', { name: 'Huda Al Marzouqi' });
  const manager = await createStaff(owner, 'cashier', { name: 'Mona Christopher Manager' });
  ok(await owner.client.rpc('set_login_type', { p_member: manager.memberId, p_role: 'manager' }));
  const stylist = await createStaff(owner, 'staff', { name: 'Sara Abdulrahman' });
  const person = await employeeOf(stylist.memberId);
  const team = ok(
    await admin.from('employees').insert(LONG.map((full_name) => ({ business_id: owner.businessId, branch_id: owner.branchId, full_name, role_title: 'staff' }))).select('id'),
  )!;
  const slug = `fits-${owner.branchId.slice(0, 12)}`;
  const now = ok(await admin.from('branches').select('settings').eq('id', owner.branchId).single());
  ok(await admin.from('branches').update({ booking_slug: slug, settings: { ...(now!.settings as object), online_booking: true } }).eq('id', owner.branchId).select('id'));
  await moreServices(owner, ['Hot Towel', 'Head Massage', 'Face Mask', 'Eyebrow Shaping And Tinting', 'Nose Wax']);

  // Money of earlier days, one counted, and today's.
  const closedDay = await soldOn(owner, 3, { cash: 1_234_500 });
  await countDay(owner, closedDay);
  await soldOn(owner, 2, { card: 98_700, tip: 2_500, employeeId: person });
  await sellCustom(owner.client, owner, { cash: 6_500, tip: 1_500, employeeId: person });
  const gift = await saleOf(owner, [{ kind: 'gift_card', unit_price_minor: 15_000, qty: 1 }], 15_000, { customer_id: s.customerId });
  const category = ok(await admin.from('expense_categories').select('id').eq('business_id', owner.businessId).limit(1).single())!;
  const expense = ok(await owner.client.rpc('record_expense', { p: { branch_id: owner.branchId, category_id: category.id, amount_minor: 15_000, method: 'cash', note: 'Tea, water and cleaning for the week' } })) as { expense_id: string };
  const supplier = ok(await owner.client.rpc('save_supplier', { p: { business_id: owner.businessId, name: 'Gulf Professional Beauty Supplies Trading LLC', terms_days: 30 } }));
  const bill = ok(await owner.client.rpc('post_purchase_bill', { p: { branch_id: owner.branchId, supplier_id: supplier, lines: [{ description: 'Towels, large, white', qty: 20, unit_cost_minor: 1_500 }] } })) as { bill_id: string };
  const item = ok(await owner.client.rpc('save_item', { p: { business_id: owner.businessId, name: 'Argan Hair Oil Professional 250 ml', kind: 'retail', sell_price_minor: 5_000, reorder_level: 20 } })) as string;
  ok(await owner.client.rpc('set_opening_stock', { p_branch: owner.branchId, p_items: [{ item_id: item, qty: 5, unit_cost_minor: 2_000 }] }));

  // Bookings today and tomorrow in every state, and shifts.
  const today = dubaiDate(0);
  const booking = (day: string, hour: number, status: string, employee_id: string | null, customer_name: string) => ({
    business_id: owner.businessId, branch_id: owner.branchId, customer_name, employee_id, status, source: 'phone',
    scheduled_at: `${day}T${String(hour).padStart(2, '0')}:00:00+04:00`, duration_min: 45, business_date: day,
  });
  const rows = ok(
    await admin
      .from('appointments')
      .insert([
        booking(today, 10, 'completed', person, 'Rana Booker'), booking(today, 11, 'no_show', person, 'Omar Naser'), booking(today, 12, 'cancelled', team[0]!.id as string, 'Lina Haddad'),
        booking(today, 21, 'booked', person, 'Alexandra Montgomery-Fitzgerald'), booking(dubaiDate(1), 11, 'booked', person, 'Maya Saleh'), booking(dubaiDate(1), 12, 'booked', null, 'Reem'),
        // Never closed, from earlier days: on Home, the Queue and the customer's page.
        ...[-4, -9, -30, -61].map((day, i) => ({ ...booking(dubaiDate(day), 15, i === 1 ? 'waiting' : 'booked', person, 'Alexandra Montgomery-Fitzgerald'), source: i === 1 ? 'walk_in' : 'app', customer_id: s.customerId })),
      ])
      .select('id, status, business_date'),
  )!;
  const booked = rows.find((r) => r.status === 'booked' && r.business_date !== today)!.id as string;
  ok(await admin.from('attendance').insert({ business_id: owner.businessId, branch_id: owner.branchId, employee_id: person, business_date: dubaiDate(-1), clock_in: `${dubaiDate(-1)}T09:00:00+04:00`, clock_out: `${dubaiDate(-1)}T18:00:00+04:00` }).select('id'));
  const card = ok(await owner.client.rpc('customer_card', { p_branch: owner.branchId, p_customer: s.customerId })) as string;
  const token = ok(await admin.from('appointments').select('booking_token').eq('id', booked).single()) as unknown as { booking_token: string } | null;
  return {
    owner, front, stylist, manager, person, slug, closedDay, item,
    sale: s.soldId,
    expense: expense.expense_id,
    bill: bill.bill_id,
    service: s.serviceId,
    customer: s.customerId,
    links: [await receiptPath(s.soldId), `/card/${card}`, `/gift/${gift.gift_cards![0]!.token}`, ...(token?.booking_token ? [`/booking/${token.booking_token}`] : [])],
  };
}

export async function fullPets() {
  const s = await petSalon({ openingCash: 50_000 });
  await visit(s);
  const slug = `fits-${s.owner.branchId.slice(0, 12)}`;
  const now = ok(await admin.from('branches').select('settings').eq('id', s.owner.branchId).single());
  ok(await admin.from('branches').update({ booking_slug: slug, settings: { ...(now!.settings as object), online_booking: true } }).eq('id', s.owner.branchId).select('id'));
  return { owner: s.owner, customer: s.customerId, slug };
}
