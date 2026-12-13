import { Children, type ReactNode } from 'react';

/** Arabic-script and Hebrew letters: a line with one of them is a right-to-left line. */
const RTL_LETTER = /[֐-ࣿיִ-﷿ﹰ-ﻼ]/;

/** The text of plain children ("USD 1,740.00", ["Studio Nine", " · ", date]); null when a child is an element. */
export function plainText(children: ReactNode): string | null {
  let text = '';
  let plain = true;
  Children.forEach(children, (child) => {
    if (typeof child === 'string' || typeof child === 'number') text += String(child);
    else if (child != null && typeof child !== 'boolean') plain = false;
  });
  return plain ? text : null;
}

/**
 * The direction of one line of text on a right-to-left screen (Arabic, Urdu; A-to-Z check, 14 Dec 2026).
 *
 * The browser's own guess ("auto") takes the first letter: "Studio Nine · اتوار 13 دسمبر" and "SMS یا WhatsApp …"
 * became left-to-right lines and read in the wrong order. So a line with any Arabic letter is right to left, whatever
 * comes first; names, amounts and dates inside it keep their own order through the isolates i18n puts around them.
 * A line of only Latin letters, digits and signs ("USD 1,740.00", "+971 50 123 4567", "AE07 0331 …", "10:00 – 11:00")
 * stays left to right, so its digit groups never swap; the caller still lines it up on the right like the rest.
 */
export function lineDirection(children: ReactNode): 'rtl' | 'ltr' {
  const text = plainText(children);
  return text !== null && !RTL_LETTER.test(text) ? 'ltr' : 'rtl';
}
