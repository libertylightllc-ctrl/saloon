import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useLogoEditor } from '@/features/branding/LogoEditor';
import { SalonLogo } from '@/features/branding/SalonLogo';
import { spacing } from '@/theme';
import { Button, FormError, Text } from '@/ui';

/**
 * Branch settings: the salon's logo — the round picture on Home, More and Your Profile, and the whole logo at the top
 * of every receipt. Add or change (with the crop step), crop again, or remove; saved at once, not with Save.
 */
export function LogoField() {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const editor = useLogoEditor();
  const has = Boolean(branch.logo_path);

  return (
    <View style={styles.block} testID="logo-field">
      <View style={styles.row}>
        <SalonLogo size={64} testID={has ? 'logo-preview' : 'logo-none'} />
        <View style={styles.flex}>
          <Text variant="bodyStrong">{t('branch.logo.title')}</Text>
          <Text variant="small" color="textSecondary">
            {t('branch.logo.hint')} {t('branch.fields.noPeople')}
          </Text>
        </View>
      </View>
      <View style={styles.buttons}>
        <Button
          label={t(has ? 'branch.logo.change' : 'branch.logo.add')}
          icon="image"
          variant="outline"
          size="md"
          loading={editor.busy}
          onPress={editor.choose}
          testID="logo-add"
        />
        {has ? (
          <Button label={t('branch.logo.crop')} icon="crop" variant="ghost" size="md" onPress={editor.recrop} testID="logo-crop-again" />
        ) : null}
        {has ? (
          <Button
            label={t('branch.logo.remove')}
            icon="trash"
            variant="ghost"
            size="md"
            loading={editor.removing}
            onPress={editor.remove}
            testID="logo-remove"
          />
        ) : null}
      </View>
      <FormError error={editor.error} />
      {editor.element}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
