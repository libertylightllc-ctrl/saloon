import { useTranslation } from 'react-i18next';

import { DEFAULT_CATEGORY_KEYS } from '@/features/moneyout/labels';

const SYSTEM_ACCOUNTS = [
  'cash', 'card_clearing', 'wallet_clearing', 'bank', 'inventory', 'staff_advances', 'supplier_payable',
  'deposits_held', 'tips_payable', 'salaries_payable', 'vat_payable', 'tax2_payable', 'owner_equity', 'owner_drawings',
  'service_revenue', 'product_revenue', 'other_income', 'consumables_used', 'cost_of_goods_sold',
  'salaries_expense', 'commission_expense', 'cash_over_short', 'supplies_expense',
  // Gift cards and claimable tax (were shown by their English names), and Release 3's prepaid account.
  'gift_cards', 'vat_receivable', 'prepaid_customers',
  // Home Service (Release 4).
  'stylist_cash', 'travel_fees',
] as const;
const SOURCES = [
  'sale', 'refund', 'deposit', 'deposit_refund', 'deposit_forfeit', 'deposit_forfeit_reversal', 'opening_cash', 'opening_stock', 'brought_forward',
  'expense', 'expense_reversal', 'purchase_bill', 'purchase_bill_reversal', 'supplier_payment', 'cash_close',
  'tip_payout', 'stock_adjustment', 'stock_count', 'staff_advance', 'staff_advance_reversal', 'payroll', 'payroll_payment',
  'commission_payment', 'commission_payment_reversal',
  'cash_added', 'package_expiry', 'session_return', 'stylist_cash',
  // Opening balances (Release 5B).
  'opening_balance', 'import_undo', 'balance_cancel',
] as const;

/** System account and journal source names in the app language; the owner's own accounts keep their name. */
export function useLedgerLabels() {
  const { t } = useTranslation();
  return {
    account: (a: { system_key: string | null; name: string }) => {
      if (a.system_key && (SYSTEM_ACCOUNTS as readonly string[]).includes(a.system_key))
        return t(`accounts.names.${a.system_key as (typeof SYSTEM_ACCOUNTS)[number]}`);
      const category = a.system_key?.startsWith('exp_') ? a.system_key.slice(4) : null;
      if (category && (DEFAULT_CATEGORY_KEYS as readonly string[]).includes(category))
        return t(`expenses.categories.${category as (typeof DEFAULT_CATEGORY_KEYS)[number]}`);
      return a.name;
    },
    source: (kind: string) =>
      (SOURCES as readonly string[]).includes(kind) ? t(`accounts.sources.${kind as (typeof SOURCES)[number]}`) : kind,
  };
}
