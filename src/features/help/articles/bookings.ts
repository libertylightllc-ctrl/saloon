/** Help articles: bookings. */
import type { HelpArticle } from '../model';

export const BOOKINGS_ARTICLES: HelpArticle[] = [
  {
    id: 'booking-page',
    group: 'bookings',
    roles: ['owner'],
    route: '/settings/branch',
    related: ['booking-link-google', 'online-booking-alerts', 'opening-hours', 'booking-notes'],
    text: {
      en: {
        title: 'Your booking page: turn it on and share the link',
        short:
          'Every branch can have its own free booking page, where customers see your services, prices and free times and book. The owner turns it on in Branch Settings and shares the link. There is no commission.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.branch]].',
          'Scroll to [[booking.owner.title]].',
          'Turn on [[booking.owner.switch]]. Your link shows under it.',
          'Tap [[booking.owner.copy]] (or [[booking.owner.share]] on a phone) and paste the link on Instagram, WhatsApp or Google.',
          'Tap [[booking.owner.open]] to see the page as your customers see it.',
          'To pick a different link, tap [[booking.owner.change]], type it and tap [[booking.owner.saveLink]]. The old link keeps working.',
          'If you like, add a [[booking.owner.cover]] and your Instagram on the same card.',
        ],
        problems: [
          {
            q: 'Where do online bookings go?',
            a: 'Straight into [[tabs.queue]], marked [[queue.badges.online]]. The team gets an alert.',
          },
          {
            q: 'Why does my booking page show no free times?',
            a: 'It offers times only on your [[branch.fields.openDays]], and once staff have shifts, only during their shifts. Check both in Branch Settings and the staff roster. [[more.rows.hours]] and breaks stop bookings too.',
          },
          {
            q: "Why won't my new link save?",
            a: 'A link can have only letters, numbers and dashes (3 to 40), and no other salon can have it already. Try another.',
          },
        ],
        searchWords: [
          'online booking',
          'booking link',
          'book online',
          'appointment page',
          'share link',
          'website booking',
          'customers book themselves',
        ],
      },
    },
  },
  {
    id: 'booking-link-google',
    group: 'bookings',
    roles: ['owner'],
    route: '/settings/branch',
    related: ['booking-page', 'google-review', 'online-booking-alerts'],
    text: {
      en: {
        title: 'Put your booking link on Google',
        short:
          "Copy your booking page link from Saloqo and paste it into your salon's Google Business Profile as its booking or website link. It is free. Saloqo is not connected to Google's own booking (Reserve with Google), so customers tap your link and book on your Saloqo page.",
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.branch]].',
          'Under [[booking.owner.title]], make sure [[booking.owner.switch]] is on.',
          'Tap [[booking.owner.copy]].',
          "Open your Google Business Profile (search for your salon's name on Google while signed in, or use the Google Business Profile app).",
          'Tap to edit the profile and find the booking (appointment) link or the website link.',
          'Paste your Saloqo link there and save it on Google.',
          'Search for your salon on Google and tap the link to check that it opens your booking page.',
        ],
        problems: [
          {
            q: "Why don't my free times show inside Google?",
            a: 'Saloqo has no Reserve with Google. Google shows your link; the customer taps it and picks a time on your Saloqo booking page.',
          },
          {
            q: "Why doesn't the link show on Google yet?",
            a: 'Google may take some time to check and show a change to your profile.',
          },
        ],
        searchWords: [
          'Google Maps',
          'Google Business',
          'book button',
          'Reserve with Google',
          'Google booking',
          'appointment link',
        ],
      },
    },
  },
  {
    id: 'new-booking',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/queue',
    screens: ['/appointment/new'],
    related: ['walk-in', 'queue', 'booking-notes', 'add-customer'],
    text: {
      en: {
        title: 'Make a booking',
        short:
          'Bookings are made in Queue: tap New, choose Appointment, then pick the customer, services, staff member, day and time, and tap Book.',
        steps: [
          'Open [[tabs.queue]] and tap [[queue.new]].',
          'Tap [[queue.appointment]] at the top.',
          'Under [[sale.customer]], find the customer or add a new one.',
          'Under [[queue.services]], tap one or more services.',
          'Tap the staff member, or leave it on Any.',
          'Choose the [[queue.date]] and a free [[queue.time]].',
          'If the customer paid a deposit, type it under [[queue.deposit]] and choose how it was paid.',
          'Tap [[queue.book]]. You can then send the customer the time on WhatsApp.',
        ],
        problems: [
          {
            q: "Why can't I tap Book?",
            a: 'A booking needs at least one service and a free time. If the staff member is on leave, pick someone else.',
          },
          {
            q: 'Why are there no free times?',
            a: 'There are no free times that day for those services and that person. Try another day or another staff member.',
          },
          {
            q: "Why can't a staff member make bookings?",
            a: 'Staff members book only for themselves, and only when the owner allows it in More → [[more.rows.controls]].',
          },
        ],
        searchWords: [
          'appointment',
          'book a client',
          'reservation',
          'schedule',
          'add booking',
          'book for later',
        ],
      },
    },
  },
  {
    id: 'walk-in',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/queue',
    screens: ['/appointment/new'],
    related: ['queue', 'new-booking', 'quick-sale'],
    text: {
      en: {
        title: 'Add a walk-in to the queue',
        short:
          'When a customer comes in without a booking, add them as a walk-in: Queue → New → Add To Queue. They wait in the queue until a staff member starts.',
        steps: [
          'Open [[tabs.queue]] and tap [[queue.new]].',
          'Keep [[queue.walkIn]] chosen at the top.',
          'Under [[sale.customer]], find the customer, or type a guest name.',
          'Tap the services they want (you can also add them later at checkout).',
          'Tap the staff member they want, or leave it on Any.',
          'Tap [[queue.addToQueue]].',
        ],
        problems: [
          {
            q: 'How do I see how long people are waiting?',
            a: 'The top of [[tabs.queue]] shows how many are waiting and the longest wait. Each row shows its own waiting time.',
          },
          {
            q: "Why can't I add someone with a staff member?",
            a: 'That person is on leave now. Pick someone else.',
          },
        ],
        searchWords: [
          'walk in',
          'no appointment',
          'waiting list',
          'queue a customer',
          'add to queue',
          'drop in',
        ],
      },
    },
  },
  {
    id: 'queue',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/queue',
    related: ['walk-in', 'new-booking', 'quick-sale', 'online-booking-alerts'],
    text: {
      en: {
        title: 'Use the queue: start, finish, no-show',
        short:
          'Each visit moves along the queue: Check In when the customer arrives, Start when the service begins, Complete to take payment. A customer who does not come is marked as a no-show.',
        steps: [
          'Open [[tabs.queue]]. Use [[queue.days.today]], [[queue.days.tomorrow]] or [[queue.days.week]] to choose the day.',
          'When a booked customer arrives, tap [[queue.actions.checkIn]] on their row.',
          'When the service begins, tap [[queue.actions.start]].',
          'When it is done, tap [[queue.actions.complete]]. Checkout opens with the services and the customer filled in, at the prices the booking showed.',
          'If a booked customer does not come, tap the … button on their row, then [[queue.actions.noShow]].',
          'To cancel a booking, tap the … button, then [[queue.actions.cancel]], write a reason and tap [[queue.confirmCancel]].',
        ],
        problems: [
          {
            q: 'I marked a no-show by mistake. How do I undo it?',
            a: 'On the same day, tap the … button on the row and tap [[queue.actions.undoNoShow]]. After that day it stays.',
          },
          {
            q: "Why can't I mark a no-show or cancel?",
            a: 'Only the owner, managers and the front desk can mark a no-show or cancel a booking.',
          },
          {
            q: 'Why is a price at checkout different from my price list?',
            a: 'A booked service keeps the price it had when it was booked, even if the price changed since. Services added at checkout cost today’s price.',
          },
          {
            q: "Why don't I see Complete?",
            a: 'Complete opens checkout, so it shows only to people who can take payment. Staff members take payment only when the owner allows it in More → [[more.rows.controls]].',
          },
        ],
        searchWords: [
          'check in',
          'start service',
          'finish',
          'complete visit',
          'no show',
          'did not come',
          'cancel booking',
        ],
      },
    },
  },
  {
    id: 'online-booking-alerts',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/notification-settings',
    related: ['booking-page', 'queue', 'notifications', 'roles'],
    text: {
      en: {
        title: 'Who gets online-booking alerts',
        short:
          "When a customer books, moves or cancels on your booking page, the branch's managers and front desk get an alert, and so does the staff member who is booked. The owner gets it only when the branch has no manager and no front desk login. Each person gets one alert.",
        steps: [
          'Make sure everyone who should get alerts has their own login at that branch.',
          'To get the alerts on this device too, tap [[webPush.card.turnOn]] on the [[webPush.card.title]] card on [[tabs.home]].',
          'Or open [[tabs.more]], tap [[webPush.title]] and turn alerts on.',
          'Tap the bell on [[tabs.home]] to see the alerts you already have.',
        ],
        problems: [
          {
            q: "Why don't I, the owner, get online-booking alerts?",
            a: 'When the branch has a manager or a front desk login, they get the alerts instead of the owner. The new bookings still show in [[tabs.queue]], marked [[queue.badges.online]].',
          },
          {
            q: "Why didn't my phone show the alert?",
            a: 'Turn on alerts on that device in More → [[webPush.title]]. On iPhone, alerts work once Saloqo is on your Home Screen.',
          },
          {
            q: 'Who hears about bookings made in the app?',
            a: 'A booking made in the app tells the staff member who is booked. The online-booking alerts above are only for bookings customers make themselves.',
          },
        ],
        searchWords: [
          'notification',
          'alert',
          'new booking alert',
          'who is told',
          'push',
          'online booking message',
          'bell',
        ],
      },
    },
  },
  {
    id: 'booking-notes',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/queue',
    screens: ['/appointment/new'],
    related: ['new-booking', 'booking-page', 'queue'],
    text: {
      en: {
        title: 'Booking notes',
        short:
          'A booking can carry a short note: you type it when you make the booking, and customers can leave one on your booking page. The owner can also add a reminder note to the end of every booking message.',
        steps: [
          'When you make a booking or add a walk-in, type the note in [[queue.notes]] before you tap [[queue.book]].',
          'Customers who book online can write a [[booking.fields.notes]] (up to 300 letters).',
          'To read a note on a tablet or computer, open [[tabs.queue]] and tap the visit: the note shows under [[queue.notes]].',
          'For a note at the end of every booking message (for example where to park), the owner opens [[tabs.more]] → [[more.rows.branch]] and types it in [[branch.fields.reminderNote]], then taps [[common.save]].',
        ],
        problems: [
          {
            q: "Where is the customer's note?",
            a: 'It is kept with the booking. Open [[tabs.queue]] on a tablet or computer and tap the visit to read it.',
          },
          {
            q: "Why can't I change the reminder note?",
            a: 'Only the owner changes Branch Settings.',
          },
        ],
        searchWords: [
          'note',
          'comment',
          'special request',
          'message from customer',
          'reminder note',
          'parking note',
        ],
      },
    },
  },
];
