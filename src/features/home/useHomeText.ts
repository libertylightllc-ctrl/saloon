/** Distances and fees in words: "6.0 km", "AED 3.00 per km", "Within 10.0 km". */
import { useTranslation } from 'react-i18next';

import { formatMoney, type CurrencyCode, type Minor } from '@/lib/money';

import { shownDistance, usesMiles } from './geo';

export function useHomeText(country: string) {
  const { t } = useTranslation();
  const miles = usesMiles(country);
  const distance = (metres: number) => {
    const { n, unit } = shownDistance(metres, miles);
    return t(`homeVisits.distance.${unit}`, { n });
  };
  const fee = (kind: string, amount: Minor, currency?: CurrencyCode) =>
    kind === 'per_km' || kind === 'per_mile'
      ? t(`homeVisits.fee.${kind}`, { amount: formatMoney(amount, currency) })
      : formatMoney(amount, currency);
  return { miles, distance, fee };
}
