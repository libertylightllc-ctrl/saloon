/**
 * Quick Sale's optional first row (owner, 23 Dec 2026): Choose Customer. The services they have prepaid then say so in
 * the grid, and the same customer is on the bill at checkout. A sale works as before without it.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { CustomerPicker, type PickedCustomer } from '@/features/customers/CustomerPicker';
import { customerNo } from '@/features/customers/number';
import { useTerms } from '@/features/mode/useTerms';
import { can } from '@/lib/permissions';
import { useTheme } from '@/theme';
import { Avatar, BottomSheet, Icon, IconButton, ListRow } from '@/ui';

export function SaleCustomerRow({
  customer,
  onCustomer,
}: {
  customer: PickedCustomer | null;
  onCustomer: (c: PickedCustomer | null) => void;
}) {
  const { t } = useTranslation();
  const terms = useTerms();
  const theme = useTheme();
  const { branch, role } = useWorkspace();
  const [open, setOpen] = useState(false);
  if (!can(role, 'viewCustomers')) return null;
  return (
    <>
      <ListRow
        leading={customer ? <Avatar name={customer.name} size={40} /> : <Icon name="user" size={20} color={theme.colors.primaryText} />}
        title={customer ? customer.name : terms.chooseCustomer}
        meta={
          customer
            ? [[customer.number ? customerNo(customer.number) : '', customer.visits === undefined ? '' : t('repeat.visitsCount', { count: customer.visits })].filter(Boolean).join(' · ')].filter(Boolean)
            : [t('sale.chooseCustomerHint')]
        }
        action={
          customer ? (
            <IconButton
              icon="x"
              variant="plain"
              size={36}
              accessibilityLabel={t('sale.removeCustomer', { context: branch.mode })}
              onPress={() => onCustomer(null)}
              testID="sale-customer-clear"
            />
          ) : undefined
        }
        chevron={!customer}
        onPress={() => setOpen(true)}
        testID="sale-customer"
      />
      <BottomSheet open={open} onClose={() => setOpen(false)} title={terms.chooseCustomer}>
        {open ? (
          <CustomerPicker
            value={null}
            onChange={(c) => {
              onCustomer(c);
              setOpen(false);
            }}
            guestName=""
            onGuestName={() => undefined}
            guest={false}
          />
        ) : null}
      </BottomSheet>
    </>
  );
}
