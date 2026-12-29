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
            a: "When the salon's free time has ended, nothing new can be saved until the plan is on. The owner opens More → [[more.rows.settings]] → [[more.rows.plan]].",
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
    screens: ['/settings', '/settings/branch', '/profile'],
    related: ['branches', 'salon-type', 'receipt', 'booking-page'],
    text: {
      en: {
        title: 'Change your salon name, logo and contact details',
        short:
          "The salon's name is in Your Profile. The branch name, address, phone and logo are in Branch Settings, for the branch you have open.",
        steps: [
          'To change the salon name: open [[tabs.more]] → [[more.yourAccount]] and tap your name at the top. Under [[profile.salon]], type the new [[profile.salonName]] and tap [[profile.save]].',
          'To change the branch details: open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branch]].',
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
            a: 'Branch Settings change only the branch you have open. Open the other one in More → [[more.rows.settings]] → [[more.rows.branches]] → [[branches.open]], then change it.',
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
          'Add a branch in More → Settings → Branches. To change a branch, open it there first; Branch Settings then change that branch.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branches]].',
          'Tap [[branches.new]].',
          'Type the [[branches.name]], [[branch.fields.address]] and [[branch.fields.phone]], and choose the [[branch.mode]].',
          'Tap [[branches.add]]. The new branch starts with the same tax, receipt and open-day settings as your first branch.',
          'To work in a branch, tap [[branches.open]] next to it. The whole app now shows that branch.',
          'To change its details, open [[tabs.more]] → [[more.rows.settings]] → [[more.rows.branch]] and tap [[common.save]] when done.',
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
    related: ['special-hours', 'breaks', 'day-end', 'booking-page', 'new-booking', 'attendance'],
    text: {
      en: {
        title: 'Set opening days and hours',
        short:
          "The owner chooses the days the branch is open. Each staff member's shift times decide which times can be booked, inside the branch's usual hours if you set them.",
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branch]] (owner only).',
          'Under [[branch.fields.openDays]], tap a day to turn it on or off. Then tap [[common.save]].',
          'For the hours, open [[tabs.more]] → [[more.rows.staff]] and tap a staff member.',
          'Next to [[staff.roster]], tap [[staff.editRoster]].',
          'For each day they work, set [[staff.from]] and [[staff.to]] in 24-hour time, like 09:00 and 18:30. Leave their days off empty.',
          'Tap [[staff.saveRoster]]. Do the same for each staff member.',
        ],
        problems: [
          {
            q: 'Can I set opening and closing times for the whole branch?',
            a: 'Yes. Setup asks for them once for all open days. Later the owner opens [[more.rows.branch]] → [[hours.usual.title]] to change each day. The queue, the calendar and the booking page all follow them. Until they are set, the booking page does not show [[booking.everyDay]].',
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
    id: 'special-hours',
    group: 'start',
    roles: ['owner', 'manager'],
    route: '/hours',
    screens: ['/hours', '/hours/edit', '/hours/holidays'],
    related: ['breaks', 'opening-hours', 'booking-page', 'day-end'],
    text: {
      en: {
        title: 'Close for a holiday or set Ramadan hours',
        short:
          'Special Hours change your opening for some dates only: a closed day, a holiday, or other hours such as Ramadan. Customers cannot book outside them, and the normal hours come back by themselves.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.hours]].',
          'Tap [[hours.add]]. For a public holiday, tap [[hours.holidays.title]]. For the whole month of Ramadan, tap [[hours.ramadan.title]].',
          'Choose [[hours.kind.closed]] or [[hours.kind.open]], then the [[hours.fields.from]] and the [[hours.fields.to]].',
          'With other hours, set [[hours.from]] and [[hours.to]]. A night can run past midnight, until 6 AM. Under [[hours.staff.title]] you can give one person other hours or the day off.',
          'Tap [[common.save]]. Bookings that no longer fit are listed under [[hours.bookings.title]]. Move or cancel each one and tell the customer. Nothing is cancelled by itself.',
          'Tap [[hours.share.title]] to send the hours on WhatsApp or save a picture. Change them on Google yourself too.',
        ],
        problems: [
          {
            q: "Why can't I add special hours?",
            a: 'Only the owner and managers can. Other logins can see them.',
          },
          {
            q: 'What do customers see?',
            a: 'Your booking page shows the hours from 14 days before until the last day, and does not offer the closed times.',
          },
          {
            q: 'Who works on these days?',
            a: 'Everyone who normally works that weekday works the special hours. People on their day off stay off. A closed day never changes a salary.',
          },
          {
            q: 'Can I still serve someone on a closed day?',
            a: 'Yes. Only bookings stop. Walk-ins and sales still work.',
          },
        ],
        searchWords: [
          'public holiday',
          'eid',
          'christmas',
          'new year',
          'ramadan timing',
          'close the salon',
          'closed day',
          'closed for holiday',
          'different hours',
          'holiday hours',
        ],
      },
    },
  },
  {
    id: 'breaks',
    group: 'start',
    roles: ['owner', 'manager'],
    route: '/hours',
    screens: ['/hours'],
    related: ['special-hours', 'opening-hours', 'queue'],
    text: {
      en: {
        title: 'Add a prayer, lunch or afternoon break',
        short:
          'A break stops bookings at the same time on the days you choose, for the whole branch or for one person. There is no break until you add one.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.hours]] and tap [[hours.tabs.breaks]].',
          'Tap [[hours.breaks.add]] and choose the break, for example [[hours.breaks.names.friday_prayer]] or [[hours.breaks.names.lunch]].',
          'Check the [[hours.breaks.days]], [[hours.from]] and [[hours.to]]. Under [[hours.breaks.who]], choose [[hours.breaks.everyone]] or one person.',
          'Tap [[common.save]]. The break is grey on the calendar, and during it the queue says when everyone is back.',
        ],
        problems: [
          {
            q: 'Can a walk-in come during a break?',
            a: 'Yes. A break stops only bookings. You can still add a walk-in and make a sale.',
          },
          {
            q: 'How do I change or remove a break?',
            a: 'Tap the break in the list and change it, or tap [[hours.breaks.remove]]. Past days stay as they were.',
          },
        ],
        searchWords: [
          'prayer time',
          'jummah',
          'friday prayer',
          'lunch time',
          'siesta',
          'block time',
          'stop bookings',
          'pause',
        ],
      },
    },
  },
  {
    id: 'day-end',
    group: 'start',
    roles: ['owner'],
    route: '/settings/hours',
    screens: ['/settings/hours'],
    related: ['special-hours', 'opening-hours', 'cash-closing'],
    text: {
      en: {
        title: 'Open past midnight: choose when the day ends',
        short:
          "A business day ends at midnight. If you work later, let it end up to 6 AM: late sales then count in the same night, also in the closing and reports. Here you can also set usual opening hours and the branch's time zone.",
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] → [[more.rows.branch]] and tap [[hours.usual.title]] (owner only).',
          'Under [[hours.usual.day]], choose the time and tap [[common.save]]. The app says from which day it counts.',
          'For a branch in another time zone, turn on [[hours.usual.ownZone]], find the city and tap [[common.save]].',
          'For fixed opening times, turn on a day under [[hours.usual.week]], set [[hours.from]] and [[hours.to]], then tap [[common.save]].',
        ],
        problems: [
          {
            q: 'Do old sales and reports change?',
            a: 'No. Days that are over never move.',
          },
          {
            q: 'What if I close later only in Ramadan?',
            a: 'Leave this at [[hours.dayEnd.midnight]]. In [[more.rows.hours]] the day can end later for those dates only.',
          },
          {
            q: 'Do I have to set usual hours?',
            a: 'No. Without them, bookings follow the shifts. With them, bookings are taken only inside them.',
          },
        ],
        searchWords: [
          'past midnight',
          'after midnight',
          'late night',
          'closing time',
          'opening time',
          'time zone',
          'end of day',
          'night sales',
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
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branch]].',
          'Under [[branch.mode]], tap the type that fits: [[auth.salonType.gents]], [[auth.salonType.ladies]], [[auth.salonType.unisex]] or [[auth.salonType.wellness]]. For pets, choose [[auth.salonType.pets]].',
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
          {
            q: 'Can I change to or from [[auth.salonType.pets]]?',
            a: 'Only while the branch has no sales and no open bookings, because its services are for pets. For an existing salon, add a new branch instead.',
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
          'Open [[tabs.more]] → [[more.yourAccount]] and tap [[addToPhone.title]].',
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
    route: '/account',
    screens: ['/more', '/account'],
    related: ['add-to-phone', 'getting-started', 'help'],
    text: {
      en: {
        title: 'Change the app language',
        short:
          'Each person chooses their own language in More → Your Account. Saloqo comes in English, Arabic, Hindi, Urdu, Spanish, French and Portuguese.',
        steps: [
          'Open [[tabs.more]] → [[more.yourAccount]].',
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
