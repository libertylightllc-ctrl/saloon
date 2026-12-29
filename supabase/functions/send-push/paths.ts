// Copied by scripts/push-words.mjs from src/features/notifications/paths.ts: do not edit by hand.
/**
 * Where tapping a website notification takes you (Web Push brief, 16 Dec 2026): the same screen as tapping the alert
 * in the app (./links.ts), as an address. No imports: scripts/push-words.mjs copies this file into the push sender
 * (supabase/functions/send-push/paths.ts), and pushWords.test.ts fails while the copy differs or the two disagree.
 */
export function notificationPath(n: {
  entity_type: string | null;
  entity_id: string | null;
  data: Record<string, unknown>;
}): string {
  const id = n.entity_id ? encodeURIComponent(n.entity_id) : null;
  switch (n.entity_type) {
    case 'appointment':
      return id ? `/queue?visit=${id}` : '/queue';
    case 'approval':
      return '/approvals';
    case 'attendance':
      return '/attendance';
    case 'cash_closing':
      return typeof n.data.date === 'string'
        ? `/cash-closing/${encodeURIComponent(n.data.date)}`
        : '/cash-closing';
    case 'delivery':
      return id ? `/deliveries/${id}` : '/deliveries';
    case 'inventory_item':
      return id ? `/inventory/${id}` : '/inventory';
    case 'period':
      return '/accounts/close-period';
    case 'purchase_bill':
      return id ? `/purchases/${id}` : '/purchases';
    case 'payroll_run':
      return '/payroll';
    case 'sale':
      return id ? `/sales/${id}` : '/sales';
    case 'compliance_document':
      return '/compliance';
    case 'support':
      return '/support';
    case 'support_console':
      return '/console?tab=support';
    case 'plan':
      return '/plan';
    case 'leave':
      return '/leave';
    case 'pet_vaccinations':
      return '/vaccinations';
    case 'pet_reminders':
      return '/pets-due';
    case 'waitlist':
      return '/waitlist';
    case 'import_request':
      return '/settings/bring-data';
    default:
      return '/';
  }
}
