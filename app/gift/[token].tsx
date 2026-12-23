import { useLocalSearchParams } from 'expo-router';

import { GiftCardPage } from '@/features/giftCards/GiftCardPage';

/** saloqo.com/gift/<token>: a gift card's page, open to whoever holds the link. */
export default function GiftCardLink() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return <GiftCardPage token={String(token ?? '')} />;
}
