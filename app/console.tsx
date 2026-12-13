import { ConsoleScreen } from '@/features/console/ConsoleScreen';
import { BrandLook } from '@/theme';

/** The platform console, in Saloqo's own look (not the signed-in salon's colour). */
export default function Console() {
  return (
    <BrandLook>
      <ConsoleScreen />
    </BrandLook>
  );
}
