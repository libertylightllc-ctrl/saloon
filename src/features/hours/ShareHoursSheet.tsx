/** "Share These Hours": a WhatsApp message and a picture, in the salon's language and in English. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { copyMessage } from '@/features/queue/messageApi';
import { fileSlug, savePicture } from '@/lib/exportFile';
import { i18n, isLanguage, loadLanguage, type Language } from '@/lib/i18n';
import { spacing, useTheme } from '@/theme';
import { BottomSheet, Button, Card, FormError, Text, useToast } from '@/ui';

import type { SpecialNotice } from './api';
import { hoursPicture } from './sharePicture';
import { shareBlock, shareMessage } from './shareText';

export function ShareHoursSheet({ special, onClose }: { special: SpecialNotice | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={special !== null} onClose={onClose} title={t('hours.share.title')}>
      {special ? <Share special={special} /> : null}
    </BottomSheet>
  );
}

function Share({ special }: { special: SpecialNotice }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { colors } = useTheme();
  const { business, branch } = useWorkspace();
  const [error, setError] = useState<unknown>(null);
  // The language the salon's receipts are in, then English.
  const own: Language = isLanguage(branch.receipt_language) ? branch.receipt_language : 'en';
  const languages: Language[] = own === 'en' ? ['en'] : [own, 'en'];
  const words = useQuery({
    queryKey: ['share-words', own],
    staleTime: Infinity,
    queryFn: async () => {
      await Promise.all(languages.map(loadLanguage));
      return true;
    },
  });
  const salon = branch.name && branch.name !== business.name ? `${business.name} · ${branch.name}` : business.name;
  const blocks = words.data ? languages.map((l) => shareBlock(special, l, i18n.getFixedT(l))) : [];
  const text = shareMessage(salon, blocks);

  const picture = async () => {
    setError(null);
    try {
      await savePicture(fileSlug(`${salon} ${blocks[blocks.length - 1]!.title}`), await hoursPicture(salon, blocks, colors));
      toast(t('hours.share.pictureSaved'));
    } catch (e) {
      setError(e);
    }
  };

  return (
    <>
      <Text color="textSecondary">{t('hours.share.hint')}</Text>
      <Card variant="outlined" padding={spacing.lg} style={styles.card}>
        {/* Line by line, so each reads in its own direction: Arabic lines and English ones sit in one message. */}
        <View testID="share-text">
          {(words.data ? text : '…').split('\n').map((line, i) => (
            <Text key={i}>{line || ' '}</Text>
          ))}
        </View>
      </Card>
      <FormError error={error ?? words.error} />
      <Button label={t('hours.share.whatsapp')} icon="messageCircle" disabled={!words.data} onPress={() => void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`)} testID="share-whatsapp" />
      {Platform.OS === 'web' ? <Button label={t('hours.share.picture')} icon="download" variant="secondary" disabled={!words.data} onPress={() => void picture()} testID="share-picture" /> : null}
      <Button
        label={t('bookingMessage.copy')}
        icon="copy"
        variant="outline"
        disabled={!words.data}
        onPress={() => void copyMessage(text).then((how) => how === 'copied' && toast(t('bookingMessage.copied')))}
        testID="share-copy"
      />
    </>
  );
}

const styles = StyleSheet.create({ card: { gap: spacing.sm } });
