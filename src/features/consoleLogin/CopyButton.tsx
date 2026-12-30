import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/ui';

/** Copies a text and says so on the button. Where a browser refuses, the text on the page can still be selected. */
export function CopyButton({ text, label, testID }: { text: string; label: string; testID: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(text).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };
  return <Button label={copied ? t('consoleLogin.copied') : label} size="sm" variant="outline" icon={copied ? 'check' : 'copy'} onPress={copy} testID={testID} />;
}
