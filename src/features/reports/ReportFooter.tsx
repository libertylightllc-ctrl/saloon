/** Under every report: Print and Share PDF (on the website one button), and Export CSV. */
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { printHtml, shareCsv, sharePdf, type CsvCell } from '@/lib/exportFile';
import { spacing } from '@/theme';
import { Button, FormError } from '@/ui';

export function ReportFooter({
  ready,
  title,
  docName,
  html,
  csv,
}: {
  /** The report has loaded. */
  ready: boolean;
  title: string;
  docName: string;
  html: () => string;
  csv: () => CsvCell[][];
}) {
  const { t } = useTranslation();
  const pdf = useMutation({ mutationFn: () => sharePdf(html(), title) });
  const print = useMutation({ mutationFn: () => printHtml(html()) });
  const sheet = useMutation({ mutationFn: () => shareCsv(docName, csv(), title) });
  const web = Platform.OS === 'web';
  return (
    <View style={styles.stack}>
      <FormError error={pdf.error ?? print.error ?? sheet.error} />
      <View style={styles.footer}>
        {!web ? (
          <View style={styles.flex}>
            <Button
              label={t('reports.print')}
              icon="printer"
              variant="outline"
              disabled={!ready}
              loading={print.isPending}
              onPress={() => print.mutate()}
              testID="report-print"
            />
          </View>
        ) : null}
        <View style={styles.flex}>
          <Button
            label={t(web ? 'reports.printPdf' : 'reports.pdf')}
            icon="fileText"
            variant="outline"
            disabled={!ready}
            loading={pdf.isPending}
            onPress={() => pdf.mutate()}
            testID="report-pdf"
          />
        </View>
        <View style={styles.flex}>
          <Button
            label={t('reports.csv')}
            icon="download"
            disabled={!ready}
            loading={sheet.isPending}
            onPress={() => sheet.mutate()}
            testID="report-csv"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Side by side when the words fit, one under the other when they don't.
  flex: { flexGrow: 1 },
});
