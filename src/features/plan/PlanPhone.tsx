import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { composePhone, PhoneField, phoneValueValid, type PhoneValue } from '@/features/auth/PhoneField';
import { countryOf } from '@/lib/countries';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';
import { Button, Card, FormError, Text } from '@/ui';

import { planKey } from './api';

/**
 * A lower price asks for the owner's mobile from the salon's country (22 Dec 2026): why, the field to add or change it,
 * and a way to write to us. Shown only when the price is a lower one and the number is missing or from elsewhere.
 */
export function PlanPhone({ businessId, country, state }: { businessId: string; country: string; state: 'missing' | 'other_country' }) {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useQueryClient();
  const [phone, setPhone] = useState<PhoneValue>({ dial: (countryOf(country)?.dial ?? '').replace(/\D/g, ''), number: '' });
  const [tried, setTried] = useState(false);
  const valid = Boolean(phone.number.trim()) && phoneValueValid(phone);
  const save = useMutation({
    mutationFn: async () => {
      // The answer about WhatsApp messages stays as it was.
      const { data } = await supabase.from('owner_contacts').select('whatsapp_ok').maybeSingle();
      const { error } = await supabase.rpc('save_owner_contact', {
        p_phone: composePhone(phone),
        p_whatsapp_ok: data?.whatsapp_ok ?? false,
      });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: planKey(businessId) }),
  });
  return (
    <Card variant="outlined" style={styles.card} testID="plan-phone">
      <Text>{t(state === 'missing' ? 'errors.phone_missing' : 'errors.phone_other_country')}</Text>
      <PhoneField
        value={phone}
        onChange={setPhone}
        label={t('booking.fields.phone')}
        keepDial
        error={tried && !valid ? t('validation.mobile') : undefined}
        testID="plan-phone-field"
      />
      <FormError error={save.error} />
      <Button
        label={t('plan.choose.addPhone')}
        icon="phone"
        loading={save.isPending}
        onPress={() => {
          setTried(true);
          if (valid) save.mutate();
        }}
        testID="plan-phone-save"
      />
      <Button label={t('support.contactTitle')} icon="messageCircle" variant="outline" onPress={() => router.push('/support')} />
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: spacing.md } });
