/**
 * The HTML version of the app's emails (premium redesign brief of 12 Dec 2026, Part 4.7): the navy band with the logo,
 * the text's paragraphs, the mint button and the small print, right to left in Arabic and Urdu. A made-up company.
 */
import { emailHtml } from './emailLayout';

it('puts the logo in a navy band and turns blank-line blocks into paragraphs, lines into breaks', () => {
  const html = emailHtml(
    'Plan request: Fade Lab · 1 month(s)',
    'Fade Lab asked.\n\nAmount: AED 99.00\nPeople: 3\n\n\n\nThanks',
  );
  expect(html).toContain('<title>Plan request: Fade Lab · 1 month(s)</title>');
  expect(html).toMatch(
    /background-color:#0B1220;[^>]*>\n<img src="https:\/\/www\.saloqo\.com\/site\/brand\/logo-light\.png" width="122" height="32" alt="Saloqo"/,
  );
  expect(html.match(/<p /g)).toHaveLength(3);
  expect(html).toContain('>Amount: AED 99.00<br>People: 3</p>');
  expect(html).toContain('Saloqo · <a href="https://www.saloqo.com"');
  expect(html).toContain('<html lang="en" dir="ltr">');
});

it('escapes everything from the text, the subject and the button', () => {
  const html = emailHtml('<b>Hi</b> & "you"', 'A note: <script>alert(1)</script>', {
    button: { label: 'Go <now>', url: 'https://x.test/?a=1&b="2"' },
  });
  expect(html).not.toContain('<script>');
  expect(html).not.toContain('<b>Hi</b>');
  expect(html).toContain('&lt;b&gt;Hi&lt;/b&gt; &amp; &quot;you&quot;');
  expect(html).toContain('A note: &lt;script&gt;alert(1)&lt;/script&gt;');
  expect(html).toContain('href="https://x.test/?a=1&amp;b=&quot;2&quot;"');
  expect(html).toContain('>Go &lt;now&gt;</a>');
});

it('draws the button in mint with navy text, and web addresses as teal links without the bracket after them', () => {
  const html = emailHtml(
    'S',
    'WhatsApp: +971 50 (chat: https://wa.me/97150)\nAnswer: https://www.saloqo.com/console?tab=support&thread=t1',
    {
      button: {
        label: 'Answer in the console',
        url: 'https://www.saloqo.com/console?tab=support&thread=t1',
      },
    },
  );
  expect(html).toMatch(
    /bgcolor="#8FE3D4" style="background-color:#8FE3D4;border-radius:10px;[^"]*">\n<a href="https:\/\/www\.saloqo\.com\/console\?tab=support&amp;thread=t1"[^>]*color:#0B1220;/,
  );
  expect(html).toContain(
    '(chat: <a href="https://wa.me/97150" target="_blank" style="color:#0B6B5E;text-decoration:underline;word-break:break-word;">https://wa.me/97150</a>)',
  );
  expect(html).not.toMatch(/#6C45F2/i);
  expect(emailHtml('S', 'No link here')).not.toContain('#8FE3D4');
});

it('reads right to left in Arabic and Urdu, left to right otherwise', () => {
  for (const language of ['ar', 'ur']) {
    const html = emailHtml('عنوان', 'مرحبًا', { language });
    expect(html).toContain(`<html lang="${language}" dir="rtl">`);
    expect(html).toContain('<body dir="rtl"');
    expect(html).toMatch(/<p style="[^"]*text-align:right;/);
  }
  expect(emailHtml('S', 'Hola', { language: 'es' })).toMatch(/<p style="[^"]*text-align:left;/);
  expect(emailHtml('S', 'Hi', { language: '"><x' })).toContain('<html lang="en" dir="ltr">');
});

it('puts the company in the small print above the site', () => {
  const html = emailHtml('S', 'Hi', {
    footer: ['Cedar Labs FZ-LLC', 'Office 1, Example Free Zone, Dubai', ' '],
  });
  expect(html).toContain(
    'color:#5B6876;">Cedar Labs FZ-LLC<br>Office 1, Example Free Zone, Dubai<br>Saloqo · <a',
  );
});
