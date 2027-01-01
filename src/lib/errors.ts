/**
 * Every failure the user can see maps to one code with a message in `errors.<code>`.
 * RPCs raise `code` or `code: detail`; Supabase Auth and Edge Functions have their own shapes.
 */
export const ERROR_CODES = [
  'not_signed_in', 'not_allowed', 'already_has_business', 'mode_required', 'trn_required', 'invalid_amount',
  'opening_cash_already_set', 'opening_stock_already_set', 'category_required', 'not_found', 'service_unavailable', 'services_required',
  'time_required', 'slot_taken', 'guest_same_person', 'free_time_too_long', 'room_required', 'deposit_method_required', 'invalid_status', 'reason_required',
  'lines_required', 'invalid_line', 'invalid_qty', 'invalid_discount', 'invalid_tip', 'invalid_payment',
  'payment_mismatch', 'insufficient_stock', 'not_enough_cash', 'not_enough_cash_to_cancel', 'period_closed', 'username_taken', 'weak_password', 'invalid_username',
  'name_required', 'invalid_commission', 'wrong_password', 'disabled', 'email_taken', 'no_internet',
  'rate_limited', 'wrong_app_code', 'wrong_backup_code', 'too_many_codes', 'app_key_not_readable', 'sign_in_again', 'code_needed', 'login_has_salon', 'invalid_code', 'unknown_salon', 'confirm_email', 'category_exists', 'unknown_setting',
  'invalid_role', 'day_closed', 'invalid_date', 'count_required', 'confirm_required', 'previous_close_pending',
  'item_exists', 'price_required', 'item_unavailable', 'invalid_restock', 'receipt_exists', 'receipt_missing',
  'photo_too_large', 'camera_denied', 'invalid_roster', 'invalid_time', 'already_clocked_in', 'not_clocked_in',
  'payroll_approved', 'evidence_required', 'tax2_name_required', 'logo_missing', 'photo_missing', 'invalid_instagram', 'room_name_required', 'room_taken', 'booking_unavailable', 'invalid_booking_link', 'link_taken', 'too_late_to_cancel', 'too_many_bookings', 'card_unavailable', 'already_signed', 'already_requested', 'invalid_token',
  'plan_required', 'billing_off', 'plan_requested', 'branch_name_taken', 'too_many_branches', 'code_taken', 'invalid_setting', 'employee_has_login', 'account_deleted', 'on_break', 'not_on_break', 'not_balanced', 'invalid_pin', 'pin_locked', 'wrong_pin', 'switch_expired', 'server_busy',
  'invalid_country', 'invalid_tax_rate', 'invalid_iban', 'invalid_swift', 'invalid_link', 'document_exists', 'country_locked', 'invalid_phone', 'wrong_current_password', 'days_required', 'message_required', 'invalid_email', 'email_unconfirmed',
  'approval_needed', 'not_an_approver', 'no_pin', 'own_count', 'receipt_required', 'same_customer', 'supplier_exists',
  'supplier_required', 'already_recorded', 'invalid_note', 'future_date', 'vat_off', 'tip_not_refunded', 'code_changed',
  'invalid_salon_code', 'code_unchanged', 'gift_card_not_found', 'gift_card_expired', 'gift_card_amount', 'gift_card_refund_whole',
  'gift_card_used', 'receipt_issued', 'invalid_prefix', 'prefix_taken', 'receipt_number_too_long', 'tax_region_required',
  'too_long', 'invalid_tax_category', 'invalid_period', 'rate_not_current', 'rates_are_kept', 'not_a_tax_receipt',
  'einvoice_required', 'customer_name_required', 'customer_address_required',
  // Staff leave (Release 2, Part A), and three the database already sent with their words in place.
  'on_leave', 'leave_overlaps', 'leave_pay_approved', 'leave_type_off', 'leave_type_exists', 'leave_dates', 'nothing_changed',
  'payroll_changed', 'month_not_over', 'too_late_to_change',
  // Packages, memberships and loyalty (Release 3).
  'package_unavailable', 'membership_unavailable', 'membership_not_covered', 'membership_other_branch', 'membership_paused',
  'no_sessions_left', 'no_visits_left', 'reward_unavailable', 'points_unavailable', 'prepaid_refund_whole', 'package_used',
  'membership_used', 'package_ended', 'not_enough', 'nothing_left', 'nothing_to_refund', 'already_returned',
  // Release 3.1: membership rules, phone for packages and memberships, services in use, points given back.
  'daily_limit', 'membership_held', 'phone_required', 'service_in_use', 'min_months', 'pause_too_long', 'pause_not_allowed',
  'already_given_back', 'no_points_used', 'invalid_rules', 'invalid_rule', 'invalid_items', 'invalid_benefit',
  // Special Hours (22 Dec 2026): bookings outside the hours, and the hours themselves.
  'salon_closed', 'salon_break', 'outside_hours', 'invalid_day_end', 'invalid_timezone', 'day_end_too_early', 'day_would_move',
  'invalid_hours', 'invalid_break', 'date_past', 'already_over',
  'branches_required',
  // A visit started by mistake (27 Dec 2026).
  'visit_has_bill', 'visit_is_ready', 'visit_is_done', 'visit_has_deposit',
  // Home Service (Release 4): the branch's areas, addresses, home visits and the cash stylists hold.
  'home_off', 'service_place', 'travel_outside_hours', 'fee_required', 'min_order', 'invalid_travel', 'pin_required',
  'branch_pin_required', 'invalid_area', 'address_required', 'invalid_address', 'too_many_addresses',
  'home_unavailable', 'outside_area', 'fee_changed', 'package_not_at_home', 'membership_not_at_home', 'stylist_required',
  'already_handed_in', 'own_cash',
  // Bring Your Data (Release 5).
  'import_running', 'currency_differs', 'no_rows', 'too_many_rows', 'invalid_import', 'invalid_rows', 'undo_closed',
  'consent_required', 'invalid_file', 'too_many_files', 'invalid_birthday', 'invalid_tags',
  // The Safe Way: only dates of papers, products instead of allergies, a reason from the list.
  'allergies_closed', 'papers_closed', 'avoid_first', 'reason_from_list',
  // Opening balances (Release 5B).
  'file_already_in', 'tax_answer_required', 'tax_check_required', 'opening_balance', 'not_opening_balance', 'too_much_given_back',
  // Pet Grooming (Release 6).
  'branch_has_bookings', 'branch_has_sales', 'invalid_group', 'invalid_input', 'manager_needed', 'not_a_pet_salon',
  'not_a_pet_service', 'package_size', 'pet_has_bookings', 'pet_not_found', 'pet_required', 'pet_twice',
  'size_required', 'too_many', 'too_many_pets', 'vaccination_needed',
  // Release 6B: a bather and a groomer, vans, and the tip they share.
  'invalid_share', 'no_bath_part', 'staff_required', 'one_person_van', 'visit_moves_together', 'groomer_required',
  'invalid_tip_share', 'tip_refunded', 'tip_paid_out',
  // A–Z fixes (25 Dec 2026): checks on a cash count, and a name for every tip.
  'empty_drawer_check', 'count_again', 'confirm_difference', 'owner_must_approve', 'tip_person_required', 'tip_has_name',
  // Release 7: add-ons, booking requests and the waitlist.
  'option_unavailable', 'option_one_only', 'option_required', 'already_answered', 'customer_required',
  // Release 7 C-1: the cancellation policy, and the one answer for "blocked" and "too many bookings".
  'please_call', 'policy_required', 'policy_changed', 'policy_words_required', 'policy_short',
  // Plans (22 Dec 2026): what Starter does not include, the people limit, choosing a plan, and commission paid.
  'plan_feature', 'plan_people', 'too_many_people', 'plan_change_waiting', 'old_price_ended', 'credit_over_price',
  'phone_missing', 'phone_other_country', 'country_paid', 'commission_already_paid', 'commission_in_payroll', 'unknown',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

const KNOWN = new Set<string>(ERROR_CODES);

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code);
  }
}

export function errorCode(error: unknown): ErrorCode {
  if (!error) return 'unknown';
  if (error instanceof AppError) return error.code;
  const e = error as { message?: unknown; code?: unknown };
  const message = typeof e.message === 'string' ? e.message : String(error);
  if (/failed to fetch|network request failed|networkerror|fetch failed|load failed/i.test(message)) {
    return 'no_internet';
  }
  // Gateway / auth / database timeouts and 5xx: the request reached a server that was too slow.
  const status = Number((error as { status?: unknown }).status);
  if (
    status >= 500 ||
    e.code === '57014' ||
    /timed out|statement timeout|deadline exceeded|upstream server|bad gateway|gateway timeout/i.test(message)
  ) {
    return 'server_busy';
  }
  if (/invalid login credentials/i.test(message)) return 'wrong_password';
  if (/banned/i.test(message)) return 'disabled';
  if (/already (been )?registered|user already exists/i.test(message)) return 'email_taken';
  if (status === 429 || /rate limit|too many requests|you can only request this after/i.test(message)) return 'rate_limited';
  if (/payload too large|exceeded the maximum allowed size/i.test(message)) return 'photo_too_large';
  if (/row-level security/i.test(message)) return 'not_allowed';
  if (/token has expired or is invalid|invalid otp|otp.*expired/i.test(message)) return 'invalid_code';
  if (/password should be|weak password/i.test(message)) return 'weak_password';
  const head = message.split(':')[0]!.trim();
  if (KNOWN.has(head)) return head as ErrorCode;
  if (e.code === '42501') return 'not_allowed';
  return 'unknown';
}

/** The extra detail after "code:" (e.g. the items that are short of stock). */
export function errorDetail(error: unknown): string | undefined {
  if (error instanceof AppError) return error.detail;
  const message = (error as { message?: unknown })?.message;
  if (typeof message !== 'string' || !message.includes(':')) return undefined;
  return message.slice(message.indexOf(':') + 1).trim() || undefined;
}

/** Edge Functions answer {error: code} with a non-2xx status. */
export async function functionError(error: unknown): Promise<AppError> {
  const context = (error as { context?: { json?: () => Promise<unknown> } })?.context;
  if (context?.json) {
    try {
      const body = (await context.json()) as { error?: string };
      if (body?.error && KNOWN.has(body.error)) return new AppError(body.error as ErrorCode);
    } catch {
      // fall through
    }
  }
  return new AppError(errorCode(error));
}

/** A cancelled visit gives the advance payment back the way it was paid: only cash in the drawer helps, not "another way". */
export const cancelError = (e: { message: string }) =>
  e.message.startsWith('not_enough_cash') ? { ...e, message: e.message.replace('not_enough_cash', 'not_enough_cash_to_cancel') } : e;
