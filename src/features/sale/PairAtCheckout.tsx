/**
 * Checkout at a pet salon (Release 6B): who bathed and who groomed each pet, so each gets their part of the commission.
 * "Who groomed?" is asked before saving when only the bather is known. A manager or the owner may change the bath's part
 * for this sale.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { bathPeople, groomPeople, nameOf } from '@/features/pets/pair';
import { PeopleRow } from '@/features/pets/PairPicker';
import type { Employee } from '@/features/queue/api';
import { WholeField } from '@/features/prepaid/fields';
import { spacing } from '@/theme';
import { Button, Card, Text } from '@/ui';

import type { BasketLine } from './basket';
import { isPair, type PairGroup } from './pairLines';

export function PairAtCheckout({ groups, people, staff, canShare, onLines }: {
  groups: PairGroup[];
  people: readonly Employee[];
  /** On a groomer's or bather's own phone only "Who groomed?" is asked; the rest is the front desk's. */
  staff: boolean;
  canShare: boolean;
  onLines: (update: (lines: BasketLine[]) => BasketLine[]) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const change = (g: PairGroup, set: Partial<BasketLine>) =>
    onLines((all) => all.map((l) => (g.lines.some((x) => x.key === l.key) ? { ...l, ...set } : l)));
  return (
    <>
      {groups.map((g) => {
        const missing = g.batherId !== null && g.groomerId === null;
        const editing = !staff && open === g.key;
        const groomer = nameOf(people, g.groomerId);
        return (
          <Card key={g.key} variant="outlined" style={styles.card} testID={`pair-${g.pet}`}>
            <Text variant="bodyStrong">{g.pet ? `${g.pet} · ${t('pets.pair.title')}` : t('pets.pair.title')}</Text>
            {isPair(g) ? (
              <>
                <Text testID="pair-people">{`${t('pets.pair.bath')}: ${nameOf(people, g.batherId) ?? '…'} · ${t('pets.pair.groom')}: ${groomer ?? '…'}`}</Text>
                {editing ? null : g.lines.map((l) => (
                  <Text key={l.key} variant="small" color="textSecondary">
                    {t('pets.sale.parts', { name: l.name, bath: l.bps / 100, groom: (10_000 - l.bps) / 100 })}
                  </Text>
                ))}
              </>
            ) : missing ? null : (
              <Text color="textSecondary">{groomer ? t('pets.pair.doesAll', { name: groomer }) : t('pets.sale.onePerson')}</Text>
            )}
            {editing ? (
              <PeopleRow
                label={t('pets.sale.whoBathed')}
                any={t('pets.sale.nobodyElse')}
                people={bathPeople(people)}
                value={g.batherId}
                onPick={(batherId) => change(g, { batherId })}
                testID="pair-bather"
              />
            ) : null}
            {g.asks && (missing || editing || staff) ? (
              <PeopleRow
                label={t('pets.sale.whoGroomed')}
                any={null}
                people={groomPeople(people)}
                value={g.groomerId}
                onPick={(employeeId) => change(g, { employeeId })}
                testID="pair-groomer"
              />
            ) : missing ? (
              <Text color="primaryText">{t('pets.sale.whoGroomed')}</Text>
            ) : null}
            {editing && canShare && isPair(g)
              ? g.lines.map((l) => (
                  <WholeField
                    key={l.key}
                    label={t('pets.sale.bathPart', { name: l.name })}
                    value={l.bps / 100}
                    min={1}
                    max={99}
                    onChange={(v) =>
                      onLines((all) => all.map((x) => (x.key === l.key ? { ...x, bathBps: v === null ? undefined : Math.min(99, Math.max(1, v)) * 100 } : x)))
                    }
                    testID="pair-share"
                  />
                ))
              : null}
            {staff ? null : (
              <Button label={t(editing ? 'common.done' : 'pets.pair.change')} icon={editing ? undefined : 'users'} size="sm" variant="outline" onPress={() => setOpen(editing ? null : g.key)} testID="pair-change" />
            )}
          </Card>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({ card: { gap: spacing.sm } });
