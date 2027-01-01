import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ConfirmEmailBanner } from '@/features/auth/ConfirmEmail';
import { useWorkspace } from '@/features/auth/session';
import { useServicesChecked } from '@/features/catalog/api';
import { useBranchHours } from '@/features/hours/api';
import { useContact } from '@/features/landing/contact';
import { PrivacyNotice } from '@/features/legal/PrivacyNotice';
import { PlanBanner } from '@/features/plan/PlanBanner';
import { useAppointments } from '@/features/queue/api';
import { AlertsCard } from '@/features/webPush/AlertsCard';
import { countryName } from '@/lib/countries';
import { spacing, useTheme } from '@/theme';
import { Button, HeaderBand, Icon, Screen, Text, useTwoPane, type IconName } from '@/ui';

import { useGettingStarted } from './api';
import { greetingName } from './greeting';
import { HomeTop } from './HomeHeader';
import { hasSold, isNewSalon, mayDo, NEW_STEPS, newSalonDone, readPutOff, rememberSold, savePutOff, type NewStep } from './newSalon';
import { ListCard } from './parts';
import { withServicesChecked } from './setupSteps';

/** Where a new salon stands; null when Home is the usual one, undefined while that is being read. */
export function useNewSalon() {
  const { business, branch, role } = useWorkspace();
  const runs = role === 'owner' || role === 'manager';
  const [putOff, setPutOff] = useState(() => readPutOff(branch.id));
  const [sold] = useState(() => hasSold(branch.id));
  const asks = runs && putOff !== null && !sold;
  // The usual Home reads the same visits.
  const today = useAppointments(branch.id, business.timezone, 'today');
  const steps = useGettingStarted(branch.id, asks);
  const fresh = asks && steps.data?.first_sale === false;
  const checked = useServicesChecked(business.id, fresh);
  const hours = useBranchHours(branch.id, fresh);
  const selling = steps.data?.first_sale === true;
  useEffect(() => {
    if (selling) rememberSold(branch.id);
  }, [selling, branch.id]);
  if (!asks || (today.data && today.data.length > 0) || steps.isError || (steps.data && !fresh)) return null;
  if (!steps.data || checked.isPending || hours.isPending || today.isPending) return undefined;
  const known = withServicesChecked(steps.data, checked.isError ? undefined : checked.data) ?? steps.data;
  const done = newSalonDone(known, hours.isError || hours.data.week.length > 0);
  if (!isNewSalon(steps.data.first_sale, done, putOff)) return null;
  const save = (next: NewStep[] | null) => {
    savePutOff(branch.id, next);
    setPutOff(next);
  };
  return {
    done,
    putOff,
    putOffStep: (key: NewStep) => save([...putOff, key]),
    usualHome: () => save(null),
    refetch: () => void steps.refetch(),
  };
}

/** The Home of a new salon: what is done, the next steps with Not Now, or the first sale right away. */
export function NewSalonHome({ state }: { state: NonNullable<ReturnType<typeof useNewSalon>> }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { member, business, branch, role } = useWorkspace();
  const contact = useContact();
  const wide = useTwoPane();
  const count = NEW_STEPS.filter((s) => state.done[s.key]).length;
  const next = NEW_STEPS.find((s) => !state.done[s.key] && !state.putOff.includes(s.key) && mayDo(s.key, role))?.key;
  const hint = (key: NewStep) => (key === 'type' ? `${t(`auth.salonType.${branch.mode}`)} · ${countryName(business.country_code, i18n.language)}` : t(`home.newSalon.hints.${key}`));
  const progress = (
    <View style={styles.progress} testID="new-home-progress">
      <View style={styles.between}>
        <Text weight="semibold" color={wide ? 'text' : 'onHeader'}>
          {t('home.newSalon.almost')}
        </Text>
        <Text tabular color={wide ? 'textSecondary' : 'onHeaderMuted'}>
          {t('home.newSalon.of', { done: count, total: NEW_STEPS.length })}
        </Text>
      </View>
      <View style={styles.marks}>
        {NEW_STEPS.map((s, i) => (
          <View key={s.key} style={[styles.mark, { backgroundColor: i < count ? (wide ? colors.primary500 : colors.headerMark) : wide ? colors.track : colors.headerTrack }]} />
        ))}
      </View>
    </View>
  );
  const help = () => (contact.hasWhatsApp ? void Linking.openURL(contact.whatsappUrl(t('support.whatsappHelp', { salon: business.name, code: business.code }))) : router.push('/support'));

  return (
    <Screen
      insetBottom={false}
      background="gradient"
      width="full"
      onRefresh={state.refetch}
      header={<HeaderBand top={<HomeTop title={t('home.newSalon.welcome', { name: greetingName(member.display_name) })} />}>{wide ? null : progress}</HeaderBand>}
    >
      <View style={[styles.sections, wide && styles.narrow]} testID="new-home">
        <ConfirmEmailBanner />
        <PlanBanner />
        <PrivacyNotice />
        <AlertsCard stopped />
        {wide ? progress : null}
        <ListCard>
          {NEW_STEPS.map((s) => {
            const done = state.done[s.key];
            const mine = mayDo(s.key, role);
            const later = !done && state.putOff.includes(s.key);
            return (
              <View key={s.key} style={styles.step} testID={`new-step-${s.key}`}>
                <View style={[styles.tick, done ? { backgroundColor: colors.primary500, borderColor: colors.primary500 } : { borderColor: colors.fieldLine }]} accessibilityLabel={done ? t('home.newSalon.done') : undefined}>
                  {done ? <Icon name="check" size={18} color={colors.onAccent} /> : null}
                </View>
                <View style={styles.flex}>
                  <Text weight="semibold">{t(`home.newSalon.steps.${s.key}`)}</Text>
                  <Text variant="small" color="textSecondary">
                    {later ? t('home.newSalon.later') : done || mine ? hint(s.key) : t('home.newSalon.ownerDoes')}
                  </Text>
                </View>
                {done || !mine ? null : (
                  <View style={styles.actions}>
                    <Button
                      label={t(s.key === 'team' ? 'home.newSalon.add' : 'home.newSalon.open')}
                      size="md"
                      variant={s.key === next ? 'primary' : 'secondary'}
                      onPress={() => router.push(s.href)}
                      testID={`new-step-${s.key}-open`}
                    />
                    {later ? null : <Button label={t('home.setup.notNow')} size="sm" variant="ghost" onPress={() => state.putOffStep(s.key)} testID={`new-step-${s.key}-later`} />}
                  </View>
                )}
              </View>
            );
          })}
        </ListCard>
        <View style={[styles.start, { backgroundColor: colors.band, borderRadius: radius.card }]}>
          <Text variant="h3" color="onHeader">
            {t('home.newSalon.start')}
          </Text>
          <Text color="onHeaderMuted">{t('home.newSalon.startBody')}</Text>
          <Button label={t('home.quick.newSale')} variant="dark" onPress={() => router.push('/sale')} testID="new-home-sale" />
        </View>
        <View style={styles.pair}>
          {role === 'owner' ? <Tile icon="download" title={t('home.setup.bring')} body={t('home.newSalon.bringBody')} onPress={() => router.push('/settings/bring-data')} testID="home-setup-bring" /> : null}
          <Tile icon="messageCircle" title={t('home.newSalon.help')} body={t(contact.hasWhatsApp ? 'home.newSalon.helpWhatsApp' : 'home.newSalon.helpBody')} onPress={help} testID="new-home-help" />
        </View>
        <AlertsCard />
        <Button label={t('home.newSalon.usual')} variant="ghost" size="md" onPress={state.usualHome} testID="new-home-usual" />
      </View>
    </Screen>
  );
}

function Tile({ icon, title, body, onPress, testID }: { icon: IconName; title: string; body: string; onPress: () => void; testID: string }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      testID={testID}
      style={({ pressed }) => [styles.tile, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }, pressed && styles.pressed]}
    >
      <View style={[styles.icon, { backgroundColor: colors.primary50 }]}>
        <Icon name={icon} size={20} color={colors.primaryText} />
      </View>
      <View style={styles.words}>
        <Text weight="semibold">{title}</Text>
        <Text variant="small" color="textSecondary">
          {body}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sections: { gap: spacing.lg },
  narrow: { maxWidth: 720 },
  progress: { gap: spacing.sm },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  marks: { flexDirection: 'row', gap: 6 },
  mark: { flex: 1, height: 8, borderRadius: 4 },
  step: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.md, rowGap: spacing.sm, paddingVertical: spacing.md },
  tick: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 120, gap: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginStart: 'auto' },
  start: { padding: spacing.lg, gap: spacing.sm },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { flexGrow: 1, flexBasis: 140, borderWidth: 1, padding: spacing.md, gap: spacing.sm },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  words: { gap: 2 },
  pressed: { opacity: 0.7 },
});
