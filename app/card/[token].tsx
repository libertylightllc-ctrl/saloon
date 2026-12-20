import { useLocalSearchParams } from 'expo-router';

import { CardScreen } from '@/features/card/CardScreen';

/** saloqo.com/card/<token>: a customer's membership or loyalty card, open to whoever holds the link. */
export default function MemberCardLink() {
  const { token, view } = useLocalSearchParams<{ token: string; view?: string }>();
  // view=1: staff opened the card from her page (Open Card), so they see it instead of being sent to her profile.
  return <CardScreen token={String(token ?? '')} staffView={view === '1'} />;
}
