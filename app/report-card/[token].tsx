import { useLocalSearchParams } from 'expo-router';

import { ReportCardPage } from '@/features/reportCard/ReportCardPage';

/** saloqo.com/report-card/<token>: a pet's report card, open to whoever holds the link. */
export default function ReportCardLink() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return <ReportCardPage token={String(token ?? '')} />;
}
