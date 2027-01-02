/** Help articles: reports. */
import type { HelpArticle } from '../model';

export const REPORTS_ARTICLES: HelpArticle[] = [
  {
    id: 'reports',
    group: 'reports',
    roles: ['owner', 'manager', 'accountant', 'staff'],
    route: '/reports',
    screens: ['/reports-tab'],
    related: ['prepaid-report', 'cash-closing', 'accounting', 'commission', 'approvals'],
    text: {
      en: {
        title: 'Reports: sales, staff, services',
        short:
          'Reports show one month at a time: sales by day, sales and services by staff member, cash closing, stock and more. Print them, share a PDF or export a CSV.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.reports]]. The accountant taps [[tabs.reportsTab]] at the bottom.',
          'Tap a report at the top, for example [[reports.types.monthly]] or [[reports.types.staff]].',
          'Pick the month.',
          '[[reports.types.monthly]] shows sales, tips, services, refunds and expenses for each day. Tips given back show beside them.',
          "[[reports.types.staff]] shows each person's services, sales, commission, tips and days worked. Tips here are after refunds.",
          '[[reports.types.prepaid]] shows who has packages, memberships, gift cards and points, as of today.',
          'Tap [[reports.csv]] for a spreadsheet, or share or print a PDF.',
        ],
        problems: [
          {
            q: 'Why do I see fewer reports than the owner?',
            a: 'A manager sees the reports for running the branch, without the books. A staff member sees only their own line, in More → [[more.rows.myReport]].',
          },
          {
            q: "Why can't I see a tax report?",
            a: 'The tax reports show only when tax is switched on for the branch.',
          },
          {
            q: "Why can't I export the customer list?",
            a: 'Only the owner can take the customer list out of the app.',
          },
          {
            q: 'Which days does the [[reports.control.title]] list?',
            a: 'Every day whose cash is still to be counted. Days counted with a later day and days without cash are listed too; they need nothing.',
          },
        ],
        searchWords: [
          'sales report',
          'monthly report',
          'staff sales',
          'export',
          'CSV',
          'PDF',
          'statistics',
          'how much did we make',
        ],
      },
    },
  },
  {
    id: 'compliance',
    feature: 'licences',
    group: 'reports',
    roles: ['owner', 'manager', 'accountant'],
    route: '/compliance',
    screens: ['/compliance/doc', '/old-papers'],
    related: ['hygiene-log', 'notifications', 'payroll'],
    text: {
      en: {
        title: 'Compliance: licences and documents with expiry dates',
        short:
          'Keep your licences and staff papers with their expiry dates. Keep the papers themselves in your shop. Saloqo warns you before each one expires.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.compliance]].',
          "On [[compliance.tabs.register]], tap a record, for example a licence or a staff member's card.",
          'Tap [[compliance.addDetails]] and pick the dates: [[compliance.fields.issued]] and [[compliance.fields.expires]].',
          'Set [[compliance.fields.reminder]] and tap [[common.save]].',
          'When you get the new one, open the record and tap [[compliance.renew]]. The old version stays in the history.',
          'For an inspector, open [[compliance.tabs.binder]] and tap [[compliance.binder.export]].',
        ],
        problems: [
          {
            q: 'Where do I keep the approval for a pet salon?',
            a: 'A pet salon has its own record, [[compliance.types.pet_permit]]. Under [[compliance.fields.localName]] type what your city calls it; that name then shows everywhere.',
          },
          {
            q: "Why can't I add or change a record?",
            a: 'The owner and managers keep the records. The accountant can only look at them.',
          },
          {
            q: 'Where do I keep a copy of a paper?',
            a: 'In your shop. Saloqo keeps only the dates, no copies and no numbers. If you have old copies here, the owner sees [[compliance.old.see]] and can download them.',
          },
          {
            q: 'I deleted a record by mistake.',
            a: 'Nothing is lost. Find it under [[compliance.removed]] at the end of the register and tap [[compliance.restore]].',
          },
          {
            q: 'Can I upload a copy of my licence?',
            a: 'No. Saloqo keeps no copies and no numbers, only the dates. Open [[more.rows.compliance]], tap the licence under [[compliance.tabs.register]], tap [[compliance.addDetails]], pick [[compliance.fields.expires]] and tap [[common.save]]. Keep the paper itself in your shop.',
          },
          {
            q: 'Why does WPS say there are no salaries?',
            a: '[[compliance.tabs.wps]] shows last month, and this month once you approve its payroll. [[compliance.wps.none]] means that payroll is not approved yet. Saloqo counts only people who are paid through WPS.',
          },
        ],
        searchWords: [
          'licence',
          'trade licence',
          'expiry',
          'documents',
          'visa',
          'health card',
          'inspection',
          'renewal',
          'upload a copy of my licence',
          'licence copy',
        ],
      },
    },
  },
  {
    id: 'hygiene-log',
    feature: 'licences',
    group: 'reports',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/compliance',
    related: ['compliance', 'notifications'],
    text: {
      en: {
        title: 'Hygiene log',
        short:
          "Once a day, someone ticks the hygiene checklist and signs it. Home shows a reminder until today's log is signed.",
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.hygiene]]. The owner and managers tap [[more.rows.compliance]], then [[compliance.tabs.hygiene]].',
          'Under [[compliance.hygiene.today]], tick each job that is done.',
          'Add a [[compliance.hygiene.note]] if you want.',
          'Tap [[compliance.hygiene.sign]].',
          'See the past days under [[compliance.hygiene.history]].',
        ],
        problems: [
          {
            q: "Why can't I sign the log?",
            a: "Today's log is already signed. You can sign again tomorrow.",
          },
          {
            q: "Why can't the accountant sign it?",
            a: 'The accountant can view compliance records but does not sign the hygiene log.',
          },
        ],
        searchWords: [
          'cleaning checklist',
          'sterilise',
          'hygiene',
          'daily checklist',
          'sanitation',
          'towels',
        ],
      },
    },
  },
  {
    id: 'notifications',
    group: 'reports',
    roles: ['owner', 'manager', 'cashier', 'staff', 'accountant'],
    route: '/notifications',
    screens: ['/notification-settings'],
    related: ['add-to-phone', 'online-booking-alerts'],
    text: {
      en: {
        title: 'Notifications and phone alerts',
        short:
          'The bell on Home lists your alerts: new bookings, cash closes, low stock, leave and more. On the website, turn on notifications to get them even when Saloqo is closed.',
        steps: [
          'On [[tabs.home]], tap the bell at the top to open [[notifications.title]].',
          'Tap an alert to open it, or tap [[notifications.markAll]].',
          'On the website: open [[tabs.more]] → [[more.yourAccount]] and tap [[webPush.title]].',
          'Tap [[webPush.turnOn]] and allow notifications when the browser asks.',
          'Tap [[webPush.sendTest]] to check it works.',
          'On iPhone, add Saloqo to your Home Screen first ([[addToPhone.title]]), then open it from there.',
        ],
        problems: [
          {
            q: 'Why does it say Blocked?',
            a: 'The browser or phone is blocking Saloqo. Follow the steps on the screen to allow it, then tap [[webPush.checkAgain]].',
          },
          {
            q: 'Why does it say Not Available on my iPhone?',
            a: 'Notifications need iOS 16.4 or later, and Saloqo must be opened from your Home Screen.',
          },
          {
            q: "Why don't I get every alert?",
            a: 'Each alert goes to the people who need it. For example, new online bookings go to the owner, managers, the front desk and the booked staff member.',
          },
          {
            q: 'Do alerts stop when I sign out?',
            a: 'Yes, on that device, while you are signed out. When you sign in again on the same device, they come back by themselves. Turned them off yourself? Then they stay off. Another person who signs in there never gets your alerts, and your other devices stay as they are.',
          },
        ],
        searchWords: [
          'alerts',
          'bell',
          'push notifications',
          'reminders',
          'web push',
          'not getting notifications',
        ],
      },
    },
  },
  {
    id: 'team-alerts',
    group: 'staff',
    roles: ['owner', 'manager'],
    route: '/notification-settings',
    screens: [],
    related: ['notifications', 'attendance'],
    text: {
      en: {
        title: 'Alerts about your team',
        short:
          'The owner and the managers can hear when somebody is not in yet, when people clock in or out, and when a staff member signs in on a new device.',
        steps: [
          'Open [[tabs.more]] → [[more.yourAccount]] and tap [[webPush.title]]. Or tap the bell on [[tabs.home]], then [[teamAlerts.settings]].',
          'Under [[teamAlerts.title]], turn each alert on or off.',
          '[[teamAlerts.notIn]] is on from the start. The owner chooses how many minutes after the shift began.',
          '[[teamAlerts.clockedIn]] and [[teamAlerts.clockedOut]] are off until you turn them on.',
          'To hear them on a phone, tap [[webPush.turnOn]] on that phone too. Otherwise you see them only in the bell.',
        ],
        problems: [
          {
            q: 'Does my team know about these alerts?',
            a: 'Yes, one line under Clock In says so. Please tell your team yourself too: in some countries an employer must do that.',
          },
          {
            q: 'Why did I get no alert although somebody was not there?',
            a: 'The person needs a shift in Attendance, and your team must use Clock In. No alert comes on a day off, on leave or when the salon is closed, and never before the time your branch counts as late.',
          },
          {
            q: 'Who gets these alerts?',
            a: 'The owners, and the managers of that branch. Each of them has their own switches. The front desk and other staff never get them.',
          },
          {
            q: 'I have a big team. Will I get an alert for everybody?',
            a: 'No. Everybody from the same time stands in one alert, and there is at most one alert of a kind in 15 minutes for each branch.',
          },
          {
            q: 'What does New Device mean?',
            a: 'A staff member signed in on a phone or computer your salon has not used before. If nobody knows about it, change that person’s password. In the first days, staff you know can bring one such alert each when they sign in again. That is normal.',
          },
          {
            q: 'Which plans have them?',
            a: 'New Device is in every plan. The alerts about clocking in are in the plans with Attendance.',
          },
        ],
        searchWords: [
          'not in yet',
          'staff late alert',
          'tell me when somebody is late',
          'stylist is late',
          'who clocked in',
          'alert clock in',
          'alert clock out',
          'new device',
          'staff did not come',
          'no show staff',
          'attendance alert',
        ],
      },
    },
  },
  {
    id: 'backup',
    group: 'reports',
    roles: ['owner'],
    route: '/settings/backup',
    related: ['delete-account', 'reports'],
    text: {
      en: {
        title: 'Backup & Recovery',
        short:
          "The owner can download all the salon's data as one ZIP file of spreadsheets (CSV). Keep it somewhere private.",
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.backup]].',
          'Tap [[backup.download]].',
          'Wait while it reads each list.',
          'Save or share the ZIP file somewhere safe.',
        ],
        problems: [
          {
            q: "Why can't I see Backup & Recovery?",
            a: 'Only the owner can download a backup.',
          },
          {
            q: 'How do I restore a backup?',
            a: 'There is no restore button. Nothing financial is ever deleted, so a mistake is fixed with a refund or a reversal. The backup is your own copy.',
          },
          {
            q: 'What is in the file?',
            a: 'All the lists of your salon: customers, bookings, home visits, sales, staff, stock and the books. PINs, private links and photos are not in it.',
          },
        ],
        searchWords: [
          'export all data',
          'download data',
          'backup',
          'restore',
          'copy of data',
          'ZIP',
        ],
      },
    },
  },
];
