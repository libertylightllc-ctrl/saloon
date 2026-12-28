/**
 * Keeps every signed-in device in step. The database announces "table X changed" on private broadcast topics
 * (migration …019): branch:<id>, business:<id>, member:<member id>, and owners:<business id> for the owner and
 * accountant. Each announcement invalidates the queries that table feeds, so a walk-in added on one phone appears
 * on the other within a second or two. (One topic per scope instead of one subscription per table: ~35
 * postgres_changes subscriptions per phone made the realtime server miss events.)
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { supabase } from '@/lib/supabase';

type Key = readonly unknown[];

export const keys = {
  dashboard: (branchId: string) => ['dashboard', branchId] as const,
  appointments: (branchId: string) => ['appointments', branchId] as const,
  sales: (branchId: string) => ['sales', branchId] as const,
  sale: (saleId: string) => ['sale', saleId] as const,
  catalog: (businessId: string) => ['catalog', businessId] as const,
  customers: (businessId: string) => ['customers', businessId] as const,
  team: (businessId: string) => ['team', businessId] as const,
  stock: (branchId: string) => ['stock', branchId] as const,
  rooms: (branchId: string) => ['rooms', branchId] as const,
  moneyOut: (businessId: string) => ['moneyout', businessId] as const,
  closing: (branchId: string) => ['closing', branchId] as const,
  attendance: (branchId: string) => ['attendance', branchId] as const,
  payroll: (businessId: string) => ['payroll', businessId] as const,
  compliance: (businessId: string) => ['compliance', businessId] as const,
  hygiene: (branchId: string) => ['hygiene', branchId] as const,
  notifications: (memberId: string) => ['notifications', memberId] as const,
  leave: (businessId: string) => ['leave', businessId] as const,
  prepaid: (businessId: string) => ['prepaid', businessId] as const,
  hours: (branchId: string) => ['hours', branchId] as const,
  /** Home Service (Release 4): the areas, the day's home visits and the cash stylists hold. */
  homeVisits: (branchId: string) => ['home-visits', branchId] as const,
  /** Bring Your Data (Release 5): the salon's imports and the files it gave the Saloqo team (the owner's). */
  imports: (businessId: string) => ['imports', businessId] as const,
  /** Pet Grooming (Release 6): pets, vaccinations and the salon's pet settings. */
  pets: (businessId: string) => ['pets', businessId] as const,
};

export function useLiveSync(businessId: string, branchId: string, memberId: string, seesOwnerTopics: boolean) {
  const client = useQueryClient();

  useEffect(() => {
    // What each table's change makes stale.
    const affected: Record<string, Key[]> = {
      appointments: [['waitlist', branchId], keys.homeVisits(branchId), keys.appointments(branchId), keys.dashboard(branchId), keys.customers(businessId), keys.closing(branchId)],
      sales: [keys.sales(branchId), ['sale'], keys.dashboard(branchId), keys.customers(businessId), keys.closing(branchId), ['reports', branchId]],
      refunds: [keys.sales(branchId), ['sale'], keys.dashboard(branchId), keys.closing(branchId), ['reports', branchId]],
      // Release 7: booking rules, add-ons, prices by person, the waitlist (a booking changes who fits).
      booking_rules: [['booking-rules', branchId], ['slots', branchId]],
      service_option_groups: [keys.catalog(businessId)],
      service_options: [keys.catalog(businessId)],
      service_staff_prices: [keys.catalog(businessId)],
      waitlist: [['waitlist', branchId]],
      stock_levels: [keys.stock(branchId), keys.catalog(businessId), ['reports', branchId]],
      stock_counts: [keys.stock(branchId), keys.dashboard(branchId), ['accounts', businessId], ['reports', branchId]],
      inventory_items: [keys.stock(branchId), keys.catalog(businessId), keys.dashboard(branchId), ['reports', branchId]],
      services: [keys.catalog(businessId)],
      service_categories: [keys.catalog(businessId)],
      customer_flags: [keys.customers(businessId)],
      customers: [keys.customers(businessId), keys.pets(businessId), ['reports', branchId]],
      // The plan is priced by the people who sign in.
      members: [keys.team(businessId), ['plan', businessId]],
      employees: [keys.team(businessId), keys.dashboard(branchId)],
      expenses: [keys.moneyOut(businessId), keys.dashboard(branchId), keys.closing(branchId), ['accounts', businessId], ['reports', branchId]],
      supplier_payments: [keys.moneyOut(businessId), keys.dashboard(branchId), keys.closing(branchId), ['accounts', businessId], ['reports', branchId]],
      purchase_bills: [keys.moneyOut(businessId), keys.stock(branchId), ['accounts', businessId], ['reports', branchId]],
      suppliers: [keys.moneyOut(businessId)],
      expense_categories: [keys.moneyOut(businessId)],
      cash_closings: [keys.closing(branchId), keys.dashboard(branchId), ['accounts', businessId], ['reports', branchId]],
      tip_payouts: [keys.closing(branchId), keys.dashboard(branchId), ['accounts', businessId], ['reports', branchId]],
      attendance: [keys.attendance(branchId), keys.dashboard(branchId), ['attendance-history'], ['reports', branchId]],
      attendance_breaks: [keys.attendance(branchId), keys.dashboard(branchId), ['attendance-history']],
      rosters: [keys.attendance(branchId), keys.team(businessId)],
      // Staff leave (Release 2): the leave screens, and what it changes (attendance, Home, booking times, pay).
      leaves: [keys.leave(businessId), keys.attendance(branchId), keys.dashboard(branchId), keys.payroll(businessId), ['slots', branchId], ['reports', branchId]],
      leave_types: [keys.leave(businessId)],
      // Special Hours, breaks, usual hours and when the day ends: the hours themselves and all that follows them.
      ...Object.fromEntries(['special_hours', 'branch_breaks', 'branch_week_hours', 'branch_day_rules'].map((table) => [table,
        [keys.hours(branchId), keys.appointments(branchId), ['slots', branchId], keys.attendance(branchId), keys.dashboard(branchId), keys.closing(branchId), keys.leave(businessId)]])),
      // Packages, memberships and loyalty (Release 3): the set-up lists, and customers' balances.
      packages: [keys.prepaid(businessId)],
      memberships: [keys.prepaid(businessId)],
      loyalty_settings: [keys.prepaid(businessId)],
      customer_packages: [keys.prepaid(businessId), keys.customers(businessId)],
      customer_memberships: [keys.prepaid(businessId), keys.customers(businessId)],
      membership_periods: [keys.prepaid(businessId), keys.customers(businessId)],
      loyalty_entries: [keys.prepaid(businessId), keys.customers(businessId)],
      // A membership's pause (Release 3.1): its badge, card and due date on other phones.
      membership_pauses: [keys.prepaid(businessId), keys.customers(businessId)],
      // Bather and groomer, Pets Due and the report card (Release 6B).
      pet_reminders: [keys.pets(businessId)],
      report_cards: [['report-card'], ['booking-message']],
      sale_line_shares: [keys.sales(branchId), ['sale'], keys.closing(branchId), ['reports', branchId]],
      // Home Service (Release 4): the areas, On My Way and Arrived, Cash Handed In, customers' addresses.
      pets: [keys.pets(businessId), keys.appointments(branchId)],
      pet_vaccinations: [keys.pets(businessId), keys.appointments(branchId)],
      pet_settings: [keys.pets(businessId), keys.appointments(branchId)],
      service_size_prices: [keys.catalog(businessId), keys.pets(businessId)],
      service_coat_extras: [keys.catalog(businessId), keys.pets(businessId)],
      service_areas: [keys.homeVisits(branchId)],
      home_visits: [keys.homeVisits(branchId), keys.appointments(branchId)],
      stylist_cash: [keys.homeVisits(branchId), keys.closing(branchId), ['accounts', businessId], ['reports', branchId]],
      customer_addresses: [keys.customers(businessId)],
      // Bring Your Data (Release 5): how far an import is, and what the team did with a file.
      imports: [keys.imports(businessId)],
      import_requests: [keys.imports(businessId)],
      payroll_runs: [keys.payroll(businessId), keys.dashboard(branchId)],
      payroll_lines: [keys.payroll(businessId), keys.closing(branchId)],
      payroll_adjustments: [keys.payroll(businessId), keys.closing(branchId)],
      compliance_documents: [keys.compliance(businessId), keys.dashboard(branchId), ['reports', branchId]],
      compliance_removals: [keys.compliance(businessId), keys.dashboard(branchId), ['reports', branchId]],
      hygiene_logs: [keys.hygiene(branchId), keys.dashboard(branchId)],
      refund_requests: [['refund-request']],
      // A support answer arrives as a notification.
      notifications: [keys.notifications(memberId), ['support']],
      periods: [['accounts', businessId]],
      subscriptions: [['plan', businessId]],
    };
    const onChange = ({ payload }: { payload: { table?: string } }) => {
      for (const queryKey of affected[payload.table ?? ''] ?? []) void client.invalidateQueries({ queryKey });
    };
    const topics = [`branch:${branchId}`, `business:${businessId}`, `member:${memberId}`];
    if (seesOwnerTopics) topics.push(`owners:${businessId}`);
    const channels = topics.map((topic) => {
      // Rejoining after sleep or a dropped connection: anything that changed meanwhile sent no event.
      let joined = false;
      return supabase
        .channel(topic, { config: { private: true } })
        .on('broadcast', { event: 'change' }, onChange)
        .subscribe((state) => {
          if (state !== 'SUBSCRIBED') return;
          if (joined) void client.invalidateQueries();
          joined = true;
        });
    });
    return () => {
      for (const channel of channels) void supabase.removeChannel(channel);
    };
  }, [client, businessId, branchId, memberId, seesOwnerTopics]);
}
