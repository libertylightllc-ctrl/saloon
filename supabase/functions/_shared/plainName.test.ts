/** Names typed by strangers in our emails (owner's question, 30 Dec 2026): no code, no link, no second paragraph. */
import { consoleMessage } from '../plan-alert/console';
import { emailHtml } from './emailLayout';
import { plainName } from './plainName';

const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
/** What a mail app would turn into a link by itself: a dot between letters or numbers, or an address with a scheme. */
const LOOKS_LIKE_A_LINK = /[a-z][a-z0-9+.-]*:\/\/|[\p{L}\p{N}-][.。．｡][\p{L}\p{N}]/iu;

const HARMFUL = [
  'https://evil.example/pay',
  'Pay here http://evil.example now',
  'HTTPS://EVIL.EXAMPLE',
  'www.evil.example',
  'evil.example/login?x=1',
  '//evil.example',
  'mailto:me@evil.example',
  'javascript:alert(1)//evil.example',
  'https://203.0.113.7/a',
  'evil。example',
  'https://https://evil.example',
];

it.each(HARMFUL)('%s is no longer an address', (name) => {
  expect(plainName(name)).not.toMatch(LOOKS_LIKE_A_LINK);
});

it.each([...HARMFUL, '<a href="https://evil.example">Tap</a>', '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '"><b>x', 'Glow\n\nYour account is closed: https://evil.example'])(
  'as a salon’s name, %s puts no link, code or paragraph in the Console email',
  (salon) => {
    const alert = { id: 'a', kind: 'new_salon', at: '2026-12-28T14:56:00Z', salon, code: 'glow-1', country: 'AE', type: 'unisex' };
    const plain = { ...alert, salon: 'Glow' };
    for (const summary of [false, true]) {
      const build = (a: typeof alert) => {
        const m = consoleMessage({ email_id: 'e', summary, day: '2026-12-28', alerts: summary ? [a, a] : [a] });
        return { m, html: emailHtml(m.subject, m.text, { button: m.button }) };
      };
      const [bad, good] = [build(alert), build(plain)];
      // The same links as with an ordinary name, and the same number of tags of every kind.
      expect(hrefs(bad.html)).toEqual(hrefs(good.html));
      expect(bad.html.match(/<[a-z]+/gi)!.length).toBe(good.html.match(/<[a-z]+/gi)!.length);
      expect(bad.m.text.split('\n')).toHaveLength(good.m.text.split('\n').length);
      expect(bad.m.subject).not.toMatch(LOOKS_LIKE_A_LINK);
      expect(bad.m.subject).not.toContain('\n');
    }
  },
);

it('signs that turn the text around are gone', () => {
  expect(plainName('Glow\u202egpj.exe\u200b')).toBe('Glow gpj. exe');
});

it('ordinary names stay as they are', () => {
  for (const name of ['Glow Studio', 'Nails & More', "Omar's Barbershop", 'صالون الورد', 'सुंदर सैलून', 'No. 1 Salon', 'Salon: The Best', 'A/B Hair', 'Café Beauté', 'می‌خواهم'])
    expect(plainName(name)).toBe(name.normalize('NFC'));
  expect(plainName('St.Mary Hair')).toBe('St. Mary Hair');
  expect(plainName(null)).toBe('');
  expect(plainName('x'.repeat(200))).toHaveLength(80);
});
