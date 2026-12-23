import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useThemeMode } from '@/theme';

/** Words that follow the mode: Barber/Stylist, Chair/Station… (01-PRODUCT §1.2). */
export function useTerms() {
  const { mode } = useThemeMode();
  const { t } = useTranslation();
  return useMemo(
    () => ({
      staff: t(`terms.staff.${mode}`),
      staffPlural: t(`terms.staffPlural.${mode}`),
      station: t(`terms.station.${mode}`),
      shop: t(`terms.shop.${mode}`),
      anyStaff: t(`terms.anyStaff.${mode}`),
      // A pet salon's customers are Pet Parents (Release 6).
      ...(mode === 'pets'
        ? { customer: t('pets.parent'), customers: t('pets.parents'), addCustomer: t('pets.addParent'), chooseCustomer: t('pets.chooseParent'), noCustomers: t('pets.noParents') }
        : { customer: t('customers.profile'), customers: t('tabs.customers'), addCustomer: t('customers.add'), chooseCustomer: t('sale.chooseCustomer'), noCustomers: t('customers.empty') }),
    }),
    [mode, t],
  );
}
