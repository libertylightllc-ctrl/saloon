/**
 * Send Booking Link on the customer's page (Release 7 B-1): the team chooses services and a person, and WhatsApp opens on
 * their own phone with a message in the customer's language. The customer picks the time on the booking page. The link
 * holds no name and no phone number.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { bookingUrl, useBookingPage, type BookingPage } from '@/features/booking/api';
import { ServiceList, StaffChips } from '@/features/booking/BookingPickers';
import { choiceQuery } from '@/features/booking/linkChoice';
import { messageLanguage, salonName, whatsAppUrl } from '@/features/queue/bookingMessage';
import { copyMessage } from '@/features/queue/messageApi';
import { waNumber } from '@/features/sales/whatsappText';
import { dialCodeOf } from '@/lib/countries';
import { isCurrency } from '@/lib/currencies';
import { i18n, isolateForRtl, loadLanguage } from '@/lib/i18n';
import { NBSP, spacesPunctuation } from '@/lib/punctuation';
import { spacing } from '@/theme';
import { BottomSheet, Button, Card, EmptyState, QueryState, SectionHeader, Text, useToast } from '@/ui';

import { useCustomerFlags } from './flags';

interface Who {
  id: string;
  name: string;
  phone: string | null;
  language?: string | null;
}

/** The branch's booking page, when online booking is on. */
export const bookingSlug = (branch: { settings: unknown; booking_slug: string | null }) =>
  (branch.settings as Record<string, unknown>).online_booking === true ? branch.booking_slug : null;

export function SendBookingLink({ customer }: { customer: Who }) {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const [open, setOpen] = useState(false);
  const slug = bookingSlug(branch);
  if (!slug) return null;
  return (
    <>
      <Button label={t('bookLink.title')} icon="link" variant="secondary" size="md" onPress={() => setOpen(true)} testID="customer-booking-link" />
      <BottomSheet open={open} onClose={() => setOpen(false)} title={t('bookLink.title')}>
        {open ? <Choose customer={customer} slug={slug} /> : null}
      </BottomSheet>
    </>
  );
}

/** What the booking page itself offers, so the customer finds everything that was chosen. */
function Choose({ customer, slug }: { customer: Who; slug: string }) {
  const page = useBookingPage(slug);
  const { t } = useTranslation();
  return (
    <QueryState query={page} isEmpty={(p) => !p} empty={<EmptyState illustration="no-results" message={t('booking.notFound')} />}>
      {(p) => <LinkForm customer={customer} slug={slug} page={p!} />}
    </QueryState>
  );
}

function LinkForm({ customer, slug, page }: { customer: Who; slug: string; page: BookingPage }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const [services, setServices] = useState<string[]>([]);
  const [staff, setStaff] = useState<string | null>(null);
  const blocked = (useCustomerFlags(branch.id, [customer.id]).get(customer.id) ?? []).some((f) => f.kind === 'blocked');
  const language = messageLanguage({ language: customer.language ?? null, receipt_language: branch.receipt_language });
  // The customer's words, ready before the tap: browsers open WhatsApp only straight from it.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    void loadLanguage(language).then(() => on && setReady(true));
    return () => {
      on = false;
    };
  }, [language]);
  const to = waNumber(customer.phone, dialCodeOf(business.country_code));
  const text = () => {
    const say = i18n.getFixedT(language);
    const salon = isolateForRtl(salonName({ business_name: business.name, branch_name: branch.name }), language) as string;
    const colon = spacesPunctuation(language) ? `${NBSP}:` : ':';
    // The link alone on its line, so WhatsApp sees it whole.
    return [say('bookingMessage.text.hello', { name: customer.name }), `${say('bookLink.message', { salon })}${colon}\n${bookingUrl(slug)}${choiceQuery({ services, staff })}`, say('bookingMessage.text.bye')].join('\n\n');
  };
  return (
    <View style={styles.stack} testID="booking-link">
      <Text color="textSecondary">{t('bookLink.hint')}</Text>
      {blocked ? (
        <Card variant="tinted" testID="booking-link-blocked">
          <Text>{t('bookLink.blocked')}</Text>
        </Card>
      ) : null}
      <SectionHeader title={t('booking.steps.services')} />
      <ServiceList
        page={page}
        currency={isCurrency(page.salon.currency) ? page.salon.currency : 'USD'}
        picked={services}
        onToggle={(id) => setServices((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]))}
        person={staff}
      />
      {page.staff.length ? (
        <>
          <SectionHeader title={t('booking.steps.staff')} />
          <StaffChips page={page} value={staff} onChange={setStaff} />
        </>
      ) : null}
      <Button label={t('sale.sendWhatsApp')} icon="messageCircle" disabled={!to || !ready} onPress={() => void Linking.openURL(whatsAppUrl(to, text()))} testID="booking-link-send" />
      <Button
        label={t('bookingMessage.copy')}
        icon="copy"
        variant="outline"
        disabled={!ready}
        onPress={() => void copyMessage(text()).then((how) => how === 'copied' && toast(t('bookingMessage.copied')))}
        testID="booking-link-copy"
      />
      {to ? null : <Text variant="small" color="textSecondary">{t('bookingMessage.noPhone')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
