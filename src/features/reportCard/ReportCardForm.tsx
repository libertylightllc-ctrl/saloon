/** Writing a pet's report card (Release 6B), at Ready or later: a note for the Pet Parent and the next date suggested. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { brand } from '@/config/brand';
import { reportCardLink } from '@/features/queue/bookingMessage';
import { copyMessage } from '@/features/queue/messageApi';
import { branchToday } from '@/lib/branchDay';
import { shiftBusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, DateField, FormError, QueryState, Text, TextField, useToast } from '@/ui';

import { useReportCard, useSaveReportCard, type ReportCard } from './api';

export function ReportCardForm({ id, name, messageId }: { id: string; name: string; messageId: string }) {
  const card = useReportCard(id);
  return <QueryState query={card}>{(saved) => <Form key={saved.token ?? 'new'} id={id} name={name} messageId={messageId} saved={saved} />}</QueryState>;
}

function Form({ id, name, messageId, saved }: { id: string; name: string; messageId: string; saved: ReportCard }) {
  const { t } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const { business } = useWorkspace();
  const save = useSaveReportCard(messageId);
  const written = saved.token !== undefined;
  const [note, setNote] = useState(saved.note ?? '');
  const [next, setNext] = useState<string>((written ? saved.next_on : saved.suggested_next_on) ?? '');
  const today = branchToday(business.timezone);
  const wrong = next !== '' && (next <= today || next > shiftBusinessDate(today, 730));
  const changed = !written || note.trim() !== (saved.note ?? '') || next !== (saved.next_on ?? '');
  return (
    <Card variant="outlined" style={styles.card} testID={`report-card-${name}`}>
      <Text variant="bodyStrong">{t('pets.card.title', { name })}</Text>
      <TextField label={t('pets.card.note')} hint={t('pets.card.noteHint')} value={note} onChangeText={setNote} maxLength={500} multiline testID="report-card-note" />
      <DateField label={t('pets.card.next')} value={next} onChange={setNext} clearable testID="report-card-next" />
      <Text variant="small" color={wrong ? 'primaryText' : 'textSecondary'}>
        {t(wrong ? 'pets.card.nextWrong' : 'pets.card.nextHint')}
      </Text>
      <FormError error={save.error} />
      <Button
        label={t(written && !saved.open ? 'pets.card.openAgain' : 'pets.card.save')}
        icon="check"
        size="md"
        variant="secondary"
        disabled={wrong || (!changed && saved.open !== false)}
        loading={save.isPending}
        onPress={() => save.mutate({ id, note: note.trim(), next_on: next || null }, { onSuccess: () => toast(t('pets.card.saved')) })}
        testID="report-card-save"
      />
      {saved.token && saved.open ? (
        <>
          <Text variant="small" color="textSecondary" testID="report-card-until">
            {t('pets.card.until', { date: dates.at(saved.link_ends_at!, business.timezone, 'd MMM') })}
          </Text>
          <Button
            label={t('pets.card.copy')}
            icon="copy"
            size="sm"
            variant="ghost"
            onPress={() =>
              void copyMessage(reportCardLink(brand.website, saved.token!)).then((how) => {
                if (how === 'copied') toast(t('pets.card.copied'));
              })
            }
            testID="report-card-copy"
          />
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: spacing.md, alignItems: 'stretch' } });
