import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { moreGroups, useBusinessRows, useNavBadges } from '@/features/nav/navItems';
import { EmptyState, HeaderBand, MenuGroup, MenuRow, Screen } from '@/ui';

/** Settings (redesign, step 3): the branch, its rules, the plan and the data. Each login sees its own rows, as before. */
export function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { settings } = moreGroups(useBusinessRows());
  const badges = useNavBadges();
  return (
    <Screen header={<HeaderBand title={t('more.rows.settings')} onBack />}>
      {settings.length === 0 ? (
        <EmptyState illustration="no-results" message={t('errors.not_allowed')} />
      ) : (
        <MenuGroup>
          {settings.map((row, i) => (
            <MenuRow
              key={row.key}
              icon={row.icon}
              index={i}
              label={row.label}
              last={i === settings.length - 1}
              badge={badges[row.key]}
              value={row.locked ? t('plan.names.advanced') : undefined}
              onPress={() => router.push(row.href)}
              testID={`more-${row.key}`}
            />
          ))}
        </MenuGroup>
      )}
    </Screen>
  );
}
