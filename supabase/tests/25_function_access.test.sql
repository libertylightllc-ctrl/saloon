-- Which privileged functions a signed-in person may call (security review, 2026-10-04). SECURITY DEFINER functions
-- skip row-level security, so each one callable from the app checks the caller's salon and role itself (reviewed);
-- internal helpers are not callable at all (migration 33). A new privileged function fails this test until it is
-- either added to the list below after a review of its checks, or closed to the app's sign-in roles.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

create temp table reviewed (name text primary key) on commit drop;
insert into reviewed values
    -- Alerts about the team (migration 258): the switches only for the branch's owner and managers (require_member); the
    -- device only for a signed-in member in their own branch, and it answers nothing.
    ('team_alerts'), ('save_team_alerts'), ('device_used'),
    -- New salon alert (migration 244): the Console's list and its phones; each checks that the caller is a platform owner.
    ('console_door'), ('console_check_code'), ('console_allow'), ('console_new_codes'), ('console_use_backup_code'), -- the Console's own login
    ('admin_console_alerts'), ('admin_console_news'), ('admin_console_seen'), ('admin_console_phone_on'), ('admin_console_phone_off'),
    ('admin_console_phone_test'),
    -- Release 7 B-1 (migration 241): Remind Me for the holder of a booking's secret link: adds or removes one device's address.
    ('public_remind_me'), ('public_remind_off'),
    -- Release 7 C-1 (migration 240): the owner and managers set and take off a flag; who keeps the customer book sees it, the
    -- reason only the owner and managers.
    ('set_customer_flag'), ('drop_customer_flag'), ('customer_flags_of'),
    -- The Safe Way (migration 252): offers and old allergy notes for who keeps the customer book, the WPS tick for who pays, and
    -- the list of old copies for the owner.
    ('set_offers'), ('remove_old_allergy'), ('nothing_to_avoid'), ('mark_wps_sent'), ('old_papers'),
    -- Release 7 A-1 (migrations 231 to 234): booking rules, add-ons and prices by person for the owner; a request is answered, and
    -- the waitlist run, by the owner, managers and the front desk; the public_ ones need the booking page to be on (and the
    -- waitlist switched on), or the entry's own secret link.
    ('save_booking_rules'), ('answer_booking'), ('save_service_options'), ('save_staff_prices'), ('waitlist_add'), ('waitlist_open'),
    ('save_free_time'), ('guest_booking_times'), ('save_guest_group'), ('guest_group'), ('public_guest_times'), ('public_book_guests'),
    ('public_guest_move_times'), ('public_guest_move'), ('repeat_dates'), ('save_repeat'), ('cancel_series'),
    ('waitlist_free'), ('waitlist_offer'), ('waitlist_remove'), ('public_booking_times'), ('public_waitlist_join'), ('public_waitlist_leave'),
    -- Pet Grooming (Release 6A, migrations 200 to 204): settings, size prices and the starter list for the owner; pets and
    -- vaccinations for who keeps the customer book, a groomer only their own customers' pets; bookings, arrival, pick-up,
    -- cancelling and moving as today's; my_pet_ids is the reading rule. The public_ ones need the booking page to be on or
    -- the private link; a phone number alone shows no pet.
    ('my_pet_ids'), ('pet_quote'), ('save_pet_settings'), ('save_size_prices'), ('start_pet_services'), ('save_pet'), ('pet_gone'),
    ('save_vaccination'), ('remove_vaccination'), ('vaccinations_due'), ('log_vaccination_message'), ('group_free_times'),
    ('save_group_booking'), ('pet_size_preview'), ('check_in_pets'), ('pet_ready'), ('pet_picked_up'), ('cancel_group'),
    ('group_no_show'), ('group_move_times'), ('move_group'), ('public_pet_slots'), ('public_pets'), ('public_book_pets'),
    ('public_group'), ('public_group_cancel'), ('public_group_times'), ('public_group_move'),
    -- Bather And Groomer, vans, Pets Due and the report card (Release 6B-1, migrations 214 to 220): who books or runs the queue,
    -- a bather or groomer only their own work; Pets Due for who keeps the customer book; the report for owners and managers;
    -- public_report_card needs the card's own secret link.
    ('pet_booking_times'), ('start_pet_bath'), ('start_pet_groom'), ('end_pet_bath'), ('set_booking_people'), ('late_baths'),
    ('set_visit_person'), ('set_sale_tip'), ('pets_due'), ('mark_pets_reminded'), ('set_no_reminders'), ('save_report_card'), ('report_card'),
    ('public_report_card'), ('report_pets'),
    -- A–Z fixes (migration 222): tips without a name for who opens Cash Closing, named by the owner only; how the tips owed to
    -- staff are made up, for the owner and the accountant.
    ('unnamed_tips'), ('name_sale_tip'), ('tips_account'),
    -- Pet Grooming fixes (migrations 209 and 212): start_service and pet_ready's own rules; a groomer sees their own work.
    ('start_pet_visit'), ('pet_group_step'), ('pet_visits'),
    -- Bring Your Data (migrations 197 to 199): the branch's owner, or the Saloqo team for a file that owner gave them and
    -- they opened; the admin_ ones the team only. may_read_import_file and may_add_import_file are the file store's own rules.
    ('import_lists'), ('import_start'), ('import_preview'), ('import_rows_add'), ('import_finish'), ('import_undo'), ('import_kept'),
    ('request_import'), ('take_back_import'), ('admin_import_requests'), ('admin_open_import'), ('admin_close_import'),
    ('may_read_import_file'), ('may_add_import_file'),
    -- Opening balances (Release 5B, migrations 205 to 207): the branch's owner only, checked first; never the Saloqo team.
    ('import_balance_lists'), ('cancel_opening_balance'),
    -- Backups (migration 221): whether the caller is the files' own sign-in; yes or no about themselves only.
    ('is_backup_files_login'),
    -- Special Hours (migrations 184 to 186): the branch's people read; managers and owners change; checked first.
    ('set_branch_day'), ('branch_days'), ('save_special_hours'), ('remove_special_hours'), ('save_break'),
    ('remove_break'), ('set_week_hours'), ('branch_hours_list'), ('branch_hours'), ('hours_bookings'),
    ('account_totals'),
    ('add_drawer_cash'),
    ('add_service_note'),
    ('adjust_stock'),
    ('admin_accounts'),
    ('admin_activate'),
    ('admin_card_payments'),
    ('admin_activity'),
    ('admin_close_salon'),
    ('admin_end_plan'),
    ('admin_overview'),
    ('admin_plan_events'),
    ('admin_salon_duplicates'),
    ('admin_salon_stats'),
    ('admin_salons'),
    ('admin_set_payment_details'),
    ('admin_set_platform_owner'),
    ('admin_set_support_assistant'),
    ('admin_support_close'),
    ('admin_remove_saved_reply'),
    ('admin_save_reply'),
    ('admin_saved_replies'),
    ('admin_support_add_note'),
    ('admin_support_set_stage'),
    ('admin_support_whatsapp'),
    ('admin_support_reply'),
    -- Reply And Close and the AI use totals (Help A to Z part 1): platform owners only, checked first.
    ('admin_support_reply_close'),
    ('admin_ai_use'),
    ('admin_help_stats'),
    ('admin_support_thread'),
    ('admin_support_threads'),
    ('admin_support_waiting'),
    ('approve_cash_closing'),
    ('approve_payroll'),
    ('approve_with_pin'),
    ('approvers'),
    ('attach_document_evidence'),
    ('attach_receipt'),
    ('attach_wps_evidence'),
    ('attendance_day'),
    ('available_slots'),
    ('branch_controls'),
    ('busy_times'),
    ('can_use_branch'),
    ('cancel_appointment'),
    -- A visit started by mistake (migration 239): the owner and managers only, checked in started_visit.
    ('put_back_visit'), ('cancel_started_visit'), ('complete_without_bill'),
    ('cancel_delivery'),
    ('cash_breakdown'),
    ('change_country'),
    ('check_in'),
    ('check_pin'),
    ('client_card'),
    ('clock'),
    ('close_period'),
    ('closing_history'),
    ('closing_preview'),
    ('compliance_status'),
    ('country_change_allowed'),
    ('create_appointment'),
    ('create_business'),
    ('create_sale'),
    ('current_member_id'),
    ('dashboard_today'),
    ('delete_customer'),
    ('dismiss_refund_request'),
    ('expected_cash'),
    ('fix_clock_out'),
    ('fmt_money'),
    ('generate_payroll'),
    ('has_pin'),
    ('has_role'),
    ('help_ask_feature'),
    ('help_getting_started'),
    ('help_miss'),
    ('help_rate'),
    ('help_setup_checks'),
    ('inventory_levels'),
    ('is_member'),
    ('is_platform_admin'),
    ('log_access'),
    ('change_salon_code'),
    ('login_last_sign_in'),
    ('mark_no_show'),
    ('mark_notifications_read'),
    ('merge_customers'),
    ('my_branch_ids'),
    ('my_branch_member_ids'),
    ('my_business_ids'),
    ('my_business_ids_at'),
    ('my_business_ids_can'),
    ('my_clients'),
    ('my_employee_ids'),
    ('owner_control'),
    ('pay_extras'),
    ('pay_payroll_line'),
    ('pay_supplier'),
    ('pay_tips'),
    ('payslip_details'),
    ('period_list'),
    ('plan_status'),
    ('post_purchase_bill'),
    ('price_delivery'),
    ('public_book'),
    ('public_booking'),
    ('public_booking_cancel'),
    ('public_booking_link'),
    ('public_booking_page'),
    ('public_booking_slots'),
    ('public_booking_status'),
    ('public_receipt'),
    ('receipt_review_link'),
    ('receive_delivery'),
    ('record_adjustment'),
    ('record_bank_deposit'),
    ('record_expense'),
    ('record_stock_count'),
    ('refund_sale'),
    ('register_push_token'),
    ('remove_document_slot'),
    ('rename_business'),
    ('reopen_period'),
    ('report_closing'),
    ('report_customers'),
    ('report_monthly'),
    ('report_no_shows'),
    ('report_shortages'),
    ('report_staff'),
    ('report_stock'),
    ('report_vat'),
    ('request_plan'),
    ('request_refund'),
    ('require_member'),
    ('restore_document_slot'),
    ('return_cash_closing'),
    ('reverse_adjustment'),
    ('reverse_expense'),
    ('reverse_purchase_bill'),
    ('save_document'),
    ('save_employee'),
    ('save_controls'),
    ('save_expense_category'),
    ('save_item'),
    ('save_owner_contact'),
    ('save_service'),
    ('save_supplier'),
    ('set_branch_logo'),
    -- The logo's crop (logo brief, 16 Dec 2026): owner checked inside, every path in the salon's own folder.
    ('save_branch_logo'),
    ('set_branch_google_review'),
    ('set_branch_instagram'),
    ('set_branch_cover'),
    ('save_room'),
    ('admin_set_card_payments'),
    ('admin_set_bank_transfer'),
    ('card_checkout_start'),
    -- Pricing plans (22 Dec 2026): the owner's own offers; the Console's lists, switch and price country (platform
    -- owners only, checked first); commission paid and by day (role and branch checked first).
    ('plan_offers'), ('admin_set_new_plans'), ('admin_plan_lists'), ('admin_set_plan_price'), ('admin_set_lower_country'),
    ('admin_salon_plans'), ('admin_set_price_country'), ('mark_commission_paid'), ('undo_commission_paid'),
    ('commission_month'), ('commission_by_day'),
    -- Full update, Phase 6: the owner's own pilot code, branches and switching branch (role checked inside); the
    -- console's controls (platform owner checked inside); the website's pilot form and places (open to visitors:
    -- honeypot and rate limits inside; no personal data returned).
    ('redeem_pilot_code'),
    ('create_branch'),
    ('set_login_type'),
    ('set_my_branch'),
    ('admin_set_billing'),
    ('admin_set_access'),
    ('admin_set_contact'),
    -- Payroll changes since the work-out (owner's app check A1, 2026-11-09): owner or accountant checked inside.
    ('payroll_changes'),
    -- Stock value against the books (owner's app check A3, 2026-11-09): owner or accountant checked inside.
    ('stock_books_check'),
    ('fix_stock_difference'),
    -- Test salons (final brief E1, 2026-11-01): platform owner checked inside.
    ('admin_set_test_salon'),
    ('admin_test_salons'),
    ('admin_pilot_codes'),
    ('admin_create_pilot_code'),
    ('admin_disable_pilot_code'),
    ('admin_pilot_applications'),
    ('admin_decide_pilot_application'),
    ('admin_platform_audit'),
    -- Plan payments marked Test or Void, and the list behind the Overview's totals (owner's brief A4, 2026-11-24):
    -- platform owner checked inside.
    ('admin_mark_payment'),
    ('admin_payments'),
    -- Console Part B (owner's brief, migrations 114–121; reviewed 2026-11-25): platform owner checked inside, before
    -- anything is read or written.
    ('admin_coming_up'),
    ('admin_fx_rates'),
    ('admin_health'), ('admin_owner_emails'),
    ('admin_log_contact'),
    ('admin_revenue'),
    ('admin_salon_activity'),
    ('admin_set_reporting_currency'),
    ('admin_signups_weekly'),
    ('admin_support_stats'),
    -- Console Part C (owner's brief; reviewed 2026-11-28): platform owner checked inside, before anything is read or
    -- written.
    ('admin_salon_extras'),
    ('admin_answer_request'),
    ('admin_reopen_salon'),
    ('admin_no_salon_accounts'),
    ('admin_setup_reminder'),
    ('admin_delete_account'),
    ('admin_keep_account'),
    -- Console pending work, Part 1 (migration 129): platform owners only, checked inside.
    ('admin_support_set_test'),
    -- Still-open brief, Part 1 (migration 130): the company details, platform owners only, checked inside.
    ('admin_company'),
    ('admin_set_company'),
    -- Part 2.1 (migration 131): the price list, platform owners only, checked inside.
    ('admin_price_list'),
    ('admin_salon_prices'),
    ('admin_set_price'),
    -- Part 2.3 (migration 132): Settings → Tax, platform owners only, checked inside.
    ('admin_tax'),
    ('admin_set_tax'),
    -- Part 2.2 (migration 133): invoices, a salon's owners their own (checked inside), platform owners every salon's.
    ('my_invoices'),
    ('admin_invoices'),
    ('admin_record_refund'),
    ('admin_billing_preview'),
    ('admin_turn_billing_on'),
    ('admin_export_start'),
    ('admin_export_page'),
    ('admin_people'),
    ('admin_person_export'),
    ('admin_person_erase'),
    ('admin_delete_salon_data'),
    ('admin_keep_salon_data'),
    ('admin_salon_deletion'),
    ('admin_data_settings'),
    ('admin_set_retention'),
    ('admin_salon_consents'),
    ('admin_terms'),
    ('admin_change_legal_page'),
    -- Someone's own consent records, the terms accepted at sign-in, their WhatsApp and marketing choices (Part 3.4).
    ('my_consents'),
    ('accept_terms'),
    ('set_my_consent'),
    ('terms_version'),
    ('legal_dates'),
    -- Writes only the caller's own active membership's "last opened", at most once an hour.
    ('touch_seen'),
    -- A crashed screen: at most 20 an hour per person, the salon kept only if it is theirs, read by platform owners.
    ('report_app_error'),
    ('apply_for_pilot'),
    ('confirm_my_email'),
    ('phone_has_salon'),
    ('site_contact'),
    -- What the website prints about the company (not the licence date or the TRN).
    ('site_company'),
    -- The price for the visitor's own country, or for a country chosen at sign-up (one price list, prices only).
    -- price_list: the same in the shape that pages opened before 1 Jan 2027 read.
    ('public_prices'), ('price_list'),
    ('pilot_status'),
    ('set_online_booking'),
    ('set_branch_mode'),
    ('set_my_pin'),
    ('set_opening_cash'),
    ('set_opening_stock'),
    ('set_roster'),
    ('sign_hygiene_log'),
    ('staff_directory'),
    ('start_service'),
    ('submit_cash_count'),
    ('supplier_balances'),
    ('support_guest_send'),
    ('support_guest_thread'),
    ('support_mine'),
    -- 👍 / 👎: only the person who asked, only while their conversation is Solved.
    ('support_rate'),
    ('support_send'),
    ('support_unread'),
    ('tips_owed'),
    ('undo_no_show'),
    ('unregister_push_token'),
    ('update_branch'),
    ('update_document'),
    ('update_my_profile'),
    ('wps_status'),
    -- Global tax (migrations 145-147): each checks the caller's salon and role (owner, seller, accountant) or platform owner.
    ('admin_change_rate'),
    ('admin_set_support_level'),
    ('admin_tax_countries'),
    ('admin_tax_rates'),
    ('gift_card_balance'),
    -- Prepaid clarity (migration 189–190): a new code (owner, manager), a later last day and how long new cards last
    -- (owner), the report (owner, manager, accountant), a receipt's card links (who may see the receipt), a card's page.
    ('gift_card_extend'),
    ('gift_card_new_code'),
    ('prepaid_report'),
    ('public_gift_card'),
    ('receipt_links'),
    ('set_gift_card_months'),
    ('issue_tax_invoice'),
    ('report_tax'),
    ('report_tax_codes'),
    ('set_item_tax'),
    ('update_branch_tax'),
    -- Bookings release 1 (15 Dec 2026): each checks the caller's salon and role inside (a stylist only their own
    -- bookings; phone numbers only for those who may see them; the Reminder Note for the owner); the two public ones
    -- need the booking's secret link and keep to the free-change window.
    ('booking_message'),
    ('log_booking_message'),
    ('move_appointment'),
    ('move_slots'),
    ('public_booking_move'),
    ('public_booking_move_slots'),
    ('set_reminder_note'),
    ('tomorrow_bookings'),
    -- Website notifications (16 Dec 2026): each acts only for the signed-in person (their own browsers; a member of
    -- the salon; whether they get online-booking alerts at a branch).
    ('gets_online_booking_alerts'),
    ('register_web_push'),
    ('send_test_push'),
    ('unregister_web_push'),
    -- Staff leave (Release 2, Part A, 16 Dec 2026): leave types, the leave year and days per year for the owner; a
    -- request only for the signed-in person's own staff record; adding, deciding, pay and cancelling for the owner or a
    -- manager of the person's branch, never their own (a person withdraws only their own request); days used and left,
    -- and a leave's bookings, for the person, their branch's managers and payroll; who is away on a day (no types or
    -- notes) for anyone working at the branch; the leave report for owner and accountant.
    ('add_leave'),
    ('cancel_leave'),
    ('change_leave_pay'),
    ('decide_leave'),
    ('leave_balances'),
    ('leave_bookings'),
    ('leave_day'),
    ('report_leave'),
    ('request_leave'),
    ('save_leave_type'),
    ('set_leave_allowance'),
    ('set_leave_year'),
    -- Packages, memberships and loyalty (Release 3).
    ('save_package'),
    ('delete_package'),
    ('save_membership'),
    ('delete_membership'),
    ('save_loyalty'),
    ('customer_benefits'),
    ('customer_balances'),
    ('refund_package'),
    ('extend_package'),
    ('set_package_users'),
    ('cancel_membership'),
    ('adjust_loyalty'),
    -- Release 3, the owner's answers of 17 Dec: a session or visit used by mistake, returned; what a refund would take
    -- back that was already used (checks the refund right and the salon).
    ('return_session'),
    ('refund_loyalty_preview'),
    -- Release 3.1 (20 Dec 2026): a customer by number, who has a phone, the card link and Member badges (each checks the
    -- salon and the customer rights); the card link scanned by someone signed in (only their own salon's customers);
    -- selling again, counts, pausing (owner or manager), membership notes; deleting a service never used and the
    -- services check (owner); the card itself (also signed out, below).
    ('customer_by_number'),
    ('customers_with_phone'),
    ('customer_card'),
    ('card_customer'),
    ('customer_member_status'),
    -- Release 3.1, part H item 27 (approved 20 Dec): customer numbers on stylists' rows (checks the customer rights).
    ('customer_numbers'),
    ('sell_again_package'),
    ('sell_again_membership'),
    ('prepaid_counts'),
    ('pause_membership'),
    ('set_membership_notes'),
    ('delete_service'),
    ('mark_services_checked'),
    ('public_card'),
    -- Home Service (Release 4, 23 Dec 2026): the switch, pin and areas for the owner; addresses for who keeps the customer
    -- book; a visit's steps for its stylist or the front desk; a day's visits (a stylist their own); cash handed in for
    -- who counts cash; the report as other reports; the fee for a pin on the booking page; the reading rule.
    ('save_home_service'),
    ('save_area'),
    ('delete_area'),
    ('save_address'),
    ('remove_address'),
    ('set_visit_address'),
    ('visit_step'),
    ('home_visits_on'),
    ('hand_in_cash'),
    ('report_home_visits'),
    ('stylist_home_visit'),
    ('public_home_quote');

select is(
  array(select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'EXECUTE')
          and p.proname not in (select name from reviewed) order by 1),
  array[]::text[],
  'every privileged function a signed-in person can call has been reviewed');

select is(
  array(select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE') order by 1),
  -- The visitors' support chat (2026-10-12), reading needs the secret kept on the visitor's device; one receipt for
  -- the holder of its secret link (2026-10-19); a salon's booking page when its owner switched it on, and one booking
  -- for the holder of its secret link (2026-10-20); the pilot's form and places on the website (2026-10-25); the
  -- WhatsApp number on the website, and yes/no on whether a number already has a salon, 10 an hour (2026-10-31).
  -- Where a salon's old booking link leads now (2026-11-01), and whether a link is on, moved, off or unknown. The
  -- company details the website prints (29 Nov 2026), and the price for the visitor's country (1 Jan 2027). The date of the current terms (Part 3.4).
  -- Free times and Change Time for the holder of a booking's secret link (15 Dec 2026). A customer's card for the holder
  -- of its secret link (Release 3.1). The travel fee for a pin, from the booking page (Release 4).
  -- The waitlist: joining when a day is full, and leaving with the entry's own link (Release 7).
  array['apply_for_pilot', 'legal_dates', 'phone_has_salon', 'pilot_status', 'price_list', 'public_book', 'public_book_guests', 'public_book_pets', 'public_booking',
        'public_booking_cancel', 'public_booking_link', 'public_booking_move', 'public_booking_move_slots',
        'public_booking_page', 'public_booking_slots',
        'public_booking_status', 'public_booking_times', 'public_card', 'public_gift_card', 'public_group', 'public_group_cancel', 'public_group_move',
        'public_group_times', 'public_guest_move', 'public_guest_move_times', 'public_guest_times', 'public_home_quote', 'public_pet_slots', 'public_pets', 'public_prices', 'public_receipt', 'public_remind_me', 'public_remind_off', 'public_report_card', 'public_waitlist_join', 'public_waitlist_leave', 'site_company', 'site_contact', 'support_guest_send',
        'support_guest_thread', 'terms_version']::text[],
  'signed-out visitors can call only the visitor support chat, the receipt link, the booking page (and changing a booking''s
  time), the customer card link, the gift card page, the pilot form, the WhatsApp number, the company details, the price for their country, the sign-up number check,
  the terms date and the dates of the two pages');

select is(
  array(select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proconfig is null and p.prolang <> (select oid from pg_language where lanname = 'c')
        order by 1),
  array[]::text[],
  'every function has a fixed search_path');

select * from finish();
rollback;
