/**
 * What the salon's backup file holds (the owner's Backup & Recovery and the platform console's export read this list), and
 * what is left out, by name and with the reason. A new table has to be put in one of the two: backupTables.test.ts fails
 * until it is, and until the server's own list for the console (export_files) has the same files.
 */

/** Tables with a business_id, read directly. */
export const OWN = [
  'branches', 'members', 'customers', 'service_categories', 'services', 'rooms', 'appointments', 'sales', 'refunds',
  'refund_requests', 'expense_categories', 'expenses', 'suppliers', 'purchase_bills', 'supplier_payments',
  'stock_movements', 'stock_counts', 'rosters', 'attendance', 'payroll_runs', 'payroll_lines', 'payroll_adjustments',
  'commission_payments',
  'tip_payouts', 'cash_closings', 'compliance_documents', 'hygiene_logs', 'accounts', 'journal_entries', 'periods',
  'audit_log', 'access_history', 'gift_cards', 'gift_card_uses', 'tax_invoices',
  // Staff leave (Release 2, Part A).
  'leave_types', 'leaves', 'leave_allowances', 'leave_adjustments',
  // Packages, memberships and loyalty (Release 3).
  'packages', 'memberships', 'loyalty_settings', 'loyalty_services', 'loyalty_branches', 'customer_packages',
  'customer_memberships', 'membership_periods', 'loyalty_entries',
  // Bring Your Data (Release 5): each import, and the visits from the old app.
  'imports', 'old_visits',
  // Pet Grooming (Release 6), and 6B: who shared a service, reminders and report cards.
  'pets', 'pet_vaccinations', 'pet_settings', 'service_size_prices', 'service_coat_extras', 'sale_line_shares',
  'pet_reminders', 'report_cards',
  // The A–Z check of 25 Dec 2026: records the file missed. Home Service, opening hours and closed days, notes about customers,
  // breaks, deliveries, pauses, approvals, messages sent, records taken off, bookings that belong together.
  'service_areas', 'customer_addresses', 'home_visits', 'stylist_cash', 'special_hours', 'special_hours_staff',
  'branch_breaks', 'branch_week_hours', 'branch_day_rules', 'customer_notes', 'attendance_breaks', 'deliveries',
  'delivery_lines', 'membership_pauses', 'approvals', 'booking_messages', 'compliance_removals', 'booking_groups',
  // Release 7: booking rules, add-ons, prices by person, the waitlist.
  'booking_rules', 'customer_flags', 'booking_policies', 'service_option_groups', 'service_options', 'appointment_options', 'service_staff_prices', 'waitlist',
  'booking_series',
] as const;

/** Tables that belong to a business through a parent row. */
export const CHILD: { table: string; parent: string }[] = [
  { table: 'sale_lines', parent: 'sales' },
  { table: 'sale_payments', parent: 'sales' },
  { table: 'appointment_services', parent: 'appointments' },
  { table: 'service_recipe_items', parent: 'services' },
  { table: 'purchase_bill_lines', parent: 'purchase_bills' },
  { table: 'journal_lines', parent: 'journal_entries' },
  { table: 'package_items', parent: 'packages' },
  { table: 'package_branches', parent: 'packages' },
  { table: 'membership_services', parent: 'memberships' },
  { table: 'membership_branches', parent: 'memberships' },
  { table: 'customer_package_items', parent: 'customer_packages' },
  { table: 'customer_package_users', parent: 'customer_packages' },
  { table: 'member_branches', parent: 'members' },
];

/** The salon itself, and two files the owner's own functions give (pay and costs are closed to plain reads). */
export const SPECIAL = ['businesses', 'employees', 'inventory'] as const;

/** A stable order for paging; most tables have an id. */
export const ORDER: Record<string, string> = {
  periods: 'month',
  rosters: 'employee_id',
  service_recipe_items: 'service_id',
  leave_allowances: 'employee_id',
  leave_adjustments: 'employee_id',
  loyalty_settings: 'business_id',
  loyalty_services: 'service_id',
  loyalty_branches: 'branch_id',
  package_items: 'service_id',
  package_branches: 'branch_id',
  membership_services: 'service_id',
  membership_branches: 'branch_id',
  customer_package_users: 'customer_id',
  pet_settings: 'business_id',
  service_size_prices: 'service_id',
  service_coat_extras: 'service_id',
  sale_line_shares: 'sale_line_id',
  report_cards: 'appointment_id',
  special_hours_staff: 'special_id',
  branch_week_hours: 'branch_id',
  branch_day_rules: 'branch_id',
  home_visits: 'appointment_id',
  member_branches: 'member_id',
  booking_rules: 'branch_id',
  service_staff_prices: 'service_id',
};

/** Never whole: the private links in these are not readable, so the columns are asked for by name. */
export const COLUMNS: Record<string, string> = {
  report_cards: 'appointment_id, business_id, branch_id, note, next_on, link_ends_at, created_by, created_at, updated_at',
  booking_groups: 'id, business_id, branch_id, customer_id, how, guests, created_at',
  waitlist:
    'id, business_id, branch_id, customer_id, service_ids, option_ids, pets, employee_id, day, part, note, status, source, offered_at, offered_time, offered_by, appointment_id, language, created_by, created_at',
};

/** A private link, a PIN or a key is never put in a file, whoever asks for it and whichever table it is in. */
export const isSecret = (column: string) => /(^|_)(token|pin|pin_hash|password|secret|hash)$/.test(column);

/** Tables that are not in the file, and why. */
export const LEFT_OUT: Record<string, string> = {
  // In the file under another name
  inventory_items: 'in the inventory file, with the costs',
  stock_levels: 'in the inventory file, branch by branch',
  // Links, PINs and what a phone needs to be reached
  member_pins: 'PINs are secret',
  customer_cards: 'private links of loyalty cards',
  gift_card_links: 'private links of gift cards',
  booking_old_links: 'old addresses of booking pages, kept only so that they still open',
  push_tokens: 'keys of phones, for notifications',
  push_deliveries: 'the sending of notifications, a few days old at most',
  web_push_subscriptions: 'keys of browsers, for notifications',
  booking_push: 'keys of customers’ browsers, for Remind Me; deleted one day after the visit',
  web_push_test_sink: 'used by tests only',
  email_confirmations: 'codes sent by email',
  // Kept by the database for itself
  customer_counters: 'the next number to give out',
  invoice_counters: 'the next number to give out',
  receipt_counters: 'the next number to give out',
  sale_counters: 'the next number to give out',
  member_seen: 'when a login was last open, for the Saloqo team',
  salon_devices: 'which browsers the salon knows, scrambled, for the New Device alert',
  team_alert_prefs: 'who gets which alerts about the team',
  team_alert_queue: 'clock-ins waiting for the next alert, a few minutes',
  team_alert_sent: 'when the last such alert went out',
  team_not_in: 'who was told as not in yet, for 14 days; the clock-ins are in the file',
  notifications: 'messages of the app, made from records that are in the file',
  file_deletions: 'pictures waiting to be removed',
  phone_checks: 'how often a number was tried at sign-up',
  import_rows: 'an import before it is confirmed; what it brought in is in its own files',
  import_requests: 'a file given to the Saloqo team, for a short time',
  import_file_reads: 'who of the Saloqo team opened such a file',
  // A person's own, not the salon's
  consents: 'what each login agreed to with Saloqo (terms, messages)',
  owner_contacts: 'the owner’s own contact with Saloqo',
  owner_emails: 'the owner’s own emails with Saloqo',
  account_deletions: 'a login that asked Saloqo to be deleted',
  // Between the salon and Saloqo: the plan, support and help
  subscriptions: 'the plan with Saloqo; its invoices are in Plan',
  plan_events: 'the plan with Saloqo',
  plan_invoices: 'the plan with Saloqo; each can be opened in Plan',
  plan_refunds: 'the plan with Saloqo',
  card_payments: 'paying Saloqo by card',
  payment_marks: 'paying Saloqo by card',
  support_threads: 'the chat with Saloqo',
  support_messages: 'the chat with Saloqo',
  support_notes: 'the Saloqo team’s own notes',
  support_ratings: 'the chat with Saloqo',
  support_saved_replies: 'the Saloqo team’s own texts',
  support_ai_calls: 'counts of the help assistant',
  help_feedback: 'what people thought of a help article',
  help_misses: 'questions the help could not answer',
  help_feature_requests: 'wishes sent to Saloqo',
  pilot_applications: 'the pilot programme of Saloqo',
  pilot_codes: 'the pilot programme of Saloqo',
  pilot_code_attempts: 'the pilot programme of Saloqo',
  pilot_redemptions: 'the pilot programme of Saloqo',
  salon_deletions: 'salons that asked to be deleted',
  test_salons: 'the Saloqo team’s own list',
  // The same for every salon
  advanced_features: 'the same for every salon',
  fx_rates: 'the same for every salon',
  backup_state: 'when Saloqo’s own nightly copy last ran',
  health_log: 'the state of the service',
  lower_price_countries: 'the same for every salon',
  phone_rules: 'the same for every salon',
  plan_list_prices: 'the same for every salon',
  plan_prices: 'the same for every salon',
  console_alerts: 'the Saloqo team’s own alerts',
  console_backup_codes: 'locks of the Saloqo team’s own login',
  console_login_events: 'what happened to the Saloqo team’s own login',
  console_login_permits: 'locks of the Saloqo team’s own login',
  console_login_tries: 'locks of the Saloqo team’s own login',
  console_phones: 'keys of the Saloqo team’s phones',
  platform_admins: 'the Saloqo team',
  platform_audit: 'the Saloqo team’s own history',
  platform_settings: 'settings of the service',
  role_capabilities: 'the same for every salon',
  sales_tax_rates: 'the same for every salon',
  tax_country_profiles: 'the same for every salon',
  tax_rates: 'the same for every salon',
  tax_regions: 'the same for every salon',
};
