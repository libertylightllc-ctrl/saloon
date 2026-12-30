/** Help articles: stock, gift cards and packages from another app (Release 5B). */
import type { HelpArticle } from '../model';

export const BALANCES_ARTICLES: HelpArticle[] = [
  {
    id: 'import-stock',
    feature: 'stock',
    group: 'start',
    roles: ['owner'],
    route: '/settings/bring-data',
    related: ['opening-stock', 'stock-count', 'import-undo', 'opening-balances'],
    text: {
      en: {
        title: 'Bring your stock from another app',
        short:
          'Open [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.stock]] and choose the file. You see the total before anything is saved.',
        steps: [
          'Open [[more.rows.bringData]] and tap [[bring.kind.stock]]. If you have no list, tap [[bring.choose.blankFor]] and fill it in.',
          'Choose the file and check the columns. [[bring.match.field.product]] and [[bring.match.field.qty]] are needed.',
          'If some products have no cost, type what one costs you, or use 0.',
          'Compare the total with your old app, then tap the import button. The stock is counted in for the branch you are in.',
        ],
        problems: [
          {
            q: 'Why was a product left out?',
            a: 'Each row says why. A product that already has stock in Saloqo is never replaced: use [[inventory.count]] for it. A product that is in the file more than once with different counts stays out until you correct the file.',
          },
          {
            q: 'Does it count as a purchase?',
            a: "No. No bill or expense is made, and your sales, profit and cash drawer don't change.",
          },
        ],
        searchWords: ['import stock', 'import inventory', 'upload products', 'move my products', 'products from excel', 'stock list file'],
      },
    },
  },
  {
    id: 'import-gift-cards',
    feature: 'gift_cards',
    group: 'start',
    roles: ['owner'],
    route: '/settings/bring-data',
    related: ['gift-cards', 'cancel-balance', 'opening-balances', 'import-undo'],
    text: {
      en: {
        title: 'Bring your gift cards from another app',
        short:
          'Open [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.gift_cards]] and choose the file with the money left on each card. The old codes keep working at your salon.',
        steps: [
          'Open [[more.rows.bringData]], tap [[bring.kind.gift_cards]] and choose the file.',
          'Check the columns. Only [[bring.match.field.balance]] is needed; [[bring.match.field.code]] is the code your customers already have.',
          'Say whose names are in the file, and whether tax was already charged when the cards were sold.',
          'Compare the total with your old app, then tap the import button. Nobody gets a message.',
          'When a customer pays, type the old code under [[giftCard.name]] → [[giftCard.payWith]] and tap [[giftCard.check]].',
        ],
        problems: [
          {
            q: 'Does every card also get a new code?',
            a: "Yes. You find both codes in [[more.rows.giftCards]]. The card's own page shows only the new one, and the old one works only when your staff type it at checkout.",
          },
          {
            q: 'Why were some cards left out?',
            a: "Cards with nothing left, or past their last day, don't come in. If two cards in the file have the same code, neither comes in until you correct the file. The list says why for each row.",
          },
        ],
        searchWords: ['import gift cards', 'old gift card code', 'gift cards from fresha', 'move vouchers', 'voucher from old system', 'old voucher'],
      },
    },
  },
  {
    id: 'import-packages',
    feature: 'packages',
    group: 'start',
    roles: ['owner'],
    route: '/settings/bring-data',
    related: ['use-package', 'cancel-balance', 'opening-balances', 'import-undo'],
    text: {
      en: {
        title: 'Bring packages with visits left',
        short:
          'Open [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.packages]] and choose the file with each customer, service and visits left.',
        steps: [
          'Open [[more.rows.bringData]], tap [[bring.kind.packages]], choose the file and check the columns.',
          'Answer the questions about tax and, with several branches, where the packages can be used.',
          'Say what each service is when the name is not in your list.',
          'Under [[bring.values.visits]], check what one visit cost the customer, without tax.',
          "Compare the total with your old app, then tap the import button. The package shows on the customer's page and is used at checkout like any other.",
        ],
        problems: [
          {
            q: 'A package has two services. What do I write?',
            a: 'One row for each service, with the same customer, package name and last day. They become one package.',
          },
          {
            q: 'Why does Saloqo ask what a visit is worth?',
            a: 'It is what you still owe the customer. When the visit is used, that amount becomes a sale in your books.',
          },
        ],
        searchWords: ['import packages', 'visits left', 'sessions left from old app', 'move packages', 'prepaid visits', 'course balance'],
      },
    },
  },
  {
    id: 'cancel-balance',
    group: 'start',
    roles: ['owner'],
    route: '/gift-cards',
    related: ['import-gift-cards', 'import-packages', 'opening-balances'],
    text: {
      en: {
        title: 'Cancel a balance you brought in',
        short:
          "Open the gift card or the customer's package, tap [[openingBalance.cancel]], and write what you gave back and why. Only the owner can do this.",
        steps: [
          'A gift card: open [[tabs.more]] → [[more.rows.giftCards]] and search by the old or the new code. A package: open the customer in [[tabs.customers]].',
          'Tap [[openingBalance.cancel]]. You see what is left and the most you can give back.',
          'Type the [[openingBalance.back]], or 0, and choose how you paid it.',
          'Write the reason and tap [[openingBalance.cancel]] again.',
        ],
        problems: [
          {
            q: 'Why is there no refund button on it?',
            a: 'It was sold in your old app, so there is no sale or receipt in Saloqo to refund.',
          },
          {
            q: 'How much can I give back?',
            a: 'For a gift card, at most the money left on it. For a package, at most the value of the visits left plus your tax. The sheet shows the amount.',
          },
          {
            q: 'Can I undo it?',
            a: "No. The card or package stays in the list as [[status.cancelled]] and can't be used again.",
          },
        ],
        searchWords: ['refund imported gift card', 'refund imported package', 'cancel imported package', 'cancel old balance', 'balance from old app'],
      },
    },
  },
  {
    id: 'opening-balances',
    group: 'start',
    roles: ['owner'],
    route: '/settings/bring-data',
    related: ['import-stock', 'import-gift-cards', 'import-packages', 'prepaid-report'],
    text: {
      en: {
        title: 'Opening balances: how they are booked',
        short:
          "Stock, gift cards and packages from your old app go into your books as opening balances. Your sales, profit and cash drawer don't change.",
        steps: [
          "Stock adds to what your salon owns. The other side is the owner's equity.",
          'Gift cards and packages add to what you owe your customers, until they are used.',
          'A gift card is taxed when it is used, as always in Saloqo. A package visit is used without more tax, because tax was charged when the package was sold.',
          'If it was different in your old app, ask your accountant, then tick [[bring.about.checked]]. The tick is kept with the import.',
          'To compare with your books, open [[more.rows.reports]] → [[reports.types.prepaid]].',
        ],
        problems: [
          {
            q: 'Why does nobody ask me about tax?',
            a: 'The questions are only for salons that charge tax, and only for gift cards and packages.',
          },
          {
            q: 'What if I give back more or less than was left?',
            a: "The difference goes to the owner's equity, not to your profit.",
          },
        ],
        searchWords: ['opening balance', 'opening entry', 'accountant import', 'tax on old gift cards', 'liability from old app', 'starting balance'],
      },
    },
  },
];
