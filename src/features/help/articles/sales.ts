/** Help articles: sales. */
import type { HelpArticle } from '../model';

export const SALES_ARTICLES: HelpArticle[] = [
  {
    id: 'quick-sale',
    group: 'sales',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/sale',
    related: ['split-payment', 'discount', 'receipt', 'cash-closing'],
    text: {
      en: {
        title: 'Make a sale (Quick Sale)',
        short:
          'Open Sale, tap the services and products the customer had, then tap Checkout, choose the customer and how they pay, and save the sale.',
        steps: [
          'Open [[tabs.sale]].',
          'Tap each service or product to add it. Use + and − to change how many.',
          'For something not on the list, tap [[sale.customItem]], type what it is and the price, and tap [[sale.addToBasket]].',
          'Tap [[sale.checkout]]. (On a tablet or computer, checkout is already open beside the list.)',
          'Under [[sale.customer]], find the customer, or leave it as a guest.',
          'Tap the staff member who did the work.',
          'Under [[sale.payment]], choose [[sale.methods.cash]], [[sale.methods.card]] or [[sale.methods.wallet]]. For cash, type what you are given under [[sale.cashReceived]] and the app shows what to give back.',
          'Tap [[sale.save]], then share the receipt or tap [[sale.newSale]].',
        ],
        problems: [
          {
            q: "Why don't I see the Sale tab?",
            a: 'Staff members take payment only when the owner allows it in More → [[more.rows.settings]] → [[more.rows.controls]]. Accountants do not make sales.',
          },
          {
            q: "Why won't the sale save?",
            a: "This day's cash may already be closed: take card, or ask the owner or a manager to send the count back. Also check that a split payment adds up to the amount due.",
          },
          {
            q: 'Does Saloqo take card payments online?',
            a: 'No. Card here means the customer paid on your own card machine. Saloqo records the payment; it does not charge the card.',
          },
          {
            q: 'My customer pays with a payment app or a bank transfer. What do I choose?',
            a: 'Saloqo has no separate option for payment apps or bank transfers (for example Pix). Choose [[sale.methods.wallet]] for them.',
          },
          {
            q: 'Where do I add long hair or a wash to a service?',
            a: 'Tap [[addOns.title]] under the service at checkout. It shows when the owner added some to that service.',
          },
        ],
        searchWords: [
          'payment app',
          'bank transfer',
          'pix',
          'checkout',
          'bill',
          'take payment',
          'ring up',
          'sell',
          'invoice',
          'charge customer',
        ],
      },
    },
  },
  {
    id: 'split-payment',
    group: 'sales',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/sale',
    related: ['quick-sale', 'cash-closing', 'gift-cards'],
    text: {
      en: {
        title: 'Take card and cash in one sale',
        short:
          'At checkout tap Split Payment, then type how much was paid by cash, card and wallet. The parts must add up to the amount due.',
        steps: [
          'Add the services and tap [[sale.checkout]].',
          'Under [[sale.payment]], tap [[sale.splitPayment]].',
          'Type the cash part under [[sale.methods.cash]].',
          'Type the card part under [[sale.methods.card]] (and any wallet part under [[sale.methods.wallet]]).',
          'Check that the line under the boxes shows nothing left to allocate.',
          'Tap [[sale.save]].',
        ],
        problems: [
          {
            q: 'Why is Save greyed out?',
            a: 'The parts do not add up to the amount due yet. Change them until nothing is left to allocate.',
          },
          {
            q: 'Which part goes into the cash drawer?',
            a: 'Only the cash part. The card and wallet parts do not change the expected cash at cash closing.',
          },
        ],
        searchWords: [
          'split bill',
          'part cash part card',
          'two payment methods',
          'mixed payment',
          'pay half by card',
        ],
      },
    },
  },
  {
    id: 'discount',
    group: 'sales',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/sale',
    related: ['controls', 'approvals', 'change-price', 'quick-sale'],
    text: {
      en: {
        title: 'Give a discount or change a price in a sale',
        short:
          "Type an amount in Discount at checkout to take money off the whole bill, or tap the pencil next to a service to change its price for this sale only. Above the branch's discount limit, a manager writes a reason and the front desk or a staff member needs a manager's or the owner's PIN.",
        steps: [
          'Add the services and tap [[sale.checkout]].',
          'For money off the whole bill, tap [[sale.discount]] and type the amount, or tap a percentage.',
          'To change one service price for this sale, tap the pencil next to the service and type the new price.',
          'If a reason box shows, write why (at least 3 letters). It is kept with the sale.',
          'Tap [[sale.save]]. If a PIN is needed, a manager or the owner types their PIN on this phone.',
        ],
        problems: [
          {
            q: 'Who can give a discount?',
            a: "The owner, any amount. A manager above the limit writes a reason. The front desk and staff members above the limit need a manager's or the owner's PIN. The owner sets the limit in More → [[more.rows.settings]] → [[more.rows.controls]] ([[controls.discountLimit]]).",
          },
          {
            q: "Why don't I see the pencil to change a price?",
            a: "Only the owner, managers (with a reason) and the front desk (with a manager's or the owner's PIN) can change a price. Staff members cannot.",
          },
          {
            q: 'Why does it say the discount is more than the bill?',
            a: 'The discount cannot be bigger than the amount of the sale. Type a smaller amount.',
          },
        ],
        searchWords: [
          'discount',
          'money off',
          'reduce price',
          'special price',
          'offer',
          'percent off',
          'manager PIN',
        ],
      },
    },
  },
  {
    id: 'tips',
    group: 'sales',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/sale',
    related: ['quick-sale', 'cash-closing', 'commission', 'bather-groomer'],
    text: {
      en: {
        title: 'Record a tip',
        short:
          'Type the tip in Tip at checkout. The staff member on the sale keeps the whole tip, and no commission is taken on it.',
        steps: [
          'Add the services and tap [[sale.checkout]].',
          'Tap the staff member who did the work. The tip is theirs.',
          'Tap [[sale.tip]] and type the amount. Under [[pets.tip.for]] the person who did the work is already chosen; tap another name to change it.',
          'Choose how the customer paid and tap [[sale.save]].',
          'To pay tips out from the drawer, open [[more.rows.cashClosing]] and use [[closing.tips]].',
        ],
        problems: [
          {
            q: 'A pet had a bather and a groomer. Whose tip is it?',
            a: 'You choose at checkout: the groomer, the bather, or [[pets.tip.split]]. A manager or the owner can change it later on the sale with [[pets.tip.change]].',
          },
          {
            q: "Why don't I see the Tip box?",
            a: 'A sale of only packages or memberships has no tip. Add the service to the sale to record a tip.',
          },
          {
            q: 'Is the tip refunded when I refund the sale?',
            a: 'Not unless you turn on [[sales.refundTip]] in the refund.',
          },
          {
            q: 'What is [[closing.unnamed.title]]?',
            a: 'Tips where nobody was chosen. The owner opens [[more.rows.cashClosing]], taps [[closing.unnamed.choose]] and gives each one to a person. The sale and its receipt stay the same. Until the tip is paid out, the owner can open the sale and tap [[pets.tip.change]].',
          },
          {
            q: 'Why are the tips in Reports and Accounting different?',
            a: '[[reports.kpi.tips]] is what customers gave in the month, in one branch. [[accounts.tips.owed]] is what is left after refunds and tips paid out, for all branches.',
          },
        ],
        searchWords: [
          'tip',
          'gratuity',
          'tip for barber',
          'tip for stylist',
          'pay out tips',
          'tips owed',
          'tips different in reports and accounting',
          'tip without a name',
          'tips not the same',
        ],
      },
    },
  },
  {
    id: 'receipt',
    group: 'sales',
    roles: ['owner', 'manager', 'cashier', 'staff', 'accountant'],
    route: '/sales',
    screens: ['/sales/[id]'],
    related: ['find-sale', 'google-review', 'tax', 'refund'],
    text: {
      en: {
        title: 'Share or print a receipt',
        short:
          'Right after a sale, tap the receipt button: share it on a phone, print it on a computer, or send it on WhatsApp. To send it again later, open the sale in More → Sales.',
        steps: [
          'After you save a sale, tap [[sale.shareReceipt]] (phone), [[sale.printReceipt]] (computer) or [[sale.sendWhatsApp]].',
          'To send it again later, open [[tabs.more]] and tap [[more.rows.sales]].',
          'Tap the sale.',
          'Tap [[sale.printReceipt]] / [[sale.shareReceipt]], or [[sale.sendWhatsApp]].',
          'The owner chooses what the counter offers after a sale, and the paper size, in More → [[more.rows.settings]] → [[more.rows.branch]] under [[branch.receipt]] and [[branch.receiptPaper]].',
        ],
        problems: [
          {
            q: 'Why is there no receipt button after a sale?',
            a: 'The owner set [[branch.receipt]] to [[branch.receiptModes.off]]. You can still open the sale in More → [[more.rows.sales]] and print or send it.',
          },
          {
            q: 'Why does WhatsApp ask me to pick a chat?',
            a: 'The customer has no phone number on their record, so you choose the chat yourself. Add their number to send it straight to them next time.',
          },
          {
            q: 'How do I give a tax invoice with the customer details?',
            a: 'On a sale with tax, open it in Sales and tap [[taxInvoice.title]].',
          },
          {
            q: 'What does the receipt say about packages, memberships and points?',
            a: 'What is left on a package or a gift card, the next membership payment with its amount and date (paid at the salon), and what the points are worth. It also has a link to the customer’s card.',
          },
        ],
        searchWords: [
          'receipt',
          'print bill',
          'send receipt',
          'WhatsApp receipt',
          'PDF',
          'reprint',
          'invoice copy',
        ],
      },
    },
  },
  {
    id: 'refund',
    group: 'sales',
    roles: ['owner', 'manager', 'cashier'],
    route: '/sales',
    screens: ['/sales/[id]'],
    related: ['find-sale', 'approvals', 'cash-closing', 'tips'],
    text: {
      en: {
        title: 'Refund a sale (all or part)',
        short:
          "Open the sale in More → Sales and tap Refund. Type the amount (all or part), choose how the money goes back and write a reason. The sale is never deleted: the refund is kept with it. The front desk needs a manager's or the owner's PIN.",
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.sales]].',
          'Tap the sale.',
          'Tap [[sales.refund]].',
          'Type the [[sales.refundAmount]]. It starts at the most that can be refunded.',
          'Choose how the money goes back: [[sale.methods.cash]], [[sale.methods.card]] or [[sale.methods.wallet]].',
          'Write the [[sales.reason]] (at least 3 letters).',
          'If the whole sale is refunded and the products can be sold again, turn on [[sales.restock]].',
          'Tap the refund button to confirm. If a PIN is asked for, a manager or the owner types it.',
        ],
        problems: [
          {
            q: "Why don't I see Refund?",
            a: 'Only the owner, managers and the front desk can refund. Staff members and accountants cannot. A sale already refunded in full has no Refund button.',
          },
          {
            q: 'Why does the refund ask for a PIN?',
            a: "The front desk always needs a manager's or the owner's PIN. A manager refunding a sale they rang up or served needs a second person's PIN.",
          },
          {
            q: "Why can't I refund a package sale?",
            a: 'A sale with a package is refunded only in full, before any session is used.',
          },
        ],
        searchWords: [
          'refund',
          'money back',
          'return',
          'reverse sale',
          'cancel sale',
          'void',
          'credit note',
        ],
      },
    },
  },
  {
    id: 'find-sale',
    group: 'sales',
    roles: ['owner', 'manager', 'cashier', 'staff', 'accountant'],
    route: '/sales',
    screens: ['/sales/[id]'],
    related: ['receipt', 'refund', 'customer-history', 'reports'],
    text: {
      en: {
        title: 'Find a past sale',
        short:
          "More → Sales lists this branch's recent sales by day, newest first. For an older sale, open the customer's record: their past sales are listed there.",
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.sales]] (staff members see [[more.rows.mySales]]).',
          'Scroll to the day. Each row shows the time, customer, staff member and total.',
          'Tap the sale to see its lines, payments and refunds.',
          'For an older sale, open [[tabs.customers]], tap the customer and scroll to their past sales.',
          'From a finished visit in [[tabs.queue]], tap the … button and [[queue.viewSale]].',
        ],
        problems: [
          {
            q: "Why can't I find an old sale in Sales?",
            a: "Sales shows the most recent sales of this branch only. Look on the customer's record instead.",
          },
          {
            q: 'Why do I see only my own sales?',
            a: 'Staff members see only their own sales, and only when the owner lets them take payment.',
          },
        ],
        searchWords: [
          'sales history',
          'old sale',
          'look up sale',
          'past bills',
          'receipt number',
          'search sale',
        ],
      },
    },
  },
  {
    id: 'tax',
    group: 'sales',
    roles: ['owner'],
    route: '/settings/tax',
    screens: ['/settings/tax-items'],
    related: ['receipt', 'salon-details', 'branches', 'change-price'],
    text: {
      en: {
        title: 'Tax: turn it on, the rate and the tax number on receipts',
        short:
          "When the salon is registered for tax (VAT, GST or sales tax, by country), the owner turns it on in Tax & Receipts. The rate comes from your country's tax table, and your tax number prints on every receipt.",
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branch]].',
          'Under [[branch.tax]], tap [[taxSettings.title]].',
          'Turn on [[taxSettings.registered]].',
          'If asked, choose your [[taxSettings.region]].',
          'Type your tax number. Its name follows your country, for example TRN in the UAE or GST number (GSTIN) in India.',
          'Where your country lets you choose, set [[taxSettings.pricesInclude]]: on if your prices already include tax, off to add tax at the till.',
          'Check the sample receipt, then tap [[common.save]].',
          'If some services or products are taxed differently, tap [[taxSettings.items]] and choose the tax type for each.',
        ],
        problems: [
          {
            q: 'Where do I type the tax rate?',
            a: "You don't: the rate comes from your country's (and province's or state's) tax table, so it is always right. In the US you type your combined sales tax rate.",
          },
          {
            q: 'Why did it say my tax number looks wrong?',
            a: 'It does not match the usual format for your country. It still saves; check the number.',
          },
          {
            q: "Why can't I open Tax & Receipts?",
            a: 'Only the owner can change tax settings.',
          },
        ],
        searchWords: [
          'VAT',
          'GST',
          'sales tax',
          'TRN',
          'tax number',
          'tax rate',
          'tax invoice',
          'tax registration',
        ],
      },
    },
  },
  {
    id: 'google-review',
    group: 'sales',
    roles: ['owner'],
    route: '/settings/branch',
    related: ['receipt', 'booking-link-google', 'booking-page'],
    text: {
      en: {
        title: 'Ask for a Google review on receipts (link and QR)',
        short:
          'Paste your Google review link in Branch Settings. Receipts then end with one short line and a QR code: the customer scans the QR code with their phone camera and it opens your Google review page. Each customer sees it at most once every 90 days.',
        steps: [
          'In your Google Business Profile, open Read reviews → Get more reviews, and copy the review link.',
          'In Saloqo, open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branch]].',
          'Scroll to [[googleReview.title]].',
          'Paste the link in [[googleReview.link]] and tap [[googleReview.save]].',
          'Tap [[googleReview.open]] to check that it opens your Google review page.',
          'Make sure [[googleReview.switch]] is on. It turns on by itself when you save your first link.',
          'From now on, printed and PDF receipts show the line and a QR code, and WhatsApp receipts show the link. The customer points their phone camera at the QR code and taps the link that appears.',
        ],
        problems: [
          {
            q: "Why can't I turn on the switch?",
            a: 'Add your Google review link first, then tap [[googleReview.save]].',
          },
          {
            q: "Why won't my link save?",
            a: "Only Google's own review links are allowed: g.page, maps.app.goo.gl, search.google.com/local/writereview or google.com/maps. Copy the link again from your Google Business Profile.",
          },
          {
            q: "Why didn't this receipt show the QR code?",
            a: "Each customer sees it at most once every 90 days, so their next receipts skip it. A sale with no customer always shows it. Google's rules also mean no gifts or discounts for reviews, so the words are fixed.",
          },
        ],
        searchWords: [
          'Google review',
          'review link',
          'scan QR code',
          'QR on receipt',
          'set Google review',
          'get reviews',
          'ratings',
        ],
      },
    },
  },
];
