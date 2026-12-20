/** A QR code for a link, drawn from qrcode-generator's SVG (web: as a picture; phones: react-native-svg). */
import { useMemo } from 'react';
import { Image, Platform } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { qrOf } from '@/features/tax/printDoc';

export function QrImage({ text, size, testID }: { text: string; size: number; testID?: string }) {
  const svg = useMemo(() => qrOf(text)?.svg ?? null, [text]);
  if (!svg) return null;
  if (Platform.OS === 'web') {
    return (
      <Image
        testID={testID}
        accessibilityIgnoresInvertColors
        // The SVG as it is: react-native-web encodes a "data:image/svg+xml;utf8," link itself (encoded twice, the
        // picture is blank).
        source={{ uri: `data:image/svg+xml;utf8,${svg}` }}
        style={{ width: size, height: size }}
      />
    );
  }
  return <SvgXml testID={testID} xml={svg} width={size} height={size} />;
}
