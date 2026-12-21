/** Things Saloqo doesn't have yet, in Urdu, by id (see ../notYet.ts). Search words include Roman Urdu. */
import type { NotYetTexts } from '../notYet';

export const UR_NOT_YET: NotYetTexts = {
  sms_reminders: {
    title: 'ٹیکسٹ میسج (SMS) یاد دہانیاں',
    answer:
      'Saloqo ابھی ٹیکسٹ میسج نہیں بھیجتا۔ آج، بکنگ میں "یاد دہانی بھیجیں" یاد دہانی تیار کر کے WhatsApp کھولتا ہے، اور آپ اسے اپنے WhatsApp سے مفت بھیجتے ہیں۔',
    searchWords: [
      'sms',
      'ایس ایم ایس',
      'میسج یاد دہانی',
      'sms reminder',
      'sms bhejna',
      'خودکار sms',
    ],
  },
  whatsapp_automatic: {
    title: 'خودکار WhatsApp پیغامات',
    answer:
      'Saloqo ابھی خود سے WhatsApp پیغام نہیں بھیجتا۔ آج یہ پیغام تیار کر کے WhatsApp کھولتا ہے، اور آپ بھیجیں دباتے ہیں۔',
    searchWords: [
      'خودکار واٹس ایپ',
      'واٹس ایپ بوٹ',
      'whatsapp auto message',
      'whatsapp business api',
      'apne aap whatsapp',
    ],
  },
  marketing_campaigns: {
    title: 'مارکیٹنگ مہم اور بلک میسج',
    answer:
      'Saloqo ابھی مہم یا بلک میسج (SMS، WhatsApp یا ای میل) نہیں بھیجتا۔ آج، گاہکوں کی فہرست میں ہر گاہک کا فون نظر آتا ہے، تاکہ آپ خود پیغام بھیج سکیں۔',
    searchWords: [
      'مہم',
      'بلک میسج',
      'پروموشن میسج',
      'سب کو میسج',
      'sabko message',
      'ای میل مارکیٹنگ',
    ],
  },
  card_terminal: {
    title: 'Saloqo سے جڑی کارڈ مشین',
    answer:
      'Saloqo ابھی کارڈ مشینوں سے نہیں جڑتا۔ کارڈ اپنی مشین پر لیں، پھر فروخت میں [[sale.methods.card]] چنیں، تاکہ Saloqo اسے درج کرے۔',
    searchWords: [
      'کارڈ مشین',
      'card machine',
      'پی او ایس مشین',
      'swipe machine',
      'کارڈ ریڈر',
      'ٹیپ سے ادائیگی',
    ],
  },
  online_payments: {
    title: 'بکنگ کے وقت آن لائن ادائیگی یا ایڈوانس',
    answer:
      'گاہک ابھی بکنگ کرتے وقت آن لائن ادائیگی نہیں کر سکتے۔ بکنگ مفت ہے؛ ادائیگی یا ایڈوانس سیلون میں لیں۔',
    searchWords: ['آن لائن ادائیگی', 'online payment', 'ایڈوانس', 'پیمنٹ لنک', 'advance payment'],
  },
  wallet_pass: {
    title: 'Apple Wallet یا Google Wallet کارڈ',
    answer:
      'Saloqo ابھی Apple Wallet یا Google Wallet کارڈ نہیں بناتا۔ آج، گاہک کو اس کے کارڈ کا لنک بھیجیں؛ وہ اسے اپنے فون کی ہوم اسکرین پر لگا سکتا ہے۔',
    searchWords: ['apple wallet', 'google wallet', 'والٹ کارڈ', 'فون والٹ', 'loyalty card wallet'],
  },
  reserve_with_google: {
    title: 'Google کے اندر بکنگ',
    answer:
      'Saloqo ابھی Google کی اپنی بکنگ سروس کا حصہ نہیں ہے۔ آج، اپنے بکنگ صفحے کا لنک اپنی Google بزنس پروفائل میں ڈالیں، تاکہ گاہک Google سے ایک ٹیپ میں بکنگ کریں۔',
    searchWords: [
      'reserve with google',
      'گوگل پر بکنگ',
      'گوگل میپس بکنگ',
      'google booking button',
      'google se booking',
    ],
  },
  store_apps: {
    title: 'ایپ اسٹور یا Google Play پر Saloqo',
    answer:
      'Saloqo ابھی ایپ اسٹور یا Google Play پر نہیں ہے۔ یہ کسی بھی فون، ٹیبلٹ یا کمپیوٹر کے براؤزر میں چلتا ہے۔',
    searchWords: [
      'ایپ اسٹور',
      'پلے اسٹور',
      'ایپ ڈاؤن لوڈ',
      'play store app',
      'اینڈرائیڈ ایپ',
      'app download karna',
    ],
  },
  branded_app: {
    title: 'میرے سیلون کے نام سے ایپ یا ویب سائٹ',
    answer:
      'Saloqo ابھی آپ کے سیلون کے نام سے ایپ یا ویب سائٹ نہیں بناتا۔ آج، آپ کا بکنگ صفحہ آپ کے سیلون کا نام اور لوگو دکھاتا ہے۔',
    searchWords: [
      'اپنی ایپ',
      'سیلون کی ویب سائٹ',
      'اپنی ویب سائٹ',
      'branded app',
      'apni app banana',
    ],
  },
  online_shop: {
    title: 'پروڈکٹس کے لیے آن لائن دکان',
    answer: 'Saloqo میں ابھی آن لائن دکان نہیں ہے۔ سیلون میں پروڈکٹس [[tabs.sale]] سے بیچیں۔',
    searchWords: ['آن لائن دکان', 'آن لائن اسٹور', 'آن لائن بیچنا', 'ای کامرس', 'online shop'],
  },
  marketplace: {
    title: 'مارکیٹ پلیس، جہاں نئے گاہک میرا سیلون ڈھونڈیں',
    answer:
      'Saloqo میں ابھی کوئی مارکیٹ پلیس نہیں ہے، اور یہ کوئی کمیشن نہیں لیتا۔ آج، اپنے بکنگ صفحے کا لنک Instagram، WhatsApp اور اپنی Google بزنس پروفائل پر شیئر کریں۔',
    searchWords: ['مارکیٹ پلیس', 'نئے گاہک', 'لسٹنگ', 'نئے کسٹمر', 'naye customer'],
  },
  ai_receptionist: {
    title: 'کال یا میسج کا جواب دینے والا AI ریسیپشنسٹ',
    answer:
      'Saloqo میں ابھی AI ریسیپشنسٹ نہیں ہے۔ آج، گاہک آپ کے بکنگ صفحے پر خود بکنگ کرتے ہیں، اور فرنٹ ڈیسک ہر بکنگ فوراً دیکھتا ہے۔',
    searchWords: [
      'اے آئی ریسیپشنسٹ',
      'ai receptionist',
      'کال کا جواب',
      'چیٹ بوٹ',
      'آٹو ریپلائی',
      'virtual receptionist',
    ],
  },
  accounting_sync: {
    title: 'QuickBooks، Xero یا کوئی اور اکاؤنٹنگ سافٹ ویئر',
    answer:
      'Saloqo ابھی QuickBooks، Xero یا کسی اور اکاؤنٹنگ سافٹ ویئر سے نہیں جڑتا۔ آج، اکاؤنٹنٹ Saloqo کا اپنا اکاؤنٹنگ استعمال کرتا ہے، اور مالک ہر ریکارڈ اسپریڈشیٹ (CSV) میں ڈاؤن لوڈ کر کے انہیں دے سکتا ہے۔',
    searchWords: ['quickbooks', 'xero', 'tally', 'ٹیلی', 'اکاؤنٹنگ سافٹ ویئر', 'zoho books'],
  },
  offline_mode: {
    title: 'انٹرنیٹ کے بغیر کام',
    answer:
      'Saloqo کو فروخت اور بکنگ محفوظ کرنے کے لیے انٹرنیٹ چاہیے۔ کنکشن چلا جائے تو اس کے واپس آنے کا انتظار کریں، پھر دوبارہ محفوظ کریں۔',
    searchWords: ['آف لائن', 'انٹرنیٹ کے بغیر', 'نیٹ نہیں ہے', 'انٹرنیٹ بند', 'offline chalega'],
  },
  multi_currency: {
    title: 'ایک سیلون میں ایک سے زیادہ کرنسی',
    answer:
      'ہر سیلون کی ایک کرنسی ہوتی ہے، جو اس کے ملک کے ساتھ چنی جاتی ہے۔ دوسری کرنسی اپنے ریٹ پر لیں اور رقم سیلون کی کرنسی میں درج کریں۔',
    searchWords: [
      'دو کرنسی',
      'غیر ملکی کرنسی',
      'ڈالر اور درہم',
      'multiple currency',
      'کرنسی تبدیل',
    ],
  },
  payroll_bank_transfer: {
    title: 'Saloqo سے سیدھا بینک میں تنخواہ بھیجنا',
    answer:
      'Saloqo بینکوں کو پیسے نہیں بھیجتا۔ پے رول فائل بناتا ہے (جہاں لاگو ہو وہاں WPS)؛ آپ اسے اپنے بینک میں اپ لوڈ کرتے ہیں۔',
    searchWords: [
      'بینک میں تنخواہ',
      'تنخواہ ٹرانسفر',
      'salary bank transfer',
      'عملے کو آن لائن ادائیگی',
      'direct deposit',
    ],
  },
  dark_mode: {
    title: 'ڈارک موڈ',
    answer: 'Saloqo میں ابھی ڈارک موڈ نہیں ہے۔',
    searchWords: ['ڈارک موڈ', 'dark mode', 'نائٹ موڈ', 'کالی اسکرین', 'dark theme'],
  },
};
