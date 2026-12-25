/**
 * The printable card (H 29): bank-card size, 85.6 × 54 mm, front and back. Front: the salon, the card's title, the
 * customer, her number and what she holds. Back: the QR (the card's link), the terms and the salon's phone. In the
 * salon's language (`t` fixed to it), right to left in Arabic and Urdu. Pure (tested).
 */
import type { TFunction } from 'i18next';
import { customerNo } from '@/features/customers/number';
import { qrOf } from '@/features/tax/printDoc';
import { showPhone } from '@/lib/phone';

import { cardTitleKey } from './cardView';
import type { PublicCard } from './types';

export interface CardLook {
  band: string;
  onBand: string;
  muted: string;
  mark: string;
  /** Font families for the language (the app's own fonts when printed from the web app). */
  font: string;
}

/** The PDF page in points for expo-print on phones (1 mm = 72 / 25.4 pt). */
export const CARD_PAGE = {
  width: Math.round((85.6 * 72) / 25.4),
  height: Math.round((54 * 72) / 25.4),
};

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export function cardHtml(
  card: PublicCard,
  link: string,
  opts: { t: TFunction; rtl: boolean; logo?: string | null; look: CardLook },
): string {
  const { t, rtl, logo, look } = opts;
  const qr = qrOf(link)?.svg ?? '';
  const held = [...(card.memberships ?? []), ...(card.packages ?? [])];
  const named = held.length > 1;
  // What the salon typed (names, terms) keeps its own direction inside an Arabic or Urdu card, so an English sentence
  // keeps its full stop at its end; the number and the phone always read left to right. Both stay on the card's side.
  const own = (s: string) => `<bdi>${esc(s)}</bdi>`;
  const ltr = (s: string) => `<bdi dir="ltr">${esc(s)}</bdi>`;
  const phone = card.salon.phone ? `<div class="small">${ltr(showPhone(card.salon.phone, null))}</div>` : '';
  // Room for two; more are on the card's page, which the QR opens.
  const withTerms = held.filter((h) => h.terms).slice(0, 2);
  const terms = withTerms.length
    ? `<div class="terms"><div class="label">${esc(t('card.terms'))}</div>${withTerms
        .map((h) => `<div>${named ? `${own(h.name)}: ` : ''}${own(h.terms ?? '')}</div>`)
        .join('')}</div>`
    : '';
  return `<!doctype html><html dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>
@page { size: 85.6mm 54mm; margin: 0; }
html, body { margin: 0; padding: 0; }
body { font-family: ${look.font}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { width: 85.6mm; height: 54mm; box-sizing: border-box; padding: 4mm 5mm; background: ${look.band};
  color: ${look.onBand}; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden;
  page-break-after: always; break-after: page; }
.page:last-child { page-break-after: auto; break-after: auto; }
.top { display: flex; align-items: center; gap: 2.5mm; }
.top img { width: 9mm; height: 9mm; border-radius: 50%; object-fit: cover; }
.salon { font-weight: 600; font-size: 9pt; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.title { color: ${look.mark}; font-size: 7pt; font-weight: 600; }
.name { font-size: 13pt; font-weight: 700; line-height: 1.2; }
.number { color: ${look.muted}; font-size: 8pt; font-variant-numeric: tabular-nums; }
.member { font-size: 8pt; font-weight: 600; }
.back { flex-direction: row; align-items: center; gap: 4mm; }
.qr { width: 30mm; height: 30mm; background: #fff; padding: 1.5mm; box-sizing: border-box; border-radius: 1.5mm; }
.qr svg { width: 100%; height: 100%; display: block; }
.info { flex: 1; display: flex; flex-direction: column; gap: 1.5mm; font-size: 7pt; }
.label { color: ${look.muted}; font-size: 6.5pt; }
.small { color: ${look.muted}; font-size: 7pt; }
</style></head><body>
<div class="page front">
  <div class="top">${logo ? `<img src="${esc(logo)}" alt="">` : ''}<div class="salon">${own(card.salon.name)}</div><div class="title">${esc(t(cardTitleKey(card)))}</div></div>
  <div><div class="name">${own(card.customer.name)}</div><div class="number">${ltr(customerNo(card.customer.number))}</div></div>
  <div class="member">${held.length ? held.slice(0, 3).map((h) => own(h.name)).join(' · ') : '&nbsp;'}</div>
</div>
<div class="page back">
  <div class="qr">${qr}</div>
  <div class="info"><div class="salon">${own(card.salon.branch_name ?? card.salon.name)}</div>${phone}${terms}</div>
</div>
</body></html>`;
}
