import type { Href } from 'expo-router';

/** Where tapping a notification (in the list or a push) takes you. */
export function notificationHref(n: { type: string; entity_type: string | null; entity_id: string | null; data: Record<string, unknown> }): Href {
  switch (n.entity_type) {
    case 'appointment':
      // The queue, with that booking on top (AlertVisit).
      return n.entity_id ? { pathname: '/queue', params: { visit: n.entity_id } } : '/queue';
    case 'approval':
      return '/approvals';
    case 'attendance':
      return '/attendance';
    case 'employee':
      return n.entity_id ? { pathname: '/staff/[id]', params: { id: n.entity_id } } : '/staff';
    case 'team':
      return '/staff/logins';
    case 'cash_closing':
      return typeof n.data.date === 'string' ? { pathname: '/cash-closing/[date]', params: { date: n.data.date } } : '/cash-closing';
    case 'delivery':
      return n.entity_id ? { pathname: '/deliveries/[id]', params: { id: n.entity_id } } : '/deliveries';
    case 'inventory_item':
      return n.entity_id ? { pathname: '/inventory/[id]', params: { id: n.entity_id } } : '/inventory';
    case 'period':
      return '/accounts/close-period';
    case 'purchase_bill':
      return n.entity_id ? { pathname: '/purchases/[id]', params: { id: n.entity_id } } : '/purchases';
    case 'payroll_run':
      return '/payroll';
    case 'sale':
      return n.entity_id ? { pathname: '/sales/[id]', params: { id: n.entity_id } } : '/sales';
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
