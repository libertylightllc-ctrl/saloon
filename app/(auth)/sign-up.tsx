import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Link, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { phoneHasSalon, signUpOwner } from '@/features/auth/api';
import { AuthShell } from '@/features/auth/AuthShell';
import { EmailQuestion } from '@/features/auth/EmailQuestion';
import { meantEmail } from '@/features/auth/emailTypo';
import { GoogleButton } from '@/features/auth/GoogleButton';
import { composePhone, PhoneField, phoneValueValid } from '@/features/auth/PhoneField';
import { PhoneTaken } from '@/features/auth/PhoneTaken';
import { SignUpDone } from '@/features/auth/SignUpDone';
import { track } from '@/lib/analytics';
import { errorCode } from '@/lib/errors';
import { usePageMeta } from '@/lib/pageMeta';
import { spacing } from '@/theme';
import { Button, CheckRow, FormError, FormTextField, Text } from '@/ui';

const schema = z.object({
  name: z.string().trim().min(2, 'validation.name'),
  email: z.string().trim().min(1, 'validation.required').email('validation.email'),
  // One password field with its show/hide eye (no "confirm"; website brief 3.2).
  password: z.string().min(8, 'validation.passwordMin'),
  phone: z.object({ dial: z.string(), number: z.string() }).refine(phoneValueValid, 'validation.mobile'),
  whatsappOk: z.boolean(),
  pilotCode: z.string().trim().max(40),
});

type Values = z.infer<typeof schema>;

/** Owner account. Setting up the salon comes next (the session gate opens /setup), with the salon type. */
export default function SignUp() {
  const { t } = useTranslation();
  const router = useRouter();
  usePageMeta(t('meta.signUp.title'), t('meta.signUp.description'));
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', password: '', phone: { dial: '971', number: '' }, whatsappOk: false, pilotCode: '' },
  });
  const signUp = useMutation({
    mutationFn: (v: Values) => {
      const phone = composePhone(v.phone);
      return signUpOwner(v.name, v.email, v.password, phone ? { phone, whatsappOk: v.whatsappOk } : undefined, v.pilotCode);
    },
    onSuccess: (outcome) => {
      if (outcome !== 'already_registered') track('signup_completed');
    },
  });
  // Analytics (brief 4.7): the first time the visitor types their name, email or password (the country code changes
  // by itself, so it does not count).
  const { dirtyFields } = form.formState;
  const started = Boolean(dirtyFields.name || dirtyFields.email || dirtyFields.password);
  useEffect(() => {
    if (started) track('signup_started');
  }, [started]);
  // A number an open salon already has (owner's fix list C4) is asked about once; going on signs up as usual.
  const [taken, setTaken] = useState<string | null>(null);
  const [goOn, setGoOn] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const phoneNow = composePhone(useWatch({ control: form.control, name: 'phone' }));
  // An address that looks mistyped is asked about once (owner, 29 Dec 2026); it can stay as typed.
  const [askedEmail, setAskedEmail] = useState<string | null>(null);
  const emailNow = useWatch({ control: form.control, name: 'email' }).trim().toLowerCase();
  const [keptEmail, setKeptEmail] = useState<string | null>(null);
  const submitWith = (kept: string | null) => form.handleSubmit(async (values) => {
    const typed = values.email.trim().toLowerCase();
    if (kept !== typed && meantEmail(typed)) return setAskedEmail(typed);
    const phone = composePhone(values.phone);
    if (phone && phone !== goOn) {
      setChecking(true);
      const known = await phoneHasSalon(phone);
      setChecking(false);
      if (known) return setTaken(phone);
    }
    signUp.mutate(values);
  });
  const submit = submitWith(keptEmail);
  // "Have a pilot code?" (full update, Phase 5/6): the field shows only when asked for.
  const [pilot, setPilot] = useState(false);
  // One line only (full update brief, Phase 5): free to start, no card, no auto-renewal — no number of days.
  const offer = t('auth.signUp.offer');

  // Back: where the visitor came from, else the home page (not sign-in; brief 1.4).
  const back = () => (router.canGoBack() ? router.back() : router.replace('/welcome'));

  // No session yet (email confirmation on): "check your inbox", or this address already has an account.
  if (signUp.data === 'check_email' || signUp.data === 'already_registered') {
    return (
      <AuthShell title={t('auth.signUp.title')} onBack={back} panel="signUp">
        <SignUpDone outcome={signUp.data} email={form.getValues('email').trim().toLowerCase()} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t('auth.signUp.title')} offer={offer} onBack={back} panel="signUp">
      <View style={styles.form}>
        <GoogleButton />
        <FormTextField control={form.control} name="name" label={t('auth.fields.yourName')} autoComplete="name" />
        <FormTextField
          control={form.control}
          name="email"
          label={t('auth.fields.email')}
          placeholder={t('auth.fields.emailPlaceholder')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
        />
        <FormTextField
          control={form.control}
          name="password"
          label={t('auth.fields.password')}
          hint={t('auth.fields.passwordHint')}
          secureTextEntry
          autoComplete="new-password"
          onSubmitEditing={submit}
        />
        <Controller
          control={form.control}
          name="phone"
          render={({ field, fieldState }) => (
            <PhoneField
              value={field.value}
              onChange={field.onChange}
              label={t('auth.phone.label')}
              hint={t('auth.phone.hint')}
              error={fieldState.error?.message ? t(fieldState.error.message as 'validation.mobile') : undefined}
              testID="field-phone"
            />
          )}
        />
        <Controller
          control={form.control}
          name="whatsappOk"
          render={({ field }) => (
            <CheckRow label={t('auth.phone.whatsappOk')} value={field.value} onChange={field.onChange} testID="sign-up-whatsapp-ok" />
          )}
        />
        {pilot ? (
          <FormTextField
            control={form.control}
            name="pilotCode"
            label={t('plan.pilot.field')}
            hint={t('auth.signUp.pilotHint')}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={40}
          />
        ) : (
          <Button variant="ghost" size="sm" label={t('plan.pilot.link')} onPress={() => setPilot(true)} testID="sign-up-pilot" />
        )}
        <FormError error={signUp.error} />
        {signUp.error && errorCode(signUp.error) === 'email_taken' ? (
          <Text variant="small" color="textSecondary" testID="sign-up-add-branch">
            {t('auth.alreadyRegistered.addBranch')}
          </Text>
        ) : null}
        {askedEmail && askedEmail === emailNow ? (
          <EmailQuestion
            meant={meantEmail(askedEmail)!}
            onYes={() => {
              form.setValue('email', meantEmail(askedEmail)!, { shouldValidate: true });
              setAskedEmail(null);
              void submitWith(null)();
            }}
            onNo={() => {
              setKeptEmail(askedEmail);
              setAskedEmail(null);
              void submitWith(askedEmail)();
            }}
          />
        ) : null}
        {taken && taken === phoneNow ? (
          <PhoneTaken
            onContinue={() => {
              setGoOn(taken);
              setTaken(null);
              signUp.mutate(form.getValues());
            }}
          />
        ) : null}
        <Button label={t('auth.signUp.action')} onPress={submit} loading={signUp.isPending || checking} testID="sign-up-submit" />
        <View style={styles.haveAccount}>
          <Text color="textSecondary">{t('auth.signUp.haveAccount')}</Text>
          <Link href="/sign-in" asChild>
            <Button variant="ghost" size="sm" label={t('auth.signUp.signIn')} testID="sign-up-to-sign-in" />
          </Link>
        </View>
        <Text variant="small" color="textSecondary" align="center">
          {t('legal.agree')}
        </Text>
        <View style={styles.legal}>
          <Link href="/terms" asChild>
            <Button variant="ghost" size="sm" label={t('legal.terms.title')} testID="sign-up-terms" />
          </Link>
          <Link href="/privacy" asChild>
            <Button variant="ghost" size="sm" label={t('legal.privacy.title')} testID="sign-up-privacy" />
          </Link>
        </View>
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  legal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  haveAccount: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
