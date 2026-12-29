/** Help articles: packages, memberships, loyalty and gift cards. */
import type { HelpArticle } from '../model';

export const PREPAID_ARTICLES: HelpArticle[] = [
  {
    id: 'sell-package',
    feature: 'packages',
    group: 'prepaid',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/sale',
    related: ['make-package', 'use-package', 'member-card'],
    text: {
      en: {
        title: 'Sell a package to a customer',
        short:
          'Packages are sold in Sale, like a service: add the package, choose the customer, then save the sale.',
        steps: [
          'Open [[tabs.sale]].',
          'Tap [[sale.tabs.prepaid]] at the top.',
          'Under [[prepaid.packages.title]], tap [[common.add]] on the package.',
          'Tap [[sale.checkout]].',
          'Under [[sale.customer]], choose the customer. A package always belongs to one customer.',
          'Choose how they pay and tap [[sale.save]].',
        ],
        problems: [
          {
            q: "Why can't I see Packages & Memberships in Sale?",
            a: 'It shows once your salon has a package or membership to sell. The owner makes one in More → [[more.rows.packages]].',
          },
          {
            q: "Why can't I save the sale?",
            a: 'A package needs a customer: choose one under [[sale.customer]], or add a new customer there.',
          },
        ],
        searchWords: [
          'sell package',
          'sell packages',
          'selling packages',
          'bundle',
          'course',
          'sessions',
          'prepaid',
          'sell sessions',
          'package deal',
        ],
      },
    },
  },
  {
    id: 'make-package',
    feature: 'packages',
    group: 'prepaid',
    roles: ['owner'],
    route: '/settings/packages',
    related: ['sell-package', 'use-package', 'make-membership'],
    text: {
      en: {
        title: 'Make a package (owner)',
        short:
          'A package is a number of sessions sold upfront for one price, for example 5 haircuts. The owner makes it in More → Packages.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.packages]] (under [[tabs.customers]]).',
          'Tap [[common.new]].',
          'Type the [[prepaid.packages.name]].',
          'Under [[prepaid.packages.servicesAndSessions]], tick each service and set how many sessions it gives.',
          'Type the [[services.fields.price]] the customer pays for the whole package. The summary shows how much they save.',
          'Under [[prepaid.form.validity]], choose how many months it lasts, or [[prepaid.common.noExpiry]].',
          'Turn on [[prepaid.packages.allowSharing]] if family or friends may use the sessions. With more than one branch, choose where it is sold.',
          "If you want, type the [[prepaid.memberships.terms]]: your rules, shown on the receipt and on the customer's card.",
          'Tap [[common.save]]. It now shows in Sale under [[sale.tabs.prepaid]].',
        ],
        problems: [
          {
            q: "Why can't I see Packages in More?",
            a: 'Only the owner makes packages.',
          },
          {
            q: 'Why is Save off?',
            a: 'A package needs a name, at least one service and a price.',
          },
          {
            q: 'I changed a package. Do customers who bought it change too?',
            a: 'No. Changes apply to new sales only; customers keep what they paid for.',
          },
          {
            q: 'How do I see who has it now?',
            a: 'Tap the line that says how many are active on its card: it lists the customers and what each has left. The full list is in More → [[more.rows.reports]] → [[reports.types.prepaid]].',
          },
          {
            q: 'Can it be used at a home visit?',
            a: 'Yes, while [[homeVisits.prepaid.atHome]] is on. The customer then pays only the travel fee. What is already sold keeps the rule it was sold with.',
          },
          {
            q: 'Can a package be for small dogs only?',
            a: 'Yes, at a pet salon. Under each service, tap the sizes it is for. With none chosen it works for every size.',
          },
        ],
        searchWords: [
          'create package',
          'new package',
          'bundle',
          'session pack',
          'course of treatments',
          'prepaid sessions',
        ],
      },
    },
  },
  {
    id: 'use-package',
    group: 'prepaid',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/sale',
    related: ['sell-package', 'customer-history', 'refund'],
    text: {
      en: {
        title: 'Use a package session at checkout',
        short:
          'Add the service as usual, choose the customer at checkout, then tap Use Package on that service. The session comes off the package and the service costs nothing.',
        steps: [
          'Open [[tabs.sale]] and add the service the customer is having.',
          'Tap [[sale.checkout]].',
          'Under [[sale.customer]], choose the customer who holds the package (or someone it is shared with).',
          'Under the service, tap [[prepaid.packages.use]]. It shows how many sessions are left.',
          'Tap [[sale.save]]. The receipt shows how many sessions are left.',
        ],
        problems: [
          {
            q: "Why don't I see Use Package?",
            a: 'Choose the customer first. The button shows only for a service the package includes, while it has sessions left and has not ended.',
          },
          {
            q: 'A session was used by mistake. How do I give it back?',
            a: "The owner or a manager opens the customer's page, finds the package and returns the session ([[prepaid.packages.returnSession]]).",
          },
          {
            q: "Why can't a staff member check out?",
            a: 'A staff member takes payments only when the owner turns it on in More → [[more.rows.settings]] → [[more.rows.controls]].',
          },
          {
            q: 'How do I know what the customer has prepaid?',
            a: 'At the top of [[tabs.sale]], tap [[sale.chooseCustomer]]. The services they have prepaid say [[sale.prepaid]] and how many are left. At checkout, [[prepaid.checkout.useFirst]] marks the one to use first; you still tap it yourself.',
          },
        ],
        searchWords: [
          'redeem package',
          'use session',
          'package visit',
          'deduct session',
          'prepaid session',
          'free with package',
        ],
      },
    },
  },
  {
    id: 'make-membership',
    feature: 'memberships',
    group: 'prepaid',
    roles: ['owner'],
    route: '/settings/memberships',
    related: ['sell-membership', 'pause-membership', 'member-card'],
    text: {
      en: {
        title: 'Make a membership (owner)',
        short:
          'A membership is a monthly plan: a set number of visits, unlimited visits, or a % off. The owner makes it in More → Memberships, with optional joining fee, minimum months, pause days and terms.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.memberships]].',
          'Tap [[common.new]] and type the [[prepaid.memberships.name]].',
          'Choose the [[prepaid.memberships.servicesItCovers]] and type the [[prepaid.memberships.monthlyPrice]].',
          'Under [[prepaid.memberships.whatItGives]], choose [[prepaid.memberships.visitsPerMonth]], [[prepaid.common.unlimited]] or [[prepaid.common.percentOff]], and fill in the number.',
          'Set the [[prepaid.memberships.graceDays]]: how many days a late payment still works. Choose whether to [[prepaid.memberships.carryOver]].',
          'If you want: [[prepaid.memberships.joiningFee]], [[prepaid.memberships.minMonths]], [[prepaid.memberships.maxPause]] and [[prepaid.memberships.terms]]. For Unlimited, set [[prepaid.memberships.dailyLimit]].',
          'Tap [[common.save]]. It now shows in Sale under [[sale.tabs.prepaid]].',
        ],
        problems: [
          {
            q: "Why can't the front desk pause a membership?",
            a: 'Only the owner and managers pause, and only when the plan has pause days a year set.',
          },
          {
            q: 'Why is Save off?',
            a: 'A membership needs a name, at least one service and a monthly price.',
          },
          {
            q: 'I changed a membership. Do current members change too?',
            a: 'No. Changes apply to new sales only.',
          },
          {
            q: 'How do I see who has it now?',
            a: 'Tap the line that says how many are active on its card: it lists the customers and what each has left. The full list is in More → [[more.rows.reports]] → [[reports.types.prepaid]].',
          },
          {
            q: 'Can it be used at a home visit?',
            a: 'Yes, while [[homeVisits.prepaid.atHome]] is on. The customer then pays only the travel fee. What is already sold keeps the rule it was sold with.',
          },
        ],
        searchWords: [
          'create membership',
          'monthly plan',
          'subscription',
          'member plan',
          'joining fee',
          'unlimited plan',
        ],
      },
    },
  },
  {
    id: 'sell-membership',
    feature: 'memberships',
    group: 'prepaid',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/sale',
    related: ['make-membership', 'pause-membership', 'member-card', 'sell-package'],
    text: {
      en: {
        title: 'Sell a membership and take the monthly payment',
        short:
          'Sell it in Sale like a package: add the membership, choose the customer, save the sale. Each month, take the payment at checkout with Pay Membership. Nothing is charged automatically.',
        steps: [
          'Open [[tabs.sale]] and tap [[sale.tabs.prepaid]].',
          'Under [[prepaid.memberships.title]], tap [[common.add]] on the membership. A joining fee, if any, is added to the first month.',
          'Tap [[sale.checkout]], choose the customer under [[sale.customer]], choose how they pay and tap [[sale.save]].',
          'Each month: when the payment is due within a week, or late, choose the customer at checkout and tap [[prepaid.checkout.payMembership]].',
          "Tap [[sale.save]]. The customer's page shows the next payment date under [[prepaid.common.nextPayment]].",
        ],
        problems: [
          {
            q: "Why can't I sell it to this customer?",
            a: 'The customer needs a phone number first, because reminders go by WhatsApp. Open their page, tap [[common.edit]] and add it.',
          },
          {
            q: 'Why does it say the membership is paused?',
            a: 'The monthly payment is late and the grace days have passed. Take the payment with [[prepaid.checkout.payMembership]] and it works again.',
          },
          {
            q: 'How do I remind the customer to pay?',
            a: "Open the customer's page. When the payment is near, the membership shows [[home.tomorrow.send]], which opens WhatsApp with the message.",
          },
        ],
        searchWords: [
          'sell membership',
          'sell memberships',
          'selling memberships',
          'sell subscription',
          'monthly payment',
          'renew membership',
          'membership fee',
          'pay membership',
          'join membership',
        ],
      },
    },
  },
  {
    id: 'pause-membership',
    group: 'prepaid',
    roles: ['owner', 'manager', 'cashier'],
    route: '/customers',
    screens: ['/customers/[id]'],
    related: ['sell-membership', 'make-membership', 'refund'],
    text: {
      en: {
        title: 'Pause or cancel a membership',
        short:
          "Open the customer's page and use the buttons on their membership: Pause moves the next payment later; Cancel Membership stops it renewing.",
        steps: [
          'Open [[tabs.customers]] and tap the customer.',
          'Find the membership under [[prepaid.memberships.title]].',
          'To pause: tap [[prepaid.pause.button]], type the [[prepaid.pause.days]] and tap [[prepaid.pause.button]]. The next payment moves later by those days.',
          'To cancel: tap [[prepaid.memberships.cancel]] and type a reason. The month already paid runs to its end.',
          'To give this month back too, turn on [[prepaid.memberships.refundThisMonth]] and choose how the money goes back.',
          'Tap the red button to confirm.',
        ],
        problems: [
          {
            q: "Why don't I see Pause?",
            a: 'Only the owner and managers pause, only while the membership is paid up, and only if the plan has pause days a year with some left this year.',
          },
          {
            q: "Why can't I cancel?",
            a: 'If the minimum months are not over yet, only the owner can cancel, with a reason. The front desk can only cancel with this month’s money back, with a manager’s or the owner’s PIN.',
          },
        ],
        searchWords: [
          'freeze membership',
          'hold membership',
          'stop membership',
          'end subscription',
          'travel pause',
          'cancel plan',
        ],
      },
    },
  },
  {
    id: 'member-card',
    group: 'prepaid',
    roles: ['owner', 'manager', 'cashier'],
    route: '/customers',
    screens: ['/customers/[id]', '/card/[token]'],
    related: ['sell-membership', 'loyalty', 'customer-history'],
    text: {
      en: {
        title: "The customer's card: link, QR and printable card",
        short:
          "A customer with a package, a membership or loyalty gets a free digital card: a private link with a QR code that always shows what they have left. Send it on WhatsApp or print it from the customer's page.",
        steps: [
          'Open [[tabs.customers]] and tap the customer.',
          'Scroll to [[prepaid.member.cardLink]] (under their packages and memberships, or under loyalty).',
          "Tap [[card.send]] to send the link on WhatsApp, or [[card.open]] to see it. The message is in the customer's language when the salon knows it.",
          'Tap [[card.print]] for a card to print and hand over.',
          'The customer can keep it on their phone: open the link and add it to the home screen.',
          'When staff who are signed in scan the QR, the customer’s page opens.',
        ],
        problems: [
          {
            q: "Why don't I see Card Link?",
            a: 'It shows for a customer with a current package or membership, or when loyalty is on. Only the owner, managers and the front desk see it.',
          },
          {
            q: 'The link was shared with the wrong person. What do I do?',
            a: 'Tap [[card.newLink]]. The old link stops working; send the new one.',
          },
          {
            q: 'Can it go in Apple Wallet or Google Wallet?',
            a: 'No. It is a web page; the customer adds it to their phone’s home screen instead.',
          },
          {
            q: 'Is the card on the receipt too?',
            a: 'Yes: a link on WhatsApp and on screen, and a small QR code on paper and PDF. The owner can turn it off in More → [[more.rows.settings]] → [[more.rows.branch]] with [[branch.cardOnReceipts]].',
          },
        ],
        searchWords: [
          'loyalty card',
          'membership card',
          'qr code',
          'digital card',
          'card link',
          'print card',
        ],
      },
    },
  },
  {
    id: 'loyalty',
    feature: 'loyalty',
    group: 'prepaid',
    roles: ['owner'],
    route: '/settings/loyalty',
    related: ['use-reward', 'member-card', 'gift-cards'],
    text: {
      en: {
        title: 'Turn on loyalty: stamps or points (owner)',
        short:
          'In More → Loyalty, the owner chooses a stamp card (buy a number of services, the next is free or discounted), points for money spent, or both.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.loyalty]].',
          'Under [[prepaid.loyalty.type]], choose [[prepaid.loyalty.stampCard]], [[prepaid.loyalty.points]], [[prepaid.loyalty.stampsAndPoints]] or [[prepaid.loyalty.off]].',
          'For stamps: set [[prepaid.loyalty.stampsForReward]], the [[prepaid.loyalty.reward]] ([[prepaid.loyalty.freeService]] or [[prepaid.common.percentOff]]) and the [[prepaid.loyalty.servicesThatEarn]].',
          'For points: set [[prepaid.loyalty.earnPoints]] and [[prepaid.loyalty.forEvery]], then [[prepaid.loyalty.pointsForReward]] and [[prepaid.loyalty.rewardValue]].',
          'If you want, set when stamps or points expire and the [[prepaid.loyalty.minimumPoints]].',
          'Check [[prepaid.loyalty.preview]], then tap [[common.save]].',
        ],
        problems: [
          {
            q: "Why can't I save?",
            a: 'A stamp card needs at least one service that earns stamps.',
          },
          {
            q: 'Do customers lose stamps if I change the rules?',
            a: 'No. Changes apply from now on; stamps and points already earned stay.',
          },
          {
            q: 'How does a customer earn?',
            a: 'Choose the customer at checkout. Stamps and points are added when the sale is saved.',
          },
          {
            q: 'What keeps points from ending?',
            a: 'Any purchase, also only a product. A visit is counted only when a service is done.',
          },
        ],
        searchWords: [
          'stamp card',
          'reward points',
          'loyalty program',
          'free 10th haircut',
          'points system',
          'rewards',
        ],
      },
    },
  },
  {
    id: 'use-reward',
    group: 'prepaid',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/sale',
    related: ['loyalty', 'use-package', 'quick-sale'],
    text: {
      en: {
        title: 'Use a reward or points at checkout',
        short:
          'Choose the customer at checkout. When a stamp reward is ready, tap Use Reward on the service; to spend points, set how many rewards under Use Points.',
        steps: [
          'Open [[tabs.sale]], add the services and tap [[sale.checkout]].',
          'Under [[sale.customer]], choose the customer. Their stamps and points show.',
          'Stamp reward ready? Under [[prepaid.checkout.useReward]], tap the service it should go on.',
          'Points: the line says what they are worth. Next to [[prepaid.checkout.usePoints]], tap + to take whole rewards off the bill, or tap [[prepaid.checkout.useMaximum]] for the most this bill allows.',
          'Tap [[sale.save]]. The receipt shows the stamps and points left, and what the points are worth.',
        ],
        problems: [
          {
            q: "Why don't I see Use Reward?",
            a: 'The customer needs enough stamps, and the service must be one that earns stamps (one of it, not already paid by a package or membership).',
          },
          {
            q: "Why can't I use their points?",
            a: 'Points come off in whole rewards only, and only once the customer has the minimum points the owner set.',
          },
          {
            q: 'How do I add a stamp the customer missed?',
            a: "On the customer's page, under [[prepaid.loyalty.title]], tap [[prepaid.loyalty.addStamps]]. The owner and managers give a reason; the front desk needs a manager's or the owner's PIN.",
          },
        ],
        searchWords: [
          'redeem reward',
          'free service',
          'spend points',
          'redeem points',
          'stamp reward',
          'loyalty discount',
        ],
      },
    },
  },
  {
    id: 'gift-cards',
    feature: 'gift_cards',
    group: 'prepaid',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/gift-cards',
    related: ['gift-card-page', 'quick-sale', 'split-payment', 'refund'],
    text: {
      en: {
        title: 'Sell and use a gift card',
        short:
          'Sell a gift card in Sale as a Custom Item for any amount; the customer gets a code. To use it, type the code at checkout under Pay With A Gift Card.',
        steps: [
          'To sell: open More → [[more.rows.giftCards]] and tap [[giftCards.sell]] (or in [[tabs.sale]], tap [[sale.customItem]] and choose [[sale.customKinds.gift_card]]).',
          'Type the [[giftCard.amount]]. For a gift, add who it is from, who it is for and a message if you want; they show on the gift card page. Tap [[sale.addToBasket]].',
          'Tap [[sale.checkout]], take the payment and tap [[sale.save]]. Give the customer the code shown, or tap [[giftCards.sendCard]]. The code and a QR code also print on the receipt.',
          'To use: at [[sale.checkout]], type the code under [[giftCard.name]] → [[giftCard.payWith]] and tap [[giftCard.check]].',
          'The card pays up to what is left on it. Pay the rest another way, then tap [[sale.save]].',
          'To see every card and what is left, open More → [[more.rows.giftCards]] and search by code, customer or phone.',
        ],
        problems: [
          {
            q: 'Do gift cards from my old app work here?',
            a: 'Yes, once the owner has brought them in under [[more.rows.bringData]]. Type the old code under [[giftCard.name]] → [[giftCard.payWith]].',
          },
          {
            q: 'Why is there no tax on the gift card sale?',
            a: 'Tax is charged when the card is used for services or products, not when it is sold.',
          },
          {
            q: 'Why does it say the code is not found?',
            a: 'Check the code on the receipt. A card that is used up shows that it has nothing left.',
          },
          {
            q: "Why can't I refund a gift card?",
            a: 'A gift card is refunded whole, and only before any of it is used.',
          },
          {
            q: 'Does a gift card end?',
            a: 'Only if the owner turns it on: More → [[more.rows.giftCards]], under how long gift cards last. It counts for cards sold after that. The money stays on a card that ended, and the owner can give it a new end date. Check your local law first.',
          },
        ],
        searchWords: [
          'voucher',
          'gift voucher',
          'gift certificate',
          'store credit',
          'gift card balance',
          'redeem gift card',
        ],
      },
    },
  },
  {
    id: 'gift-card-page',
    feature: 'gift_cards',
    group: 'prepaid',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/gift-cards',
    screens: ['/gift/[token]'],
    related: ['gift-cards', 'member-card', 'receipt'],
    text: {
      en: {
        title: 'The gift card page',
        short:
          'Every gift card has its own private page with the code, what is left and the message on it. Send it on WhatsApp from the sale or from More → Gift Cards.',
        steps: [
          'Right after you sell a card, tap [[giftCards.sendCard]]. WhatsApp opens with the message; you choose who gets it.',
          'Later: open [[tabs.more]] and tap [[more.rows.giftCards]], then find the card.',
          'Tap [[sale.sendWhatsApp]] to send it, or [[giftCards.open]] to see the page as the person sees it.',
          'The page shows the code, what is left, who it is from and for, and the last day if it has one. The QR code on the receipt opens the same page.',
          'Sent to the wrong person? The owner or a manager taps [[giftCards.newCode]] and gives a reason. The money stays; the old code and link stop working.',
          'If the card has an end date, the owner can move it with [[prepaid.packages.newEndDate]] or tap [[giftCards.removeEnd]].',
        ],
        problems: [
          {
            q: 'Does Saloqo send the gift card by itself?',
            a: 'No. Staff send it, or the customer opens it from the QR code on the receipt.',
          },
          {
            q: 'Can anyone find the page on Google?',
            a: 'No. The link cannot be guessed and search engines are told to leave it out. But whoever has the link sees the code, so it should be kept private.',
          },
          {
            q: 'A gift card sold before has no page?',
            a: 'It has one too. Open it in [[more.rows.giftCards]]. Cards sold before never get an end date.',
          },
        ],
        searchWords: [
          'gift card link',
          'gift card page',
          'send gift card',
          'gift card whatsapp',
          'gift card qr',
          'extend gift card',
          'gift card expired',
        ],
      },
    },
  },
  {
    id: 'prepaid-report',
    group: 'prepaid',
    roles: ['owner', 'manager', 'accountant'],
    route: '/reports',
    related: ['reports', 'make-package', 'make-membership', 'gift-cards'],
    text: {
      en: {
        title: 'Prepaid & Loyalty report',
        short:
          'One report lists every customer with a package, membership, gift card or points, what each has left, and for the owner and accountant what the salon still owes. It is as of today, for all branches.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.reports]] (the accountant: [[tabs.reportsTab]]).',
          'Tap [[reports.types.prepaid]] at the top.',
          'Choose [[prepaid.report.sections.packages]], [[prepaid.report.sections.memberships]], [[prepaid.report.sections.gift_cards]] or [[prepaid.report.sections.points]].',
          '[[prepaid.report.sections.packages]]: those ending in 30 days come first. [[prepaid.report.sections.memberships]]: overdue ones first, then those due this week.',
          'Tap a customer to open their page.',
          'Tap [[reports.csv]] for a spreadsheet of the list you see, or print it.',
        ],
        problems: [
          {
            q: 'Why don’t I see amounts owed?',
            a: 'Only the owner and the accountant see them. A manager sees the lists for the branches they work in.',
          },
          {
            q: 'What does it mean that it is the same as in my books?',
            a: 'Saloqo adds up what is left on packages and gift cards and compares it with your books. If they ever differ, the report says by how much; please contact support.',
          },
          {
            q: 'Why are there no phone numbers?',
            a: 'Phone numbers are only in the owner’s spreadsheet.',
          },
          {
            q: 'Are points in my books?',
            a: 'No. What points are worth is an estimate: it counts full rewards only, as if all were used today.',
          },
        ],
        searchWords: [
          'who has a package',
          'active members',
          'members list',
          'expiring packages',
          'due memberships',
          'money owed to customers',
          'gift card balance total',
          'liability',
        ],
      },
    },
  },
];
