/**
 * The Packages and Memberships lists, laid out like Services (Release 3.1, part B): "+ New" in the header, Active and
 * Stopped Selling tabs, a card per item; with nothing on sale, an example and a big button to create the first one.
 * testIDs: `<prefix>-new`, `<prefix>-tab-active|stopped`, `<prefix>-create-first`, `<prefix>-empty-stopped`.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import type { UseQueryResult } from '@tanstack/react-query';

import { useLocked } from '@/features/plan/locks';
import { spacing } from '@/theme';
import { Button, HeaderBand, Illustration, QueryState, Screen, SegmentTabs, Text } from '@/ui';

import type { PrepaidStatus } from '../api';
import type { Prefix } from './PrepaidCard';

export type ListTab = 'active' | 'stopped';

export function CatalogList<T extends { id: string; status?: PrepaidStatus }>({
  prefix,
  title,
  query,
  tab,
  onTab,
  onNew,
  emptyText,
  createFirst,
  children,
}: {
  prefix: Prefix;
  title: string;
  query: UseQueryResult<T[]>;
  tab: ListTab;
  onTab: (tab: ListTab) => void;
  onNew: () => void;
  /** The example line and the big button's words when nothing is on sale. */
  emptyText: string;
  createFirst: string;
  /** The cards of the tab's items. */
  children: (rows: T[]) => ReactNode;
}) {
  const { t } = useTranslation();
  const locked = useLocked()(prefix === 'package' ? 'packages' : 'memberships');
  const status: PrepaidStatus = tab === 'active' ? 'active' : 'deleted';
  return (
    <Screen
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      header={
        <HeaderBand
          title={title}
          onBack
          right={
            locked ? undefined : (
              <Button
                label={t('common.new')}
                icon="plus"
                size="sm"
                variant="secondary"
                onPress={onNew}
                testID={`${prefix}-new`}
              />
            )
          }
        >
          <SegmentTabs<ListTab>
            items={[
              { key: 'active', label: t('prepaid.common.statusActive') },
              { key: 'stopped', label: t('prepaid.list.stoppedSelling') },
            ]}
            value={tab}
            onChange={onTab}
            testID={`${prefix}-tab`}
          />
        </HeaderBand>
      }
    >
      <QueryState query={query}>
        {(all) => {
          const rows = all.filter((r) => (r.status ?? 'active') === status);
          if (rows.length > 0) return <View style={styles.list}>{children(rows)}</View>;
          return tab === 'active' ? (
            <View style={styles.empty}>
              <Illustration name="promo-setup" size={120} />
              <Text align="center" color="textSecondary" style={styles.message}>
                {emptyText}
              </Text>
              {locked ? null : (
                <Button
                  label={createFirst}
                  icon="plus"
                  onPress={onNew}
                  testID={`${prefix}-create-first`}
                />
              )}
            </View>
          ) : (
            <Text
              align="center"
              color="textSecondary"
              style={styles.stopped}
              testID={`${prefix}-empty-stopped`}
            >
              {t('prepaid.list.emptyStopped')}
            </Text>
          );
        }}
      </QueryState>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  empty: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing['2xl'] },
  message: { maxWidth: 320 },
  stopped: { paddingVertical: spacing['3xl'] },
});
