/**
 * A package on the customer page (Release 3, redrawn in Release 3.1 part E): its badge, each service's sessions left
 * as "9 of 10 left" with a bar, how long it is valid, who shares it, and the steps on it (refund unused sessions, new
 * end date, a WhatsApp reminder when it ends soon, who can use it).
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { can } from '@/lib/permissions';
import { labelled } from '@/lib/punctuation';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, Text } from '@/ui';

import type { CustomerPackage } from '../balances';
import type { PrepaidStep } from '../PrepaidSteps';
import { BadgePill } from './BadgePill';
import { LeftBar } from './LeftBar';
import { packageBadge, withLeft } from './look';

export function PackageCard({
  k,
  customerId,
  onStep,
  remind,
}: {
  k: CustomerPackage;
  customerId: string;
  onStep: (step: PrepaidStep) => void;
  /** The WhatsApp reminder button (null without a phone). */
  remind: (text: string, testID: string) => ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const { role } = useWorkspace();
  const mine = k.holder_id === customerId;
  const running = k.status === 'active';
  const day = (d: string) => dates.day(d, 'd MMM yyyy');
  const say = (label: string, value: string) => labelled(label, value, i18n.language);
  return (
    <Card variant="outlined" style={styles.card} testID={`customer-package-${k.name}`}>
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.flex}>
          {k.name}
        </Text>
        <BadgePill look={packageBadge(k)} testID={`package-badge-${k.name}`} />
      </View>
      {k.items.map((i) => (
        <LeftBar
          key={i.id}
          label={say(i.name, k.imported ? t('prepaid.common.countLeft', { count: i.left }) : t('prepaid.common.leftOf', withLeft({ total: i.sessions }, i.left)))}
          left={i.left}
          total={i.sessions}
          testID={`package-left-${i.name}`}
        />
      ))}
      <Text variant="small" color="textSecondary">
        {[
          k.imported ? t('openingBalance.broughtIn', { date: day(k.starts_on) }) : null,
          k.valid_until
            ? t('prepaid.common.validUntil', { date: day(k.valid_until) })
            : t('prepaid.common.noExpiry'),
          mine ? null : t('prepaid.packages.sharedBy', { name: k.holder_name }),
          mine && k.users.length
            ? say(t('prepaid.packages.whoCanUse'), k.users.map((u) => u.name).join(', '))
            : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {k.terms ? (
        <Text variant="small" testID={`package-terms-${k.name}`}>
          {say(t('card.terms'), k.terms)}
        </Text>
      ) : null}
      {mine ? (
        <View style={styles.actions}>
          {running && !k.imported && can(role, 'refund') && k.items.some((i) => i.left > 0) ? (
            <Button
              label={t('prepaid.packages.refundUnused')}
              size="sm"
              variant="secondary"
              onPress={() => onStep({ kind: 'refund', pkg: k })}
              testID="package-refund"
            />
          ) : null}
          {running && k.imported && can(role, 'managePrepaid') ? (
            <Button
              label={t('openingBalance.cancel')}
              size="sm"
              variant="secondary"
              onPress={() => onStep({ kind: 'cancelBalance', pkg: k })}
              testID="package-cancel-balance"
            />
          ) : null}
          {k.status !== 'refunded' && k.status !== 'cancelled' && k.valid_until && can(role, 'managePrepaid') ? (
            <Button
              label={t('prepaid.packages.newEndDate')}
              size="sm"
              variant="secondary"
              onPress={() => onStep({ kind: 'extend', pkg: k })}
              testID="package-extend"
            />
          ) : null}
          {running && k.ends_soon && k.valid_until
            ? remind(
                t('prepaid.receipt.packageEnds', {
                  package: k.name,
                  date: day(k.valid_until),
                  count: k.items.reduce((n, i) => n + i.left, 0),
                }),
                'package-remind',
              )
            : null}
          {running && k.shareable && can(role, 'sharePackage') ? (
            <Button
              label={t('prepaid.packages.whoCanUse')}
              size="sm"
              variant="secondary"
              onPress={() => onStep({ kind: 'share', pkg: k })}
              testID="package-share"
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
});
