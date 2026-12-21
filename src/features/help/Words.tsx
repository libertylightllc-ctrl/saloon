/** Help text with the app's own words ([[key]]) shown in bold, in the reader's language. */
import { StyleSheet } from 'react-native';

import { Text } from '@/ui';

import { stepParts } from './model';

export function Words({
  text,
  word,
  testID,
  ltr,
  muted,
}: {
  text: string;
  word: (k: string) => string;
  testID?: string;
  /** English text for an Arabic or Urdu reader: read left to right. */
  ltr?: boolean;
  muted?: boolean;
}) {
  const color = muted ? 'textSecondary' : undefined;
  return (
    <Text testID={testID} color={color} style={ltr ? styles.ltr : undefined}>
      {stepParts(text, word).map((p, i) =>
        p.word ? (
          <Text key={i} weight="semibold" color={color}>
            {p.text}
          </Text>
        ) : (
          p.text
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  ltr: { writingDirection: 'ltr', textAlign: 'left' },
});
