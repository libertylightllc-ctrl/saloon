import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, SectionHeader, StatusPill, Text, useToast } from '@/ui';

import { useTakeBack, type ImportRequest } from './api';
import { REQUEST_TONE } from './requestTone';

/** One file with the team: how it stands, everyone who opened it and when, and Take Back until the import starts. */
export function RequestSheet({ request, onClose }: { request: ImportRequest | undefined; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={Boolean(request)} onClose={onClose} title={request ? (request.about === 'other' ? t('bring.team.other') : t(`bring.kind.${request.about}`)) : undefined}>
      {request ? <Details key={request.id} request={request} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Details({ request, onClose }: { request: ImportRequest; onClose: () => void }) {
  const { t } = useTranslation();
  const dates = useDates();
  const toast = useToast();
  const { business } = useWorkspace();
  const back = useTakeBack();
  const [asking, setAsking] = useState(false);
  const open = request.status === 'waiting' || request.status === 'working';
  return (
    <View style={styles.body} testID="bring-request">
      <View style={styles.row}>
        <StatusPill tone={REQUEST_TONE[request.status]} label={t(`bring.team.status.${request.status}`)} />
      </View>
      <Text color="textSecondary">{t('bring.team.sentOn', { when: dates.when(request.created_at, business.timezone) })}</Text>
      {request.note ? <Text>{request.note}</Text> : null}
      {request.answer ? <Text variant="bodyStrong">{request.answer}</Text> : null}
      {open ? <Text color="textSecondary">{t('bring.team.deletedBy', { date: dates.day(request.delete_after, 'd MMM yyyy') })}</Text> : null}
      <SectionHeader title={t('bring.team.opened')} />
      {request.import_file_reads.length === 0 ? <Text color="textSecondary">{t('bring.team.nobody')}</Text> : null}
      {request.import_file_reads.map((r) => (
        <Text key={r.id} testID="bring-opened-by">
          {t('bring.team.openedBy', { name: r.admin_name, when: dates.when(r.read_at, business.timezone) })}
        </Text>
      ))}
      <FormError error={back.error} />
      {!open ? null : asking ? (
        <View style={styles.body}>
          <Text variant="bodyStrong">{t('bring.team.takeBackAsk')}</Text>
          <Text color="textSecondary">{t('bring.team.takeBackHint')}</Text>
          <Button
            label={t('bring.team.takeBack')}
            variant="danger"
            loading={back.isPending}
            onPress={() =>
              back.mutate(request.id, {
                onSuccess: () => {
                  toast(t('bring.team.takenBack'));
                  onClose();
                },
              })
            }
            testID="bring-take-back-yes"
          />
          <Button label={t('common.cancel')} variant="ghost" onPress={() => setAsking(false)} />
        </View>
      ) : (
        <Button label={t('bring.team.takeBack')} variant="outline" onPress={() => setAsking(true)} testID="bring-take-back" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  row: { flexDirection: 'row' },
});
