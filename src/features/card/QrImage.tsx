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
        source={{ uri: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` }}
        style={{ width: size, height: size }}
      />
    );
  }
  return <SvgXml testID={testID} xml={svg} width={size} height={size} />;
}
