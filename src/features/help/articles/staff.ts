/** Help articles: staff and logins. */
import type { HelpArticle } from '../model';

const ALL = ['owner', 'manager', 'cashier', 'staff', 'accountant'] as const;

export const STAFF_ARTICLES: HelpArticle[] = [
  {
    id: 'add-staff',
    group: 'staff',
    roles: ['owner'],
    route: '/staff',
    screens: ['/staff', '/staff/form', '/settings/team'],
    related: ['staff-login', 'commission', 'opening-hours', 'roles'],
    text: {
      en: {
        title: 'Add a staff member',
        short:
          'The owner adds each person in More → Staff with their job and pay. Turn on Can Sign In To The App to give them a login at the same time.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.staff]].',
          'Tap [[staff.add]].',
          'Type their [[staff.fields.name]] and choose their [[staff.fields.title]].',
          'Fill in [[staff.fields.salary]], [[staff.fields.commission]], [[staff.fields.phone]] and [[staff.fields.startedOn]]. In the UAE, also choose whether they are paid through [[staff.wps]].',
          'If they will use the app, turn on [[staff.canLogin]], then type a [[team.fields.username]] and a [[team.fields.password]].',
          'Tap [[common.save]]. Their page opens, where you can set their [[staff.roster]].',
        ],
        problems: [
          {
            q: "Why can't I see Add Staff?",
            a: 'Only the owner adds staff and sets their pay.',
          },
          {
            q: "Why can't I tap Save?",
            a: 'Check the name, the phone number and the commission (0 to 100). A login needs a username of 3 to 20 letters, numbers, dots or dashes, and a password of at least 8 characters.',
          },
          {
            q: 'Why does it say the username is taken?',
            a: 'Each username can be used once in your salon. The person is saved already: change the username and tap [[common.save]] again to add the login.',
          },
        ],
        searchWords: [
          'new employee',
          'hire',
          'add barber',
          'add stylist',
          'add worker',
          'team member',
          'new staff',
        ],
      },
    },
  },
  {
    id: 'staff-login',
    group: 'staff',
    roles: ['owner'],
    route: '/staff',
    screens: ['/staff', '/staff/[id]'],
    related: ['roles', 'staff-password', 'sign-in-problems', 'add-staff'],
    text: {
      en: {
        title: 'Give a staff member a login, and how they sign in',
        short:
          'The owner makes the login on the person’s page. Staff then sign in with the salon code, their username and their password.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.staff]] and tap the person.',
          'Under [[staff.loginTitle]], tap [[staff.createLogin]].',
          'Under [[staff.appAccess]], choose what they can do: [[roles.manager]], [[roles.cashier]] or [[roles.staff]].',
          'Type a [[team.fields.username]] and a [[team.fields.password]], then tap [[team.create]].',
          'Give them the salon code (shown at the top of [[more.rows.staff]]), their username and their password.',
          'On the sign-in page they tap [[auth.signIn.staff]], type the [[auth.fields.salonCode]], [[auth.fields.username]] and [[auth.fields.password]], and tap [[auth.signIn.action]].',
        ],
        problems: [
          {
            q: "Why can't I see Create Login?",
            a: 'Only the owner makes logins, and only for someone who has no login yet.',
          },
          {
            q: 'Does a new login cost more?',
            a: 'When plans are on, Starter and Advanced cover 5 people who sign in at each branch. On Starter each person more adds a small price; on Advanced, move to Team for more. The app tells you before you save. Staff without a login are free.',
          },
          {
            q: 'How do I make an accountant login?',
            a: 'Tap [[staff.add]] and choose the Accountant job. An accountant gets a login only, with no pay record. This is part of Advanced and Team.',
          },
        ],
        searchWords: [
          'username',
          'staff sign in',
          'salon code',
          'create user',
          'app access',
          'staff account',
        ],
      },
    },
  },
  {
    id: 'roles',
    group: 'staff',
    roles: ['owner', 'manager', 'accountant'],
    route: '/staff/logins',
    screens: ['/staff/logins'],
    related: ['staff-login', 'controls', 'add-staff', 'staff-password'],
    text: {
      en: {
        title: 'The five login types and what each can do',
        short:
          'Each person sees only what their job needs. There are five login types: Owner, Manager, Front Desk, Stylist / Therapist and Accountant.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.staff]] and tap [[logins.title]].',
          'Tap a login type at the top to see what it can do, area by area.',
          '[[roles.owner]]: everything, in every branch.',
          '[[roles.manager]]: runs the day — bookings, sales, refunds with a reason, cash approval and branch reports. No salaries, payroll, prices, logins or plan.',
          '[[roles.cashier]]: bookings, checkout, customers, petty cash and a blind cash count. Bigger discounts and refunds need a manager’s PIN.',
          '[[roles.staff]]: their own bookings, their clients’ notes, their own sales, commission, tips and payslips.',
          '[[roles.accountant]]: books, reports, supplier bills, expenses and payroll. They can’t sell, refund or touch the cash drawer.',
        ],
        problems: [
          {
            q: 'How do I change someone’s login type?',
            a: 'The owner opens the person in More → [[more.rows.staff]] → [[staff.manageLogin]], chooses the new type and confirms. Their records stay.',
          },
          {
            q: 'Why can’t a staff member take payments?',
            a: 'Staff take payments only when the owner turns this on in More → [[more.rows.settings]] → [[more.rows.controls]].',
          },
        ],
        searchWords: [
          'permissions',
          'access',
          'what can staff see',
          'manager rights',
          'front desk',
          'receptionist',
          'cashier',
        ],
      },
    },
  },
  {
    id: 'staff-branches',
    group: 'staff',
    roles: ['owner'],
    route: '/settings/branches',
    screens: ['/staff'],
    related: ['branches', 'add-staff', 'staff-login'],
    text: {
      en: {
        title: 'Staff in more than one branch',
        short:
          'A login works in the branch where it was made. To add someone to another branch, open that branch first, then add them there.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branches]].',
          'Tap [[branches.open]] next to the branch.',
          'Open [[tabs.more]] → [[more.rows.staff]] and tap [[staff.add]].',
          'Fill in their details, turn on [[staff.canLogin]] if they will use the app, and tap [[common.save]].',
        ],
        problems: [
          {
            q: 'Can one person work in two branches with one login?',
            a: 'The app has no button for this yet. Write to us in More → [[more.yourAccount]] → [[support.title]] and we will help.',
          },
          {
            q: "Why can't I switch branches?",
            a: 'Only the owner sees every branch and opens another one in More → [[more.rows.settings]] → [[more.rows.branches]].',
          },
        ],
        searchWords: [
          'move staff',
          'transfer staff',
          'other branch',
          'second branch',
          'branch staff',
        ],
      },
    },
  },
  {
    id: 'staff-password',
    group: 'staff',
    roles: ['owner', 'manager'],
    route: '/staff',
    screens: ['/staff/[id]'],
    related: ['sign-in-problems', 'staff-login', 'staff-leaves'],
    text: {
      en: {
        title: 'A staff member forgot their password',
        short:
          'Staff can’t reset their own password by email. The owner, or a manager for the front desk and floor staff of their branch, sets a new one.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.staff]] and tap the person.',
          'Under [[staff.loginTitle]], tap [[staff.manageLogin]].',
          'Type a [[team.newPassword]] of at least 8 characters.',
          'Tap [[team.resetPassword]].',
          'Tell them the new password. They can change it later in their profile: [[tabs.more]] → [[more.yourAccount]] → their name → [[profile.password]].',
        ],
        problems: [
          {
            q: "Why can't I see Password & Sign-in?",
            a: 'The owner can do it for anyone. A manager can do it only for Front Desk and Stylist logins in a branch they share.',
          },
          {
            q: 'They forgot their username or the salon code',
            a: 'Both are on their page under [[staff.loginTitle]]. The owner also sees the salon code at the top of [[more.rows.staff]] and on the More page.',
          },
          {
            q: 'It says [[errors.disabled]]',
            a: 'Their login was switched off. Tap [[staff.manageLogin]] → [[team.enable]].',
          },
        ],
        searchWords: [
          'reset password',
          'new password',
          'locked out',
          'cannot login',
          'forgot password staff',
        ],
      },
    },
  },
  {
    id: 'quick-switch',
    group: 'staff',
    roles: ALL,
    route: '/more',
    screens: ['/more'],
    related: ['controls', 'discount', 'refund', 'staff-password'],
    text: {
      en: {
        title: 'Quick-switch PIN and Switch User on a shared phone',
        short:
          'On a shared counter phone, each person sets a 4-digit PIN once. Then anyone can switch to themselves with their PIN instead of their password.',
        steps: [
          'Open [[tabs.more]] → [[more.yourAccount]] and tap [[more.rows.pin]].',
          'Type your [[quickSwitch.pin]] and the same again under [[quickSwitch.pinAgain]].',
          'Tap [[quickSwitch.savePin]].',
          'To switch, open [[tabs.more]] and tap [[more.rows.switch]].',
          'Tap the person, type their PIN and tap [[quickSwitch.switch]].',
          'Someone not on the list yet signs in once under [[quickSwitch.addTitle]] with their password, then sets their own PIN.',
        ],
        problems: [
          {
            q: "Why can't I see Switch User?",
            a: 'It shows after you set your own PIN in [[more.rows.pin]].',
          },
          {
            q: 'Why is my PIN refused?',
            a: 'Use 4 digits that are not all the same or in a row. After too many wrong PINs it locks for 15 minutes: sign in with the password instead.',
          },
          {
            q: 'What else is the PIN for?',
            a: 'Owners and managers type it to approve a big discount, a price change or a refund on the spot.',
          },
        ],
        searchWords: [
          'pin code',
          'change user',
          'shared device',
          'counter phone',
          'switch account',
          'approval pin',
        ],
      },
    },
  },
  {
    id: 'controls',
    group: 'staff',
    roles: ['owner'],
    route: '/settings/controls',
    screens: ['/settings/controls'],
    related: ['roles', 'discount', 'refund', 'change-price'],
    text: {
      en: {
        title: 'Controls: what staff may do (discounts, prices, refunds)',
        short:
          'Controls set, per branch, the discount and petty-cash limits without a manager’s PIN, the cash-closing rules, and what floor staff may do.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.controls]].',
          'Set the [[controls.discountLimit]]. Above it, a manager or the owner approves with their PIN.',
          'Set the [[controls.pettyCashLimit]] for the front desk.',
          'Under [[controls.cash]], set the difference that needs a reason, the difference that alerts the owner, and [[controls.blindCount]]. Also set from which difference the drawer is counted twice and only the owner approves.',
          'For floor staff, turn on or off: taking payments, seeing their clients’ phone numbers, and adding their own bookings.',
          'Tap [[controls.save]].',
        ],
        problems: [
          {
            q: 'Can staff change a price or refund a sale?',
            a: 'No. Floor staff never change prices or refund. The front desk needs a manager’s or the owner’s PIN; a manager gives a reason. This is the same in every salon.',
          },
          {
            q: "Why can't I see Controls?",
            a: 'Only the owner sets them. They are for the branch you have open.',
          },
          {
            q: 'Why does it say nobody here can approve?',
            a: 'The owner or a manager of this branch first sets a quick-switch PIN in More → [[more.yourAccount]] → [[more.rows.pin]].',
          },
        ],
        searchWords: [
          'limits',
          'discount limit',
          'permissions',
          'approval',
          'staff rules',
          'manager pin',
        ],
      },
    },
  },
  {
    id: 'staff-leaves',
    group: 'staff',
    roles: ['owner', 'manager'],
    route: '/staff',
    screens: ['/staff/[id]'],
    related: ['staff-password', 'payroll', 'add-staff'],
    text: {
      en: {
        title: 'A staff member leaves: turn off their login',
        short:
          'Switch off their login at once so they can’t sign in. The owner can also remove them from the staff; their sales and pay records are kept.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.staff]] and tap the person.',
          'To stop them signing in, tap [[staff.manageLogin]] → [[team.disable]].',
          'To take them off the staff (owner), tap [[staff.remove.button]], then [[staff.remove.action]].',
          'If they have sales, attendance or pay on record, they are archived instead: hidden from the lists, with their login off.',
          'To stop their base pay on the right day (owner), tap [[common.edit]], set the [[staff.fields.leftOn]] and tap [[common.save]].',
        ],
        problems: [
          {
            q: "Why can't I delete them completely?",
            a: 'Sales, attendance and pay records must be kept for your records, and in many countries by law, so the person is archived instead.',
          },
          {
            q: 'They came back. How do I undo it?',
            a: 'Open them under [[staff.archivedSection]] and tap [[staff.remove.restore]], or [[staff.manageLogin]] → [[team.enable]].',
          },
          {
            q: "Why can't I remove someone?",
            a: 'Only the owner removes staff. A manager can switch off Front Desk and Stylist logins in a branch they share.',
          },
        ],
        searchWords: [
          'fire',
          'resign',
          'quit',
          'disable login',
          'remove staff',
          'delete employee',
          'archive',
        ],
      },
    },
  },
];
