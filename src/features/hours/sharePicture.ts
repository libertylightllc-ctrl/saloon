/** The picture of "Share These Hours" (web): the salon, then the hours in its language and in English, on its colour. */
import { fontFamily } from '@/lib/fonts';
import type { Language } from '@/lib/i18n';
import type { FontWeightName, ThemeColors } from '@/theme/tokens';

import type { ShareBlock } from './shareText';

const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 90;

interface Line {
  text: string;
  language: Language;
  weight: FontWeightName;
  size: number;
  color: string;
  gap: number;
}

export async function hoursPicture(salon: string, blocks: readonly ShareBlock[], colors: ThemeColors): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const lines: Line[] = [
    { text: salon, language: blocks[0]?.language ?? 'en', weight: 'semibold', size: 46, color: colors.onHeaderMuted, gap: 70 },
    ...blocks.flatMap((b): Line[] => [
      { text: b.title, language: b.language, weight: 'bold', size: 78, color: colors.onHeader, gap: 24 },
      ...b.lines.map((text, i): Line => ({ text, language: b.language, weight: 'medium', size: i < 2 ? 46 : 36, color: i < 2 ? colors.onHeader : colors.onHeaderMuted, gap: i === b.lines.length - 1 ? 80 : 14 })),
    ]),
  ];
  // The family is already a list on the web ("Inter_700Bold, NotoSans…"): in quotes it would be one unknown name, and
  // the picture would fall back to the device's own font, which may not have the Urdu letters.
  const font = (l: Line, size: number) => `${size}px ${fontFamily(l.language, l.weight)}`;
  await Promise.all(lines.map((l) => document.fonts.load(font(l, l.size), l.text).catch(() => [])));

  // Long names wrap; when all of it is taller than the picture, everything shrinks together.
  const lay = (scale: number) => {
    const rows = lines.flatMap((l) => {
      const size = l.size * scale;
      ctx.font = font(l, size);
      const out: string[] = [];
      for (const word of l.text.split(' ')) {
        const joined = out.length > 0 ? `${out[out.length - 1]} ${word}` : word;
        if (out.length > 0 && ctx.measureText(joined).width <= WIDTH - 2 * MARGIN) out[out.length - 1] = joined;
        else out.push(word);
      }
      return out.map((text, i) => ({ text, line: l, size, height: size * 1.35 + (i === out.length - 1 ? l.gap * scale : 0) }));
    });
    return { rows, height: rows.reduce((sum, r) => sum + r.height, 0) };
  };
  let scale = 1;
  let page = lay(scale);
  while (page.height > HEIGHT - 2 * MARGIN && scale > 0.4) page = lay((scale -= 0.05));

  ctx.fillStyle = colors.header;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  let y = (HEIGHT - page.height) / 2;
  for (const r of page.rows) {
    ctx.font = font(r.line, r.size);
    ctx.fillStyle = r.line.color;
    ctx.direction = r.line.language === 'ar' || r.line.language === 'ur' ? 'rtl' : 'ltr';
    ctx.fillText(r.text, WIDTH / 2, y);
    y += r.height;
  }
  return canvas;
}
