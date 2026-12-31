import { Image } from 'react-native';

import { brand } from '@/config/brand';

import mark from '../../assets/images/brand-mark.png';
import logo from '../../assets/images/logo-light.png';
import star from '../../assets/images/saloqo-mark.png';

/**
 * The Saloqo star from the owner's logo kit (scripts/app-brand.py): on its navy tile for light backgrounds, or `bare`
 * (the star alone) on navy, as at the top of the sidebar. The same whichever salon type; the app's name always sits
 * beside it, so it is not read out on its own.
 */
export function BrandMark({ size = 36, bare = false }: { size?: number; bare?: boolean }) {
  return (
    <Image
      source={bare ? star : mark}
      style={{ width: size, height: size, borderRadius: bare ? 0 : Math.round(size * 0.28) }}
      accessible={false}
      aria-hidden
      testID="brand-mark"
    />
  );
}

/** The horizontal logo with white "Saloqo" (the owner's logo kit), for navy backgrounds: the sign-in and sign-up pages. */
export function BrandLogo({ height = 32 }: { height?: number }) {
  return (
    <Image
      source={logo}
      style={{ width: Math.round((height * 456) / 120), height }}
      role="img"
      accessibilityLabel={brand.appName}
      testID="brand-logo"
    />
  );
}
