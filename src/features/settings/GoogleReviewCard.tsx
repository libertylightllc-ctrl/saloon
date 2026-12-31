import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { tidyReviewLink } from '@/features/sales/reviewAsk';
import { spacing } from '@/theme';
import { Button, Card, FormError, SwitchRow, Text, TextField, useToast } from '@/ui';

import { googleReviewOf, useSetGoogleReview } from './googleReview';

/**
 * Settings → Branch → Google Review (Release 2 Part B, the owner, 16 Dec 2026): the branch's Google review link, an
 * Open Link button to test it, and the switch for the line on receipts. Off until a link is saved; the first link
 * saved turns it on. Saved at once.
 */
export function GoogleReviewCard() {
  const { t } = useTranslation();
  const toast = useToast();
  const { branch } = useWorkspace();
  const saved = googleReviewOf(branch);
  const set = useSetGoogleReview(branch.id);
  const [link, setLink] = useState(saved.url ?? '');
  const [tried, setTried] = useState(false);

  const typed = tidyReviewLink(link);
  const invalid = link.trim() !== '' && typed === null;
  const changed = (typed ?? link.trim()) !== (saved.url ?? '');

  const save = () => {
    setTried(true);
    if (invalid) return;
    const on = typed ? (saved.url ? saved.on : true) : false;
    set.mutate(
      { url: typed ?? '', on },
      {
        onSuccess: (kept) => {
          setLink(kept.url ?? '');
          setTried(false);
          toast(t(kept.url ? 'googleReview.saved' : 'googleReview.removed'));
        },
      },
    );
  };

  return (
    <Card variant="outlined" testID="google-review">
      <View style={styles.block}>
        <SwitchRow
          label={t('googleReview.switch')}
          hint={t(saved.url ? 'googleReview.switchHint' : 'googleReview.needsLink')}
          value={saved.on}
          disabled={!saved.url || set.isPending}
          onChange={(value) =>
            set.mutate(
              { url: saved.url ?? '', on: value },
              { onSuccess: () => toast(t(value ? 'googleReview.turnedOn' : 'googleReview.turnedOff')) },
            )
          }
          testID="google-review-switch"
        />
        <TextField
          label={t('googleReview.link')}
          hint={t('googleReview.linkHint')}
          value={link}
          onChangeText={(value) => {
            setLink(value);
            setTried(false);
          }}
          error={tried && invalid ? t('errors.invalid_review_link') : undefined}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          maxLength={320}
          placeholder={t('googleReview.placeholder')}
          testID="google-review-link"
        />
        <View style={styles.buttons}>
          {changed ? (
            <Button label={t('googleReview.save')} size="md" loading={set.isPending} onPress={save} testID="google-review-save" />
          ) : null}
          {typed ? (
            <Button
              label={t('googleReview.open')}
              icon="externalLink"
              variant="outline"
              size="md"
              onPress={() => void Linking.openURL(typed)}
              testID="google-review-open"
            />
          ) : null}
        </View>
        <FormError error={set.error} />
        <Text variant="small" color="textSecondary" testID="google-review-rules">
          {t('googleReview.rules')}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
