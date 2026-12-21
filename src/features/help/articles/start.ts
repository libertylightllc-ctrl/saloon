/** Help articles: start (first day, salon and branch details, open days, salon type, the app on a phone, language). */
import type { HelpArticle } from '../model';

const ALL = ['owner', 'manager', 'cashier', 'staff', 'accountant'] as const;

export const START_ARTICLES: HelpArticle[] = [
  {
    id: 'getting-started',
    group: 'start',
    roles: ['owner'],
    route: '/',
    screens: ['/', '/more'],
    related: ['add-staff', 'salon-details', 'opening-cash', 'add-service'],
    text: {
      en: {
        title: 'Getting Started: your first day with Saloqo',
        short:
          'Create your owner account and answer the five setup questions. Then the [[home.setup.title]] card on Home takes you through 11 steps, one at a time, and ticks a step only when it is really done.',
        steps: [
          'On the sign-in page, tap [[auth.signIn.createAccount]] and make your owner account.',
          'Answer the five setup steps: [[setup.steps.mode.title]], [[setup.steps.business.title]], [[setup.steps.country.title]], [[setup.steps.branch.title]] and [[setup.steps.tax.title]]. Then tap [[setup.create]].',
          'Open [[tabs.home]]. The [[home.setup.title]] card shows how many of the 11 steps are done and what is next.',
          'Tap [[home.setup.action]]. It opens the screen for the next step.',
          'The 11 steps: add your salon details (address, phone and open days), check your services, add your staff, confirm your tax settings, set the opening cash, count your opening stock, add your suppliers, turn on online booking, add your Google review link, make your first sale and close your first day.',
          'After the 11 steps, the card suggests two more that are worth it: [[home.setup.steps.prepaid]] and [[home.setup.steps.loyalty]]. Tap [[home.setup.notNow]] to hide it for 7 days.',
        ],
        problems: [
          {
            q: "Why can't I see [[home.setup.title]]?",
            a: 'Only the owner sees it, for the branch open now, and it goes away once every step is done. [[home.setup.notNow]] hides it for 7 days on this device when only the newer steps or the two extra ones are left.',
          },
          {
            q: 'Why does it still say [[home.setup.steps.services]]?',
            a: 'This step is done once you have looked at your services: change, add or delete one in More → [[more.rows.services]]. At least one service must be on sale.',
          },
          {
            q: 'Why is a step not ticked when I did it?',
            a: 'Each step is checked in your salon, so it is ticked only when it is really done. Salon details need the address, phone and open days. Services need a price above 0. Staff counts the staff at this branch, with or without a login. The first day counts once a closing is sent, not a draft.',
          },
          {
            q: "Why can't I save sales or bookings yet?",
            a: "When the salon's free time has ended, nothing new can be saved until the plan is on. The owner opens More → [[more.rows.plan]].",
          },
        ],
        searchWords: [
          'setup',
          'set up',
          'start',
          'first time',
          'new salon',
          'onboarding',
          'how to begin',
        ],
      },
    },
  },
  {
    id: 'salon-details',
    group: 'start',
    roles: ['owner'],
    route: '/settings/branch',
    screens: ['/settings/branch', '/profile'],
    related: ['branches', 'salon-type', 'receipt', 'booking-page'],
    text: {
      en: {
        title: 'Change your salon name, logo and contact details',
        short:
          "The salon's name is in Your Profile. The branch name, address, phone and logo are in Branch Settings, for the branch you have open.",
        steps: [
          'To change the salon name: open [[tabs.more]] and tap your name at the top. Under [[profile.salon]], type the new [[profile.salonName]] and tap [[profile.save]].',
          'To change the branch details: open [[tabs.more]] and tap [[more.rows.branch]].',
          'Under [[branch.details]], change the [[branch.fields.name]], [[branch.fields.address]] or [[branch.fields.phone]].',
          'For the logo: under [[branch.seller.title]], tap [[branch.logo.add]] (or [[branch.logo.change]]) and choose a picture. The logo saves on its own.',
          'In the same place you can add your [[branch.seller.legalName]] and [[branch.seller.licenceNumber]]. They print on receipts.',
          'Tap [[common.save]] at the bottom.',
        ],
        problems: [
          {
            q: "Why can't I see Branch Settings?",
            a: 'Only the owner can change the salon and branch details.',
          },
          {
            q: 'Why did the details of my other branch not change?',
            a: 'Branch Settings change only the branch you have open. Open the other one in More → [[more.rows.branches]] → [[branches.open]], then change it.',
          },
          {
            q: 'Why does my phone number not save?',
            a: 'Use the full number. If it is still refused, start with + and the country code.',
          },
        ],
        searchWords: [
          'rename salon',
          'business name',
          'address',
          'phone number',
          'logo',
          'salon photo',
          'licence number',
        ],
      },
    },
  },
  {
    id: 'branches',
    group: 'start',
    roles: ['owner'],
    route: '/settings/branches',
    screens: ['/settings/branches'],
    related: ['salon-details', 'staff-branches', 'plan-billing', 'opening-hours'],
    text: {
      en: {
        title: 'Add a branch or change its details',
        short:
          'Add a branch in More → Branches. To change a branch, open it there first; Branch Settings then change that branch.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.branches]].',
          'Tap [[branches.new]].',
          'Type the [[branches.name]], [[branch.fields.address]] and [[branch.fields.phone]], and choose the [[branch.mode]].',
          'Tap [[branches.add]]. The new branch starts with the same tax, receipt and open-day settings as your first branch.',
          'To work in a branch, tap [[branches.open]] next to it. The whole app now shows that branch.',
          'To change its details, open [[tabs.more]] → [[more.rows.branch]] and tap [[common.save]] when done.',
        ],
        problems: [
          {
            q: "Why can't I add a branch?",
            a: 'Only the owner adds branches. Each branch needs its own name, and a salon can have up to 20 branches.',
          },
          {
            q: 'Does a new branch cost more?',
            a: 'When plans are on, each branch adds its own monthly price from your next payment. The app shows the price before you add it. Nothing is charged at that moment.',
          },
          {
            q: 'Why is my staff not in the new branch?',
            a: 'Logins stay in the branch they were made in. Open the new branch, then add its staff in More → [[more.rows.staff]].',
          },
        ],
        searchWords: [
          'new branch',
          'second shop',
          'another location',
          'switch branch',
          'open branch',
          'multiple branches',
        ],
      },
    },
  },
  {
    id: 'opening-hours',
    group: 'start',
    roles: ['owner', 'manager'],
    route: '/settings/branch',
    screens: ['/settings/branch', '/staff/[id]'],
    related: ['booking-page', 'new-booking', 'attendance', 'salon-details'],
    text: {
      en: {
        title: 'Set opening days and hours',
        short:
          "The owner chooses the days the branch is open. There are no salon opening times: each staff member's shift times decide which times can be booked.",
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.branch]] (owner only).',
          'Under [[branch.fields.openDays]], tap a day to turn it on or off. Then tap [[common.save]].',
          'For the hours, open [[tabs.more]] → [[more.rows.staff]] and tap a staff member.',
          'Next to [[staff.roster]], tap [[staff.editRoster]].',
          'For each day they work, set [[staff.from]] and [[staff.to]] in 24-hour time, like 09:00 and 18:30. Leave their days off empty.',
          'Tap [[staff.saveRoster]]. Do the same for each staff member.',
        ],
        problems: [
          {
            q: "Why can't I set opening and closing times?",
            a: 'The salon has open days only. Bookings can be made at any time on an open day until staff have shifts; after that, only shift times are offered.',
          },
          {
            q: "Why can't I change the open days?",
            a: 'Only the owner can. A manager can change the staff shifts.',
          },
          {
            q: 'Why is someone marked late?',
            a: 'Clocking in after the shift start (10 minutes by default) counts as late. Someone with no shifts is never marked late.',
          },
        ],
        searchWords: [
          'opening times',
          'working hours',
          'closed day',
          'holiday',
          'shift times',
          'roster',
          'timings',
        ],
      },
    },
  },
  {
    id: 'salon-type',
    group: 'start',
    roles: ['owner'],
    route: '/settings/branch',
    screens: ['/settings/branch'],
    related: ['salon-details', 'branches', 'getting-started'],
    text: {
      en: {
        title: 'Choose the salon type (and what it changes)',
        short:
          'The salon type changes the look of the app and its words, for everyone in that branch. For example, staff are called Barber, Stylist or Therapist.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.branch]].',
          'Under [[branch.mode]], tap the type that fits: [[auth.salonType.gents]], [[auth.salonType.ladies]], [[auth.salonType.unisex]] or [[auth.salonType.wellness]].',
          'Tap [[branch.switchTo]] to confirm.',
          'The app changes its look and words at once for everyone signed in to this branch. Your services, customers and sales stay as they are.',
        ],
        problems: [
          {
            q: 'Why did the words change for my team?',
            a: 'The salon type is set per branch and applies to everyone working there.',
          },
          {
            q: 'Where are Rooms?',
            a: 'Treatment rooms show in Branch Settings for [[auth.salonType.ladies]] and [[auth.salonType.wellness]] branches only.',
          },
          {
            q: "Why can't I change the salon type?",
            a: 'Only the owner can change it.',
          },
        ],
        searchWords: [
          'salon mode',
          'barber shop',
          'ladies salon',
          'gents salon',
          'unisex',
          'spa',
          'change look',
          'theme',
        ],
      },
    },
  },
  {
    id: 'add-to-phone',
    group: 'start',
    roles: ALL,
    route: '/add-to-phone',
    screens: ['/add-to-phone'],
    related: ['notifications', 'language', 'sign-in-problems'],
    text: {
      en: {
        title: 'Add Saloqo To Your Phone',
        short:
          'Put Saloqo on your home screen with its own icon, so it opens full screen like an app. Nothing to download from a store.',
        steps: [
          'Open www.saloqo.com in Safari or Chrome on iPhone, or in Chrome on Android, and sign in.',
          'Open [[tabs.more]] and tap [[addToPhone.title]].',
          'The page shows the steps for your phone and browser. Follow them one by one.',
          'Open Saloqo from its new icon from now on.',
        ],
        problems: [
          {
            q: 'Why does it say this browser cannot add Saloqo?',
            a: 'Some browsers cannot add apps. Open www.saloqo.com in Chrome, Edge or Safari.',
          },
        ],
        searchWords: [
          'install',
          'home screen',
          'app icon',
          'shortcut',
          'download app',
          'install app',
        ],
      },
    },
  },
  {
    id: 'language',
    group: 'start',
    roles: ALL,
    route: '/more',
    screens: ['/more'],
    related: ['add-to-phone', 'getting-started', 'help'],
    text: {
      en: {
        title: 'Change the app language',
        short:
          'Each person chooses their own language in More. Saloqo comes in English, Arabic, Hindi, Urdu, Spanish, French and Portuguese.',
        steps: [
          'Open [[tabs.more]].',
          'Under [[more.app]], tap [[language.title]].',
          'Choose your language. The app changes at once.',
        ],
        problems: [
          {
            q: 'Why did the app restart?',
            a: 'Switching between Arabic or Urdu and any other language restarts the app, to turn the layout right to left or back.',
          },
          {
            q: 'Why did my team not get my language?',
            a: 'The language is for you only. Each person chooses their own.',
          },
        ],
        searchWords: ['arabic', 'urdu', 'hindi', 'english', 'translate', 'change language'],
      },
    },
  },
];
