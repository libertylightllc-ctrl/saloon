/** Help articles: plan, signing in, deleting the account, and help itself. */
import type { HelpArticle } from '../model';

const ALL = ['owner', 'manager', 'cashier', 'staff', 'accountant'] as const;

export const PLAN_ARTICLES: HelpArticle[] = [
  {
    id: 'plan-billing',
    group: 'plan',
    roles: ['owner'],
    route: '/plan',
    screens: ['/plan'],
    related: ['plans-prices', 'upgrade-plan', 'plan-inactive', 'help'],
    text: {
      en: {
        title: 'Your plan and paying for it',
        short:
          'The owner sees the plan, pays for it and downloads invoices in More → Settings → Plan & Billing. Each branch has a monthly price that covers a number of people who sign in. It does not renew by itself: the owner gets a reminder 14 days before the end, 3 days before and on the last day.',
        steps: [
          'On the website (www.saloqo.com), open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.plan]].',
          'Check your plan and how long it runs, under [[plan.name]].',
          'Choose your plan and 3, 6 or 12 months.',
          'To pay by card, tap [[plan.card.action]]. The plan switches on as soon as the payment goes through.',
          'To pay by bank transfer, send the money with your salon code as the reference, then tap [[plan.requestAction]]. The plan switches on when the payment arrives.',
          'Download each payment’s invoice under [[plan.invoices.title]] → [[plan.invoices.download]].',
        ],
        problems: [
          {
            q: 'Does my plan renew by itself?',
            a: 'No. The owner gets a reminder 14 days before the end, 3 days before and on the last day, on Home and with an alert. To go on, choose a plan again in [[more.rows.plan]]. If you pay early, you lose nothing.',
          },
          {
            q: 'Can I choose a plan during my free time?',
            a: 'Yes, at any time. You keep every free day: the paid time starts the day after your free time ends.',
          },
          {
            q: "Why can't I tap the pay buttons?",
            a: 'Confirm your email address first: open the link we sent you. If you already asked for a plan, there is nothing to send again; it switches on once the payment arrives.',
          },
          {
            q: 'Do staff who never sign in count?',
            a: 'No. Only people with a login count. Staff without a login are free.',
          },
        ],
        searchWords: [
          'renew plan',
          'renew my subscription',
          'subscription',
          'pay',
          'price',
          'invoice',
          'billing',
          'renew',
          'payment',
        ],
      },
    },
  },
  {
    id: 'plan-inactive',
    group: 'plan',
    roles: ALL,
    screens: ['/', '/plan'],
    related: ['plan-billing', 'help', 'sign-in-problems'],
    text: {
      en: {
        title: 'The app says the plan is not active',
        short:
          'When the free time has ended or the plan is not paid, nothing new can be saved. Everything already saved stays and can still be viewed. Only the owner can switch the plan on.',
        steps: [
          'If you are not the owner, ask the owner to switch the plan on.',
          'Owner: open www.saloqo.com, then [[tabs.more]] → [[more.rows.settings]] → [[more.rows.plan]].',
          'Choose a plan and how many months, and pay by card or bank transfer.',
          'If you already paid and it is still not active, open [[tabs.more]] → [[more.yourAccount]] → [[support.title]] and write to us.',
        ],
        problems: [
          {
            q: 'Is my data gone?',
            a: 'No. Everything you saved stays, and you can still look at it. Only new work can’t be saved until the plan is on.',
          },
          {
            q: 'It says [[plan.grace.line]]',
            a: 'A card payment was disputed with the bank. The salon stays open until that date. The owner can pay again in [[more.rows.plan]].',
          },
        ],
        searchWords: [
          'cannot save',
          'locked',
          'expired',
          'trial ended',
          'free time ended',
          'not active',
          'subscription ended',
        ],
      },
    },
  },
  {
    id: 'sign-in-problems',
    group: 'plan',
    roles: ALL,
    route: '/sign-in',
    screens: ['/profile'],
    related: ['staff-password', 'staff-login', 'plan-inactive', 'help'],
    text: {
      en: {
        title: "I can't sign in / I forgot my password",
        short:
          'Owners sign in with their email and can reset the password by email. Staff sign in with the salon code and their username; the owner or a manager sets a new password for them.',
        steps: [
          'Owner: on the sign-in page, tap [[auth.signIn.owner]], then [[auth.signIn.forgot]].',
          'Type your email and tap [[auth.forgot.send]].',
          'Type the [[auth.fields.code]], your [[auth.fields.newPassword]] twice, and tap [[auth.forgot.reset]].',
          'Staff: tap [[auth.signIn.staff]] and type the [[auth.fields.salonCode]], [[auth.fields.username]] and [[auth.fields.password]].',
          'Staff who forgot their password: ask the owner or your manager to set a new one.',
          'Signed in already? Change your own password in [[tabs.more]] → [[more.yourAccount]] → your name → [[profile.password]].',
        ],
        problems: [
          {
            q: 'It says [[errors.wrong_password]]',
            a: 'Check you chose [[auth.signIn.owner]] or [[auth.signIn.staff]] correctly. Staff also need the right salon code.',
          },
          {
            q: 'It says [[errors.disabled]]',
            a: 'The owner switched your login off or removed you from the staff. Ask the owner.',
          },
          {
            q: 'It says [[errors.unknown_salon]]',
            a: 'Check the salon code with the owner. The owner may have changed it; your username and password stay the same.',
          },
        ],
        searchWords: [
          'login',
          'log in',
          'forgot password',
          'reset password',
          'locked out',
          'salon code',
          'cannot login',
        ],
      },
    },
  },
  {
    id: 'delete-account',
    group: 'plan',
    roles: ['owner'],
    route: '/more',
    screens: ['/more'],
    related: ['backup', 'staff-leaves', 'plan-billing'],
    text: {
      en: {
        title: 'Delete your salon or account',
        short:
          'Only the owner can delete the account. It closes the salon: every login stops working, your team’s too. Records the tax law requires are kept for at least five years.',
        steps: [
          'Open [[tabs.more]] → [[more.yourAccount]].',
          'Under [[more.account]], tap [[account.delete.row]].',
          'Read what happens. To keep a copy of your data, tap [[account.delete.backupFirst]] first.',
          'Type [[account.delete.word]] in the box.',
          'Tap [[account.delete.action]].',
        ],
        problems: [
          {
            q: "Why can't I see Delete My Account?",
            a: 'Only the owner can delete the account. To stop a staff member signing in, see "A staff member leaves".',
          },
          {
            q: 'Can I open the salon again later?',
            a: 'No. Once the owner deletes the account, the salon cannot be reopened.',
          },
        ],
        searchWords: [
          'close account',
          'delete salon',
          'remove account',
          'cancel',
          'close business',
          'erase data',
        ],
      },
    },
  },
  {
    id: 'help',
    group: 'plan',
    roles: ALL,
    route: '/support',
    screens: ['/support', '/help', '/help/[id]'],
    related: ['getting-started', 'sign-in-problems', 'plan-inactive'],
    text: {
      en: {
        title: 'Help: the "?" button, searching help and talking to the team',
        short:
          'Every screen has a "?" with help for that screen. You can search all help, and if you are still stuck, write to the Saloqo team in Help & Support.',
        steps: [
          'Tap the "?" at the top of the screen. You see the help [[help.forThisScreen]] first.',
          'To find something else, type in [[help.search]].',
          'In an article, tap [[help.takeMeThere]] to open the right screen. If [[help.inYourSalon]] shows, it lists what is not set up yet in your salon; [[help.checkFix]] opens it.',
          'Still stuck? Tap [[help.askTeam]], or open [[tabs.more]] → [[more.yourAccount]] → [[support.title]].',
          'Type your question under [[support.message]] and tap [[support.send]]. Our assistant answers straight away, and a person from the team steps in when needed.',
          'You can also tap [[support.whatsapp]].',
        ],
        problems: [
          {
            q: 'Where do I see the answer?',
            a: 'In More → [[more.yourAccount]] → [[support.title]]. You also get a notification for every answer.',
          },
          {
            q: 'It says the conversation was closed',
            a: 'Write again and it opens again.',
          },
        ],
        searchWords: [
          'support',
          'contact',
          'question',
          'problem',
          'chat',
          'whatsapp',
          'customer service',
        ],
      },
    },
  },
  {
    id: 'plans-prices',
    group: 'plan',
    roles: ['owner'],
    route: '/plan',
    screens: ['/plan'],
    related: ['starter-includes', 'billing-periods', 'upgrade-plan', 'price-country'],
    text: {
      en: {
        title: 'Starter, Advanced and Team: plans and prices',
        short:
          'There are three plans. Every branch pays by the number of people who sign in there. Plan & Billing shows the price for your salon before you pay.',
        steps: [
          'On the website (www.saloqo.com), open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.plan]].',
          'Choose 3, 6 or 12 months at the top. The prices change with it.',
          'Starter covers up to 5 people who sign in at a branch, and each person more adds a small price. Advanced is for branches with up to 5 people.',
          'Team is for a branch with 6 to 10 people. Each person above 10 adds a small price.',
          'Tap a plan to see what you pay now and the day it runs until.',
        ],
        problems: [
          {
            q: 'Are taxes included?',
            a: 'No. [[plan.taxLine]] Card payments show the tax before you pay.',
          },
          {
            q: 'I have two branches of different sizes. What do I pay?',
            a: 'All branches are on one plan, and each pays by its own people. On Starter, a branch pays a small price for each person above 5. On Team, a smaller branch with up to 5 people pays the Advanced price.',
          },
          {
            q: 'I was paying before these plans came. Does my price change?',
            a: 'No. You keep your earlier price and every feature while you renew within 30 days of each end date. You can also choose a new plan.',
          },
        ],
        searchWords: [
          'how much',
          'cost',
          'price list',
          'plans',
          'fees',
          'monthly price',
          'which plan',
        ],
      },
    },
  },
  {
    id: 'billing-periods',
    group: 'plan',
    roles: ['owner'],
    route: '/plan',
    related: ['plans-prices', 'plan-billing', 'upgrade-plan'],
    text: {
      en: {
        title: 'Paying for 3, 6 or 12 months',
        short:
          'You pay in advance for 3, 6 or 12 months. 6 months cost 10% less and 12 months 20% less. Nothing renews by itself.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.plan]].',
          'Choose [[plan.length.3]], 6 or 12 months.',
          'Check the total and the end date.',
          'Pay with [[plan.card.action]], or send a bank transfer and tap [[plan.requestAction]].',
        ],
        problems: [
          {
            q: 'Can I pay for one month?',
            a: 'No. The shortest time is 3 months. The price is shown per month so you can compare.',
          },
          {
            q: 'Will you charge my card again?',
            a: 'No. There is no automatic renewal. The app reminds you before the end date, and you choose again.',
          },
          {
            q: 'What if I renew early?',
            a: 'The new time is added after your paid days, so you lose nothing.',
          },
        ],
        searchWords: [
          'billing period',
          'quarterly',
          'yearly',
          'annual',
          'one month',
          'auto renew',
          'discount',
          'renew',
        ],
      },
    },
  },
  {
    id: 'starter-includes',
    group: 'plan',
    roles: ['owner'],
    route: '/plan',
    related: ['plans-prices', 'upgrade-plan', 'product-list', 'pay-commission'],
    text: {
      en: {
        title: 'What the Starter plan includes',
        short:
          'Starter runs the day: queue, bookings, sales, closing, customers, services and commission. Salaries, stock, packages and full reports are in Advanced and Team.',
        steps: [
          'In Starter: queue and walk-ins, bookings and your online booking page.',
          'Quick sale with receipts, expenses, daily closing and the tax report.',
          'Customers, services and a simple product list with names and prices.',
          'Commission for each person by day and month, the staff rota, and [[myPay.title]].',
          'In Advanced and Team: salaries, attendance and leave, stock and supplier bills, packages, memberships, loyalty, gift cards, home service, a price by person, the waitlist, group bookings, free time inside a service, the pet report, licence reminders, the cleaning log, accounting, full reports and an accountant login.',
          'A screen that is not in your plan shows [[plan.locked.title]] and [[plan.locked.action]].',
        ],
        problems: [
          {
            q: 'I moved to Starter. Where are my old records?',
            a: 'Everything saved stays and can be read. Customers can still use packages and gift cards they bought, and you can still refund.',
          },
          {
            q: 'Can I sell products on Starter?',
            a: 'Yes. Add the name and price in your product list, then sell in Quick Sale. Stock is not counted.',
          },
        ],
        searchWords: [
          'part of advanced',
          'locked feature',
          'missing feature',
          'starter limits',
          'compare plans',
          'basic plan',
        ],
      },
    },
  },
  {
    id: 'upgrade-plan',
    group: 'plan',
    roles: ['owner'],
    route: '/plan',
    related: ['plans-prices', 'starter-includes', 'staff-login'],
    text: {
      en: {
        title: 'Move to a higher or lower plan',
        short:
          'A move up starts today, and your unused days are taken off the price. A move down starts when your paid time ends.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.plan]], or tap [[plan.locked.action]] on a locked screen.',
          'Choose the plan and 3, 6 or 12 months.',
          'Read the line under the price: it shows what is taken off and the new end date.',
          'Pay by card, or by bank transfer and tap [[plan.requestAction]].',
        ],
        problems: [
          {
            q: 'I need a 6th person at my branch',
            a: 'On Starter, just make the login: each person above 5 adds a small price from your next payment. Advanced allows 5 people at a branch, so move to Team first. Staff without a login are free.',
          },
          {
            q: "Why can't I choose this plan?",
            a: 'If a branch has more than 5 people, Advanced does not fit: choose Starter or Team. If you already paid for a change that has not started, wait until it starts. If your unused days are worth more than the new price, choose a longer time.',
          },
          {
            q: 'Do I get money back when I move down?',
            a: 'No. Your plan now stays until its last paid day, then the lower one starts.',
          },
        ],
        searchWords: [
          'upgrade',
          'downgrade',
          'change plan',
          'more staff',
          'sixth person',
          'switch plan',
        ],
      },
    },
  },
  {
    id: 'price-country',
    group: 'plan',
    roles: ['owner'],
    route: '/plan',
    related: ['plans-prices', 'help'],
    text: {
      en: {
        title: 'What your price depends on',
        short: 'Your price depends on where your salon works, not where you are when you pay.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.plan]] to see the price for your salon.',
          'The final price shows there before you pay.',
          'If the app asks for a mobile number from the country of your salon, type it and tap [[plan.choose.addPhone]].',
        ],
        problems: [
          {
            q: 'The country is wrong. How do I change it?',
            a: 'Before your first payment, change it in the app. After a payment only the Saloqo team can change it: write to us in [[support.title]].',
          },
          {
            q: 'My number is from another country',
            a: 'Change it to a number from your salon’s country, or write to us in [[support.title]] and we will help.',
          },
        ],
        searchWords: ['country price', 'mobile number', 'price in my country'],
      },
    },
  },
];
