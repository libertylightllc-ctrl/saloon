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
    related: ['plan-inactive', 'branches', 'staff-login', 'help'],
    text: {
      en: {
        title: 'Your plan and paying for it',
        short:
          'The owner sees the plan, pays for it and downloads invoices in More → Plan & Billing. Each branch has a monthly price that covers a number of people who sign in.',
        steps: [
          'On the website (www.saloqo.com), open [[tabs.more]] and tap [[more.rows.plan]].',
          'Check your plan and how long it runs, under [[plan.name]].',
          'Choose 1, 6 or 12 months.',
          'To pay by card, tap [[plan.card.action]]. The plan switches on as soon as the payment goes through.',
          'To pay by bank transfer, send the money with your salon code as the reference, then tap [[plan.requestAction]]. The plan switches on when the payment arrives.',
          'Download each payment’s invoice under [[plan.invoices.title]] → [[plan.invoices.download]].',
        ],
        problems: [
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
          'subscription',
          'pay',
          'price',
          'invoice',
          'billing',
          'renew',
          'pilot code',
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
          'Owner: open www.saloqo.com, then [[tabs.more]] → [[more.rows.plan]].',
          'Choose how many months and pay by card or bank transfer.',
          'If you already paid and it is still not active, open [[tabs.more]] → [[support.title]] and write to us.',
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
          'Signed in already? Change your own password in [[tabs.more]] → your name → [[profile.password]].',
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
          'Open [[tabs.more]].',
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
          'Still stuck? Tap [[help.askTeam]], or open [[tabs.more]] → [[support.title]].',
          'Type your question under [[support.message]] and tap [[support.send]]. Our assistant answers straight away, and a person from the team steps in when needed.',
          'You can also tap [[support.whatsapp]].',
        ],
        problems: [
          {
            q: 'Where do I see the answer?',
            a: 'In More → [[support.title]]. You also get a notification for every answer.',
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
];
