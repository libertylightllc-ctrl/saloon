/**
 * Under each membership on the customer page (Release 3.1, H 32): when it started and who sold it where, the months
 * paid (each with its sale and receipt number, a link to the sale), its terms, and the salon's own notes on it.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { labelled } from '@/lib/punctuation';
import { useDates } from '@/lib/useDates';
import { spacing, useTheme } from '@/theme';
import { Button, FormError, Icon, StatusPill, Text, TextField } from '@/ui';

import type { CustomerMembership, MembershipPeriod } from '../balances';
import { useSetMembershipNotes } from './api';
import { periodDays } from './look';

/** Months shown before "More". */
const FIRST = 3;

export function MembershipDetails({ m }: { m: CustomerMembership }) {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const theme = useTheme();
  const [all, setAll] = useState(false);
  const periods = all ? m.periods : m.periods.slice(0, FIRST);
  const soldBy =
    m.sold_by && m.branch_name
      ? t('prepaid.member.soldBy', { name: m.sold_by, branch: m.branch_name })
      : null;
  return (
    <View
      style={[styles.details, { borderTopColor: theme.colors.divider }]}
      testID={`membership-details-${m.name}`}
    >
      <Text variant="small" color="textSecondary">
        {[t('prepaid.member.started', { date: dates.day(m.starts_on, 'd MMM yyyy') }), soldBy]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {m.periods.length ? (
        <View style={styles.block}>
          <Text variant="small" weight="semibold">
            {labelled(t('prepaid.member.monthsPaid'), String(m.months_paid), i18n.language)}
          </Text>
          {periods.map((p) => (
            <PeriodRow key={p.id} p={p} />
          ))}
          {m.periods.length > FIRST ? (
            <View style={styles.row}>
              <Button
                label={all ? t('common.close') : t('common.more')}
                icon={all ? undefined : 'chevronDown'}
                size="sm"
                variant="ghost"
                onPress={() => setAll(!all)}
                testID={`membership-periods-more-${m.name}`}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      {m.terms ? (
        <Text variant="small">{labelled(t('card.terms'), m.terms, i18n.language)}</Text>
      ) : null}
      <Notes m={m} />
    </View>
  );
}

/** "1 Dec – 31 Dec 2026 · AED 300.00", its receipt number, and a tap to its sale (for who may see sales). */
function PeriodRow({ p }: { p: MembershipPeriod }) {
  const { t } = useTranslation();
  const dates = useDates();
  const theme = useTheme();
  const router = useRouter();
  const { role, rules } = useWorkspace();
  const { from, to } = periodDays(p);
  const open = can(role, 'viewSales', rules);
  const body = (
    <>
      <Text variant="small" tabular style={styles.flex}>
        {`${dates.day(from, 'd MMM')} – ${dates.day(to, 'd MMM yyyy')} · ${formatMoney(p.paid_minor)}`}
      </Text>
      {p.refunded ? <StatusPill tone="neutral" label={t('receipt.refunded')} /> : null}
      {p.receipt_no ? (
        <Text variant="small" color={open ? 'primaryText' : 'textSecondary'} tabular>
          {p.receipt_no}
        </Text>
      ) : null}
      {open ? <Icon name="chevronRight" size={16} color={theme.colors.textSecondary} /> : null}
    </>
  );
  if (!open) return <View style={styles.period}>{body}</View>;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/sales/[id]', params: { id: p.sale_id } })}
      accessibilityRole="link"
      style={({ pressed }) => [styles.period, pressed && styles.pressed]}
      testID={`membership-period-${p.receipt_no ?? p.id}`}
    >
      {body}
    </Pressable>
  );
}

/** The salon's notes on this membership; whoever edits customers writes them (set_membership_notes). */
function Notes({ m }: { m: CustomerMembership }) {
  const { t } = useTranslation();
  const { business, branch, role } = useWorkspace();
  const save = useSetMembershipNotes(business.id, branch.id);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(m.notes ?? '');
  const may = can(role, 'manageCustomers');
  if (!m.notes && !may) return null;
  if (editing) {
    return (
      <View style={styles.block}>
        <TextField
          label={t('prepaid.member.notes')}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={500}
          testID={`membership-notes-field-${m.name}`}
        />
        <FormError error={save.error} />
        <View style={styles.row}>
          <Button
            label={t('common.cancel')}
            size="sm"
            variant="ghost"
            onPress={() => setEditing(false)}
          />
          <Button
            label={t('common.save')}
            size="sm"
            loading={save.isPending}
            onPress={() =>
              save.mutate({ id: m.id, notes: text }, { onSuccess: () => setEditing(false) })
            }
            testID={`membership-notes-save-${m.name}`}
          />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.notes}>
      <View style={styles.flex}>
        <Text variant="small" color="textSecondary">
          {t('prepaid.member.notes')}
        </Text>
        {m.notes ? <Text testID={`membership-notes-${m.name}`}>{m.notes}</Text> : null}
      </View>
      {may ? (
        <Button
          label={t('common.edit')}
          icon="pencil"
          size="sm"
          variant="ghost"
          onPress={() => {
            setText(m.notes ?? '');
            setEditing(true);
          }}
          testID={`membership-notes-edit-${m.name}`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  details: {
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
  block: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  period: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  pressed: { opacity: 0.6 },
  notes: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
