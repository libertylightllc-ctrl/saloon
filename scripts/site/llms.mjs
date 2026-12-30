/**
 * /llms.txt (website fixes of 12 Dec 2026, Part E): a plain summary of Saloqo for ChatGPT, Copilot, Perplexity and other
 * AI tools, in English. The price, the pilot and the contact details come from what the build read for the home page
 * (price_list, pilot_status, site_contact, site_company), so the two never say different things; a line whose value
 * could not be read is left out rather than guessed. robots.txt lets crawlers read it (build.mjs, `robots`).
 */
import { priceSet } from './page.mjs';
import { lowerPath, planFigures, planSet } from './plans.mjs';
import { LANGUAGES, pathOf } from './text.mjs';
import { topicPath, TOPICS } from './topics.mjs';

const SOCIAL_NAMES = { instagram: 'Instagram', tiktok: 'TikTok', linkedin: 'LinkedIn', youtube: 'YouTube', facebook: 'Facebook' };

/** "+971 58 207 3897" for a UAE mobile, else "+<digits>"; null without a number. */
export function phoneText(digits) {
  const d = String(digits ?? '').replace(/\D/g, '');
  if (d.length < 8) return null;
  if (/^9715\d{8}$/.test(d)) return `+971 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}`;
  return `+${d}`;
}

/** The pilot as the home page shows it: open (places left) and its length in months; null when it is not open. */
function pilotMonths(pilot) {
  if (!pilot || !(Number(pilot.max) > 0) || !(Number(pilot.places_left) > 0)) return null;
  return Math.max(1, Math.round(Number(pilot.days) / 30));
}

/** Plain spaces: the page's money keeps "USD" and the amount together with a no-break space, which a text file need not. */
const plain = (text) => String(text).replace(/[\u00a0\u202f]/g, ' ');

/** One price list in a sentence: "Starter USD 9.99 a month per branch for up to 5 people, then …". */
const listText = (f, { people }) =>
  plain(`Starter ${f.starter} a month per branch for up to ${people.small} people, then ${f.starterExtra} for each person more; Advanced ${f.advanced} a month per branch for up to ${people.small} people; Team ${f.team} a month per branch for 6 to ${people.team} people, then ${f.extra} for each person more.`);

export function llmsText({ brand, site, row, pilot, contact, company, socialOrder }) {
  const home = `${brand.website}/`;
  const prices = priceSet(row);
  const plans = planSet(row);
  const figures = plans && planFigures(plans.standard);
  const lower = plans?.countries.length ? planFigures(plans.lower) : null;
  const region = new Intl.DisplayNames(['en'], { type: 'region' });
  const countries = (plans?.countries ?? []).map((code) => region.of(code) ?? code).sort((a, b) => a.localeCompare(b, 'en')).join(', ');
  const months = pilotMonths(pilot);
  const email = company?.support_email || brand.supportEmail;
  const whatsapp = phoneText(contact?.whatsapp_number);
  const languages = LANGUAGES.map((l) => ({ en: 'English', ar: 'Arabic', hi: 'Hindi', ur: 'Urdu', es: 'Spanish', fr: 'French', pt: 'Portuguese' })[l.code]);
  const list = `${languages.slice(0, -1).join(', ')} and ${languages.at(-1)}`;
  const social = socialOrder.map((k) => [k, site.social?.[k]]).filter(([, url]) => url);
  const others = LANGUAGES.filter((l) => l.code !== 'en').map((l) => `[${l.name}](${brand.website}${pathOf(l.code)})`).join(' · ');

  const lines = [
    `# ${brand.appName}`,
    '',
    `> ${brand.appName} is a salon and barbershop management app for barbershops, gents and ladies salons, beauty parlours, nail bars, spas and pet grooming salons. It runs the whole day from one app: walk-in queue and online booking page (no booking commission), quick sale and receipts (cash, card, wallet), daily cash closing with a blind count, staff pay, commission and payroll, stock and supplier bills, licence and compliance reminders, and reports. Works on any phone, laptop or desktop, in ${languages.length} languages: ${list}. Made in Dubai for salons in the UAE, the GCC and around the world.`,
    '',
    '## Key facts',
    `- Website: ${home}`,
    plans
      ? [
          `- Standard prices: ${listText(figures, plans)}`,
          lower ? `- Lower prices in ${plans.countries.length} countries (${countries}), by the salon's country: ${listText(lower, plans)}` : null,
          '- Every plan: billed every 3, 6 or 12 months. Prices exclude VAT, GST and other taxes. Free trial, no card needed. No booking commission.',
        ].filter(Boolean).join('\n')
      : prices
      ? `- Price: ${plain(prices.price)} a month per branch for up to ${prices.people} people; ${plain(prices.extra)} a month for each extra person. Free trial, no card needed. No booking commission.`
      : '- Price: free trial, no card needed. No booking commission.',
    months ? `- UAE pilot: selected salons get ${months} ${months === 1 ? 'month' : 'months'} free.` : null,
    `- Contact: ${[email, whatsapp && `WhatsApp ${whatsapp}`].filter(Boolean).join(' · ')}`,
    '- Based in Dubai, UAE',
    '',
    '## Pages',
    `- [Home (English)](${home}): features, pricing, FAQ`,
    `- [Pricing](${home}#pricing)`,
    plans ? `- [Lower prices by country](${brand.website}${lowerPath('en')})` : null,
    ...TOPICS.map((x) => `- [${x.link}](${brand.website}${topicPath(x)}): ${x.description}`),
    `- ${others}`,
    `- [Contact](${brand.website}/contact)`,
    `- [Privacy policy](${brand.website}/privacy) · [Terms of use](${brand.website}/terms)`,
    '',
    '## Good fit for',
    '- Barbershops and gents salons with walk-in queues and staff on commission',
    '- Ladies salons, beauty parlours, nail bars and spas that take bookings',
    '- Pet grooming salons, with a file for each pet and prices by size',
    "- Owners who need a daily cash count and simple staff pay, in their staff's language",
    ...(social.length ? ['', '## Social', ...social.map(([k, url]) => `- ${SOCIAL_NAMES[k]}: ${url}`)] : []),
  ];
  return `${lines.filter((line) => line !== null).join('\n')}\n`;
}
