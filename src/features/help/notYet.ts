/**
 * Things Saloqo doesn't have yet (Help A to Z brief, 20 Dec 2026): an honest "not yet", what to do today instead,
 * and Ask For This Feature (counted by feature and country in the Console). Searched like the articles: the help
 * screen and the help function (support-assistant, through helpPack.ts) both use this list. An answer may name an
 * app word as [[key]], like an article.
 */
import type { HelpLanguage } from './model';

export interface NotYetText {
  /** The thing people ask for, as a short title. */
  title: string;
  /** "Not yet", then what to do today. */
  answer: string;
  /** How people ask for it. */
  searchWords: string[];
}

export interface NotYet {
  /** The feature's id for Ask For This Feature (help_ask_feature): small letters and _. */
  id: string;
  text: { en: NotYetText } & Partial<Record<Exclude<HelpLanguage, 'en'>, NotYetText>>;
}

/** One language's text of every not-yet item, by id. */
export type NotYetTexts = Readonly<Record<string, NotYetText>>;

const ENGLISH: readonly NotYet[] = [
  {
    id: 'sms_reminders',
    text: {
      en: {
        title: 'Text message (SMS) reminders',
        answer:
          'Saloqo does not send text messages yet. Today, a booking’s Send Reminder opens WhatsApp with the reminder ready, and you send it from your own WhatsApp, free.',
        searchWords: ['sms', 'text message', 'sms reminder', 'automatic sms', 'send sms'],
      },
    },
  },
  {
    id: 'whatsapp_automatic',
    text: {
      en: {
        title: 'Automatic WhatsApp messages',
        answer:
          'Saloqo does not send WhatsApp messages by itself yet. Today it opens WhatsApp with the message ready, and you tap Send.',
        searchWords: [
          'whatsapp business api',
          'automatic whatsapp',
          'whatsapp auto message',
          'whatsapp bot',
          'send whatsapp automatically',
        ],
      },
    },
  },
  {
    id: 'marketing_campaigns',
    text: {
      en: {
        title: 'Marketing campaigns and bulk messages',
        answer:
          "Saloqo does not send campaigns or bulk messages (SMS, WhatsApp or email) yet. Today, the customer list shows each customer's phone for your own messages.",
        searchWords: [
          'campaign',
          'bulk message',
          'broadcast',
          'promotion message',
          'mailchimp',
          'email marketing',
          'newsletter',
        ],
      },
    },
  },
  {
    id: 'card_terminal',
    text: {
      en: {
        title: 'A card machine connected to Saloqo',
        answer:
          'Saloqo does not connect to card machines yet. Take the card on your own machine, then choose [[sale.methods.card]] in the sale, so Saloqo records it.',
        searchWords: [
          'card machine connect',
          'terminal integration',
          'pos terminal',
          'card reader',
          'tap to pay',
        ],
      },
    },
  },
  {
    id: 'online_payments',
    text: {
      en: {
        title: 'Online payment or deposits when booking',
        answer:
          'Customers cannot pay online when they book yet. Bookings are free to make; take the payment, or the deposit, at the salon.',
        searchWords: [
          'online payment',
          'pay online',
          'deposit online',
          'prepay booking',
          'payment link',
        ],
      },
    },
  },
  {
    id: 'wallet_pass',
    text: {
      en: {
        title: 'Apple Wallet or Google Wallet card',
        answer:
          "Saloqo does not make Apple Wallet or Google Wallet cards yet. Today, send the customer's card link; they can add it to their phone's home screen.",
        searchWords: [
          'apple wallet',
          'google wallet',
          'wallet pass',
          'loyalty card wallet',
          'add to wallet',
        ],
      },
    },
  },
  {
    id: 'reserve_with_google',
    text: {
      en: {
        title: 'Reserve with Google (booking inside Google)',
        answer:
          'Saloqo is not part of Reserve with Google yet. Today, put your booking page link in your Google Business Profile, so customers book from Google in one tap.',
        searchWords: [
          'reserve with google',
          'book on google',
          'google booking button',
          'google maps booking',
          'google reserve',
        ],
      },
    },
  },
  {
    id: 'store_apps',
    text: {
      en: {
        title: 'Saloqo in the App Store or Google Play',
        answer:
          'Saloqo is not in the App Store or Google Play yet. It works in the browser on any phone, tablet or computer.',
        searchWords: [
          'app store',
          'play store',
          'google play',
          'download app',
          'ios app',
          'android app',
        ],
      },
    },
  },
  {
    id: 'branded_app',
    text: {
      en: {
        title: 'An app or website with my salon’s own name',
        answer:
          'Saloqo does not make an app or a website with your salon’s name yet. Today your booking page shows your salon’s name and logo.',
        searchWords: [
          'branded app',
          'my own app',
          'website builder',
          'salon website',
          'my own website',
        ],
      },
    },
  },
  {
    id: 'online_shop',
    text: {
      en: {
        title: 'An online shop for products',
        answer: 'Saloqo has no online shop yet. Sell products in the salon with [[tabs.sale]].',
        searchWords: ['online shop', 'e-commerce', 'sell online', 'webshop', 'online store'],
      },
    },
  },
  {
    id: 'marketplace',
    text: {
      en: {
        title: 'A marketplace where new customers find my salon',
        answer:
          'Saloqo has no marketplace yet, and takes no commission. Today, share your booking page link on Instagram, WhatsApp and your Google Business Profile.',
        searchWords: ['marketplace', 'listing', 'find new customers', 'directory', 'get listed'],
      },
    },
  },
  {
    id: 'ai_receptionist',
    text: {
      en: {
        title: 'An AI receptionist that answers calls or messages',
        answer:
          'Saloqo has no AI receptionist yet. Today, customers book themselves on your booking page, and the front desk sees every booking at once.',
        searchWords: [
          'ai receptionist',
          'answer calls',
          'chatbot for customers',
          'virtual receptionist',
          'auto reply customers',
        ],
      },
    },
  },
  {
    id: 'accounting_sync',
    text: {
      en: {
        title: 'QuickBooks, Xero or other accounting software',
        answer:
          'Saloqo does not connect to QuickBooks, Xero or other accounting software yet. Today, the accountant uses Saloqo’s own accounting, and the owner can download every record as spreadsheets (CSV) for them.',
        searchWords: [
          'quickbooks',
          'xero',
          'zoho books',
          'tally',
          'accounting software',
          'sync accounts',
        ],
      },
    },
  },
  {
    id: 'offline_mode',
    text: {
      en: {
        title: 'Working without internet',
        answer:
          'Saloqo needs the internet to save sales and bookings. If the connection drops, wait until it is back, then save again.',
        searchWords: [
          'offline',
          'no internet',
          'without internet',
          'internet down',
          'work offline',
        ],
      },
    },
  },
  {
    id: 'multi_currency',
    text: {
      en: {
        title: 'More than one currency in one salon',
        answer:
          'Each salon has one currency, chosen with its country. Take other currencies at your own rate and record the amount in the salon’s currency.',
        searchWords: [
          'multiple currencies',
          'two currencies',
          'foreign currency',
          'dollars and dirhams',
          'currency exchange',
        ],
      },
    },
  },
  {
    id: 'payroll_bank_transfer',
    text: {
      en: {
        title: 'Paying salaries from Saloqo straight to the bank',
        answer:
          'Saloqo does not send money to banks. Payroll makes the file (WPS where it applies); you upload it to your bank.',
        searchWords: [
          'pay salaries bank',
          'bank transfer salary',
          'direct deposit',
          'pay staff online',
          'salary transfer',
        ],
      },
    },
  },
  {
    id: 'dark_mode',
    text: {
      en: {
        title: 'Dark mode',
        answer: 'Saloqo has no dark mode yet.',
        searchWords: ['dark mode', 'night mode', 'dark theme', 'black screen', 'dark colours'],
      },
    },
  },
];

/** Every not-yet item in English; the reader's language is added once it has loaded (useNotYet), all 7 in
 *  notYetTexts/all.ts for the tests and the help function. */
export const NOT_YET: readonly NotYet[] = ENGLISH;

/** The items with one more language's text (by id). */
export function withNotYetLanguage(
  items: readonly NotYet[],
  lang: Exclude<HelpLanguage, 'en'>,
  texts: NotYetTexts,
): readonly NotYet[] {
  return items.map((n) => (texts[n.id] ? { ...n, text: { ...n.text, [lang]: texts[n.id] } } : n));
}

/** The not-yet item with this id, or with the id the help function sends in a chat answer ('sms-reminders'). */
export function notYetItem(id: string, items: readonly NotYet[] = NOT_YET): NotYet | undefined {
  const key = id.replace(/-/g, '_');
  return items.find((n) => n.id === key);
}
