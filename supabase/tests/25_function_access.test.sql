-- Which privileged functions a signed-in person may call (security review, 2026-10-04). SECURITY DEFINER functions
-- skip row-level security, so each one callable from the app checks the caller's salon and role itself (reviewed);
-- internal helpers are not callable at all (migration 33). A new privileged function fails this test until it is
-- either added to the list below after a review of its checks, or closed to the app's sign-in roles.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

create temp table reviewed (name text primary key) on commit drop;
insert into reviewed values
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
    ('set_branch_instagram'),
    ('set_branch_cover'),
    ('save_room'),
    ('admin_set_card_payments'),
    ('admin_set_bank_transfer'),
    ('card_checkout_start'),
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
    ('admin_health'),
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
    -- The price list the website and the plan page show (prices only).
    ('price_list'),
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
    ('wps_status');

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
  -- company details the website prints (29 Nov 2026), and its price list.
  array['apply_for_pilot', 'phone_has_salon', 'pilot_status', 'price_list', 'public_book', 'public_booking',
        'public_booking_cancel', 'public_booking_link', 'public_booking_page', 'public_booking_slots',
        'public_booking_status', 'public_receipt', 'site_company', 'site_contact', 'support_guest_send',
        'support_guest_thread']::text[],
  'signed-out visitors can call only the visitor support chat, the receipt link, the booking page, the pilot form, the
  WhatsApp number, the company details, the price list and the sign-up number check');

select is(
  array(select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proconfig is null and p.prolang <> (select oid from pg_language where lanname = 'c')
        order by 1),
  array[]::text[],
  'every function has a fixed search_path');

select * from finish();
rollback;
