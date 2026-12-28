import { useLocalSearchParams } from 'expo-router';

import { BookingScreen } from '@/features/booking/BookingScreen';

/** saloqo.com/b/<link>: a salon's online booking page, open to everyone. */
export default function BookingLink() {
  const { slug, from, s, w } = useLocalSearchParams<{ slug: string; from?: string; s?: string; w?: string }>();
  // From a customer's own booking (Release 6): their pets can be picked again.
  const link = /^[A-Za-z0-9_-]{24}$/.test(String(from ?? '')) ? String(from) : null;
  return <BookingScreen slug={String(slug ?? '').toLowerCase()} link={link} asked={{ s, w }} />;
}
