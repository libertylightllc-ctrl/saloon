import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { ListRow, QueryState } from '@/ui';

import { usePlatformAudit } from './api';
import { auditSentence } from './auditText';
import { useConsoleTime } from './zone';
import { personName } from './people';

/**
 * The platform owners' record (full update, Phase 6 g): what changed, as a sentence (final brief E2), who and when.
 * A change made by the database itself (a correction of old records) is an "Automatic update".
 */
export function AuditTab() {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const time = useConsoleTime();
  const audit = usePlatformAudit();
  const say = t as (key: string, values?: Record<string, unknown>) => string;
  return (
    <QueryState query={audit} empty={t('console.audit.empty')}>
      {(rows) => (
        <View style={styles.list}>
          {rows.map((r) => (
            <ListRow
              key={r.id}
              title={auditSentence(r, say, (d, pattern) => dates.day(d, pattern), i18n.language)}
              meta={[[personName(r.actor, t) ?? t('console.audit.system'), time.at(r.created_at)].join(' · ')]}
              testID={`audit-${r.action}`}
            />
          ))}
        </View>
      )}
    </QueryState>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
});
