/**
 * Delete a package or membership, in a sheet of its own titled "Delete Package" / "Delete Membership" (Release 3.1,
 * part C; it used to sit inside the edit sheet under "Edit Package"). The sentence follows who holds it now: never
 * sold (deleted completely), sold but nobody holds it now, or held by some customers (it stops selling and moves to
 * Stopped Selling). testIDs: `<prefix>-delete-text`, `<prefix>-delete-confirm`, `<prefix>-delete-cancel`.
 */
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { BottomSheet, Button, FormError, Skeleton, Text, useToast } from '@/ui';

import { useDeleteMembership, useDeletePackage, usePrepaidCounts } from '../api';
import { deleteCase } from './listText';
import type { Prefix } from './PrepaidCard';

export function DeleteSheet({
  prefix,
  item,
  onClose,
}: {
  prefix: Prefix;
  item: { id: string; name: string } | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <BottomSheet
      open={item !== null}
      onClose={onClose}
      title={t(
        prefix === 'package' ? 'prepaid.packages.deleteSheet' : 'prepaid.memberships.deleteSheet',
      )}
    >
      {item ? <DeleteBody key={item.id} prefix={prefix} item={item} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function DeleteBody({
  prefix,
  item,
  onClose,
}: {
  prefix: Prefix;
  item: { id: string; name: string };
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const counts = usePrepaidCounts(business.id);
  const removePackage = useDeletePackage(business.id);
  const removeMembership = useDeleteMembership(business.id);
  const remove = prefix === 'package' ? removePackage : removeMembership;
  const words = prefix === 'package' ? 'prepaid.packages' : 'prepaid.memberships';
  const known = counts.data !== undefined;
  const which = deleteCase(
    (prefix === 'package' ? counts.data?.packages : counts.data?.memberships)?.[item.id],
  );
  return (
    <>
      {known ? (
        <Text testID={`${prefix}-delete-text`}>
          {which.kind === 'never'
            ? t(`${words}.deleteNever`)
            : which.kind === 'soldNone'
              ? t(`${words}.deleteSoldNone`)
              : t(`${words}.deleteHeld`, { count: which.count })}
        </Text>
      ) : counts.isPending ? (
        <Skeleton height={40} />
      ) : (
        <FormError error={counts.error} />
      )}
      <FormError error={remove.error} />
      <Button
        label={which.kind === 'never' ? t('compliance.delete') : t('prepaid.common.stopSelling')}
        variant="danger"
        disabled={!known}
        loading={remove.isPending}
        onPress={() =>
          remove.mutate(item.id, {
            onSuccess: () => {
              toast(t('compliance.saved'));
              onClose();
            },
          })
        }
        testID={`${prefix}-delete-confirm`}
      />
      <Button
        label={t('common.cancel')}
        variant="ghost"
        onPress={onClose}
        testID={`${prefix}-delete-cancel`}
      />
    </>
  );
}
