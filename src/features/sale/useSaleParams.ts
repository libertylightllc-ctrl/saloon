/**
 * What Quick Sale is opened with: a customer (`customer`, `customerName`, from their page), a tab (`sell=package` or
 * `sell=membership` opens Packages & Memberships, Release 3.1) and an item (`item=gift_card` opens Custom Item on the
 * gift card, from the Gift Cards page). Each acts once when it arrives; `clear` takes them all off the address.
 */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import type { PickedCustomer } from '@/features/customers/CustomerPicker';
import { supabase } from '@/lib/supabase';

interface SaleParams {
  appointment?: string;
  customer?: string;
  customerName?: string;
  sell?: string;
  item?: string;
}

/** A customer opened by id only: their name, for the checkout's chip. */
function useCustomerName(id: string | null) {
  return useQuery({
    enabled: Boolean(id),
    queryKey: ['sale-customer-name', id],
    queryFn: async (): Promise<string> => {
      const { data, error } = await supabase
        .from('customers')
        .select('name')
        .eq('id', id!)
        .single();
      if (error) throw error;
      return data.name;
    },
  }).data;
}

export function useSaleParams(on: {
  customer: (c: PickedCustomer) => void;
  prepaid: () => void;
  giftCard: () => void;
}) {
  const router = useRouter();
  const params = useLocalSearchParams<Record<keyof SaleParams, string>>() as SaleParams;
  const [seen, setSeen] = useState<Omit<SaleParams, 'appointment' | 'customerName'>>({});
  const named = useCustomerName(
    params.customer && !params.customerName && !params.appointment ? params.customer : null,
  );
  // State adjusted during render when the address changes (no effect round-trip).
  if (params.customer !== seen.customer || params.sell !== seen.sell || params.item !== seen.item) {
    setSeen({ customer: params.customer, sell: params.sell, item: params.item });
    if (params.customer && params.customer !== seen.customer && !params.appointment) {
      on.customer({ id: params.customer, name: params.customerName ?? '' });
    }
    if ((params.sell === 'package' || params.sell === 'membership') && params.sell !== seen.sell)
      on.prepaid();
    if (params.item === 'gift_card' && params.item !== seen.item) on.giftCard();
  }
  return {
    appointment: params.appointment,
    /** The customer's name when the address gave only their id. */
    customerName: (id: string) => (id === params.customer ? named : undefined),
    clear: () => {
      if (params.appointment || params.customer || params.sell || params.item) {
        router.setParams({
          appointment: undefined,
          customer: undefined,
          customerName: undefined,
          sell: undefined,
          item: undefined,
        });
      }
    },
  };
}
