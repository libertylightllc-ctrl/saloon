import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useDeleteService, type Service } from '@/features/catalog/api';
import { errorCode } from '@/lib/errors';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, Text, useToast } from '@/ui';

/**
 * Delete Service (Release 3.1 F, owner's choice 6): only a service never sold, booked or used in a package, membership
 * or recipe is deleted; the database refuses any other (service_in_use) and the sheet offers Archive instead.
 */
export function DeleteServiceSheet({
  service,
  open,
  onClose,
  onDeleted,
  onArchive,
  archiving,
}: {
  service: Service;
  open: boolean;
  onClose: () => void;
  onDeleted: () => void;
  /** The form's Archive Service (it saves the form as it is, archived). */
  onArchive: () => void;
  archiving: boolean;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const remove = useDeleteService(business.id);
  const inUse = remove.isError && errorCode(remove.error) === 'service_in_use';
  const { reset } = remove;
  // Each time it opens it asks again.
  useEffect(() => {
    if (open) reset();
  }, [open, reset]);

  return (
    <BottomSheet open={open} onClose={onClose} title={t('services.delete')}>
      <View style={styles.body} testID="service-delete-sheet">
        <Text>{t(inUse ? 'services.cantDelete' : 'services.deleteNever')}</Text>
        {remove.isError && !inUse ? <FormError error={remove.error} /> : null}
        {inUse ? (
          service.status === 'active' ? (
            <Button
              label={t('services.archive')}
              icon="archive"
              loading={archiving}
              onPress={onArchive}
              testID="service-delete-archive"
            />
          ) : null
        ) : (
          <Button
            label={t('services.delete')}
            icon="trash"
            variant="danger"
            loading={remove.isPending}
            onPress={() =>
              remove.mutate(service.id, {
                onSuccess: () => {
                  toast(t('services.deletedToast'));
                  onDeleted();
                },
              })
            }
            testID="service-delete-confirm"
          />
        )}
        <Button
          label={t('common.cancel')}
          variant="ghost"
          onPress={onClose}
          testID="service-delete-cancel"
        />
      </View>
    </BottomSheet>
  );
}

/**
 * The form's Archive Service (or Restore Service) and Delete Service buttons, and the delete sheet. Mounted with the
 * whole form: the sheet keeps the service it was opened for, so it can finish (toast, back to the list) after the
 * deleted service has left the list.
 */
export function ServiceEndActions({
  service,
  saving,
  onToggleArchive,
  onDeleted,
}: {
  service: Service | undefined;
  saving: boolean;
  onToggleArchive: () => void;
  onDeleted: () => void;
}) {
  const { t } = useTranslation();
  const [target, setTarget] = useState<Service | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      {service ? (
        <>
          <Button
            label={t(service.status === 'archived' ? 'services.restore' : 'services.archive')}
            variant="ghost"
            size="md"
            onPress={onToggleArchive}
            disabled={saving}
            testID="service-archive"
          />
          <Button
            label={t('services.delete')}
            icon="trash"
            variant="ghost"
            size="md"
            onPress={() => {
              setTarget(service);
              setOpen(true);
            }}
            disabled={saving}
            testID="service-delete"
          />
        </>
      ) : null}
      {target ? (
        <DeleteServiceSheet
          service={target}
          open={open}
          onClose={() => setOpen(false)}
          onDeleted={() => {
            setOpen(false);
            onDeleted();
          }}
          onArchive={() => {
            setOpen(false);
            onToggleArchive();
          }}
          archiving={saving}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
});
