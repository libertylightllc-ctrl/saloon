import { decodeText } from './csv';

/** Phone contacts from a .vcf file (iPhone, Android, Google): versions 2.1, 3.0 and 4.0. */
export interface Contact {
  name: string;
  phones: string[];
  email: string;
  birthday: string;
  note: string;
}

function quotedPrintable(value: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const hex = value[i] === '=' ? /^[0-9A-F]{2}/i.exec(value.slice(i + 1, i + 3))?.[0] : undefined;
    if (hex) {
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else bytes.push(value.charCodeAt(i) & 0xff);
  }
  return decodeText(new Uint8Array(bytes));
}

const plain = (v: string) => v.replace(/\\n/gi, '\n').replace(/\\([,;:\\])/g, '$1').trim();
/** "Family;Given;Middle;Prefix;Suffix", as a person writes it. */
const fromParts = (v: string) => {
  const [family = '', given = '', middle = ''] = v.split(/(?<!\\);/).map(plain);
  return [given, middle, family].filter(Boolean).join(' ');
};

export function parseVcards(text: string): Contact[] {
  const lines = text
    .replace(/\r\n?/g, '\n')
    // Long lines go on after a line break: "=" at the end in 2.1, a space at the start in 3.0 and 4.0.
    .replace(/^([^\n:]*QUOTED-PRINTABLE[^\n]*(?:=\n[^\n]*)+)$/gim, (m) => m.replace(/=\n/g, ''))
    .replace(/\n[ \t]/g, '')
    .split('\n');
  const contacts: Contact[] = [];
  let card: (Contact & { parts: string; org: string; mobile: string[] }) | null = null;
  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const [head = '', ...params] = line.slice(0, colon).split(';');
    const key = head.replace(/^.*\./, '').trim().toUpperCase(); // "item1.TEL"
    const options = params.join(';').toUpperCase();
    let value = line.slice(colon + 1);
    if (key === 'BEGIN') {
      card = { name: '', phones: [], email: '', birthday: '', note: '', parts: '', org: '', mobile: [] };
      continue;
    }
    if (!card) continue;
    if (options.includes('QUOTED-PRINTABLE')) value = quotedPrintable(value);
    if (key === 'FN') card.name = plain(value);
    else if (key === 'N') card.parts = fromParts(value);
    else if (key === 'ORG') card.org = plain(value.split(';')[0] ?? '');
    else if (key === 'TEL') (/CELL|MOBILE|IPHONE/.test(options) ? card.mobile : card.phones).push(plain(value).replace(/^tel:/i, ''));
    else if (key === 'EMAIL' && !card.email) card.email = plain(value);
    else if (key === 'NOTE') card.note = plain(value);
    // "1990-04-03", "19900403", and "--0403" for a day without a year.
    else if (key === 'BDAY') {
      const day = /^(\d{4}|--)-?(\d\d)-?(\d\d)/.exec(value.trim());
      if (day) card.birthday = `${day[1] === '--' ? '1904' : day[1]}-${day[2]}-${day[3]}`;
    } else if (key === 'END') {
      const name = card.name || card.parts || card.org;
      const phones = [...new Set([...card.mobile, ...card.phones].filter(Boolean))];
      if (name || phones.length) contacts.push({ name, phones, email: card.email, birthday: card.birthday, note: card.note });
      card = null;
    }
  }
  return contacts;
}

/** Contacts as a table, so they go through the same steps as a file. A second number is kept in the notes. */
export const contactRows = (contacts: readonly Contact[]): string[][] => [
  ['Name', 'Mobile Number', 'Email', 'Birthday', 'Notes'],
  ...contacts.map((c) => [c.name, c.phones[0] ?? '', c.email, c.birthday, [c.note, ...c.phones.slice(1)].filter(Boolean).join('\n')]),
];
