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
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branch]].',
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
          {
            q: 'Can customers book a visit at their home?',
            a: 'Yes, with [[more.rows.homeService]] set up. The page then asks salon or home, takes the address and pin, and shows the travel fee before the times.',
          },
          {
            q: 'How does a customer book for pets?',
            a: 'At a pet salon the page asks for each pet: its name, kind, size and services, up to 6 pets. Prices follow the size. Pets you already know show only through the customer’s own booking link.',
          },
          {
            q: 'Why does my page show no opening days?',
            a: 'The usual hours are not set yet. Open [[more.rows.branch]] → [[hours.usual.title]]. Until then people can book from 09:00 to 23:30.',
          },
          {
            q: 'Can I choose how late people book, or check each booking first?',
            a: 'Yes. Tap [[bookingRules.title]] on the same card.',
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
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branch]].',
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
          'Under [[queue.services]], tap one or more services. They are in groups, and a long list has a search box.',
          'Tap the staff member, or leave it on Any.',
          'Choose the [[queue.date]] and a free [[queue.time]].',
          'If the customer paid in advance, type it under [[queue.deposit]] and choose how it was paid.',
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
            a: 'Staff members book only for themselves, and only when the owner allows it in More → [[more.rows.settings]] → [[more.rows.controls]].',
          },
          {
            q: 'How do I book at a pet salon?',
            a: 'You choose the [[pets.parent]] and then the pets that are coming, each with its own services. Several pets go in one booking.',
          },
          {
            q: 'Can I book for a group, or the same visit every few weeks?',
            a: 'Yes. Tap [[groups.title]] for several guests. Turn on [[repeat.title]] for the same visit again.',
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
          'Tap the services they want (you can also add them later at checkout). They are in groups, and a long list has a search box.',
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
            a: 'On the same day, tap the … button on the row and tap [[queue.actions.undoNoShow]]. Later, only the owner and managers can do it, on the customer’s page or in the calendar, with a reason. The visit is then under [[notClosed.heading]].',
          },
          {
            q: 'I tapped [[queue.actions.start]] by mistake. What now?',
            a: 'The owner or a manager taps the … button on that visit. [[queue.actions.putBack]] makes it as it was before Start. [[queue.actions.cancelVisit]] takes it off with a reason, and that can’t be undone. A visit with an advance payment is put back first and then cancelled. Once a bill is made, only a refund is possible.',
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
            a: 'Complete opens checkout, so it shows only to people who can take payment. Staff members take payment only when the owner allows it in More → [[more.rows.settings]] → [[more.rows.controls]].',
          },
          {
            q: 'What are [[pets.steps.ready]] and [[pets.steps.pickedUp]]?',
            a: 'At a pet salon they come after Start: first the pet is ready and you can message the Pet Parent, then it goes home.',
          },
          {
            q: 'A visit went back by itself after I tapped [[queue.actions.start]]. Why?',
            a: 'The change shows at once, but it could not be saved, for example without internet. The message says why. Tap the button again.',
          },
          {
            q: 'Why do some bookings say [[requests.badge]]?',
            a: 'The owner turned on [[bookingRules.approve]]. Tap [[requests.confirm]] or [[requests.decline]] before the time shown.',
          },
          {
            q: 'How do I see everyone in the calendar?',
            a: 'In the queue, tap [[queue.view.calendar]]. On a phone one person shows at a time: tap a name, or swipe. The number beside a name is their bookings that day, and people with bookings come first. A round arrow at the edge means there are more names. The arrows beside the date change the day and keep the person.',
          },
          {
            q: 'What is [[notClosed.heading]]?',
            a: 'Visits from earlier days that nobody finished. For a booking tap [[notClosed.bill]], [[queue.actions.noShow]] or [[queue.actions.cancel]]. For a walk-in tap [[notClosed.bill]] or [[notClosed.left]]. The bill is dated today and also shows the day of the visit. The owner and managers can also tap [[notClosed.noBill]] and write a reason, unless the visit has an advance payment. It counts on the day of the visit, and it is not a sale. Did the customer pay? Then always make the bill, or the money is missing from your sales and cash. The monthly report shows the owner how many visits were completed without a bill, and the history shows each reason. Saloqo never closes a visit or counts a no-show by itself.',
          },
          {
            q: 'My salon has to cancel. Does the customer get the advance payment back?',
            a: 'Yes, always in full. Tap the … button on the visit, tap [[queue.actions.cancel]] and choose [[queue.whoCancels.salon]]. Then give the money back the way it was paid. If it was too late for a free cancellation, the owner gets an alert. If the customer cancels, your own free cancel hours in Branch Settings decide. We suggest 24 hours.',
          },
        ],
        searchWords: [
          'calendar',
          'another stylist in the calendar',
          'not closed',
          'old booking still open',
          'started by mistake',
          'check in',
          'start service',
          'finish',
          'complete visit',
          'no show',
          'did not come',
          'cancel booking',
          'salon cancels',
          'deposit back when the salon cancels',
          'who cancels',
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
          "When a customer books, moves or cancels on your booking page, the branch's managers and front desk get an alert, and so does the staff member who is booked. The owner gets every booking alert, also for bookings made in the app. Each person gets one alert, and none for what they did themselves.",
        steps: [
          'Make sure everyone who should get alerts has their own login at that branch.',
          'To get the alerts on this device too, tap [[webPush.card.turnOn]] on the [[webPush.card.title]] card on [[tabs.home]].',
          'Or open [[tabs.more]] → [[more.yourAccount]], tap [[webPush.title]] and turn alerts on.',
          'Tap the bell on [[tabs.home]] to see the alerts you already have.',
        ],
        problems: [
          {
            q: 'How do I turn off only the sound?',
            a: 'On iPhone: Settings → Notifications → Saloqo, then turn off Sounds. On Android: hold your finger on a Saloqo alert and choose Silent, or open Chrome → Settings → Notifications → saloqo.com. The bell still shows every alert.',
          },
          {
            q: 'How long does an alert stay, and why did I get two?',
            a: 'A booking alert stays under the bell for 30 days, also after the visit. “[[notifications.moved]]” or “[[status.cancelled]]” shows what became of the booking. If one phone shows each alert twice, Saloqo is on in two browsers there: turn alerts off in one of them.',
          },
          {
            q: "Why didn't my phone show the alert?",
            a: 'Turn on alerts on that device in More → [[more.yourAccount]] → [[webPush.title]]. On iPhone, alerts work once Saloqo is on your Home Screen.',
          },
          {
            q: 'Who hears about bookings made in the app?',
            a: 'The staff member who is booked, and the owner. A customer who walks in without a booking gives the owner no alert.',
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
          'For a note at the end of every booking message (for example where to park), the owner opens [[tabs.more]] → [[more.rows.settings]] → [[more.rows.branch]] and types it in [[branch.fields.reminderNote]], then taps [[common.save]].',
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
  {
    id: 'home-service-setup',
    feature: 'home_service',
    group: 'bookings',
    roles: ['owner'],
    route: '/settings/home-service',
    related: ['home-booking', 'home-visits', 'home-cash', 'booking-page'],
    text: {
      en: {
        title: 'Set up Home Service: areas and travel fee',
        short:
          'Turn on Home Service, drop the salon’s pin on the map, add the areas you go to with their travel fee, and choose which services you do at home. Customers can then book a visit at their home.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.homeService]].',
          'Turn on [[homeVisits.setup.on]].',
          'Under [[homeVisits.setup.place]], tap the map where the salon is, then tap [[common.save]].',
          'Tap [[homeVisits.areas.add]]. Give it a name, choose [[homeVisits.areas.radius]] or [[homeVisits.areas.drawn]], and type the travel fee: fixed, or by distance.',
          'If you want one, type the [[homeVisits.areas.minOrder]] for that area.',
          'Tap [[homeVisits.setup.servicesRow]] and set each service you do at home to [[homeVisits.places.home]] or [[homeVisits.places.both]]. It can have its own price at home.',
          'Set the usual travel minutes, the tax on the travel fee, and whether stylists can take payment, then tap [[common.save]].',
        ],
        problems: [
          {
            q: 'How is the distance measured?',
            a: 'In a straight line from the salon’s pin to the customer’s pin, not by road.',
          },
          {
            q: 'Two areas overlap. Which fee is used?',
            a: 'The lower one.',
          },
          {
            q: 'Why can’t customers book a home visit online?',
            a: 'The page needs four things: Home Service on, the salon’s pin, at least one area, and at least one service done at home. The screen shows what is still missing.',
          },
          {
            q: 'Can a pet salon use Home Service?',
            a: 'Yes, with a grooming van or by car. One visit can be for several pets of a family, and one person does them all.',
          },
        ],
        searchWords: [
          'home service',
          'mobile salon',
          'travel fee',
          'service area',
          'home visit setup',
          'charge per km',
          'go to customer house',
          'delivery area',
        ],
      },
    },
  },
  {
    id: 'home-booking',
    feature: 'home_service',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/queue',
    screens: ['/appointment/new'],
    related: ['new-booking', 'home-visits', 'home-service-setup'],
    text: {
      en: {
        title: 'Book a visit at the customer’s home',
        short:
          'Make a booking as usual and choose At Home. The travel fee is worked out from the customer’s pin on the map, or you type it. It becomes its own line on the bill.',
        steps: [
          'Open [[tabs.queue]], tap [[queue.new]] and then [[queue.appointment]].',
          'Choose [[homeVisits.places.home]] at the top. Only services you do at home are listed, at their home price.',
          'Choose the customer. Tap a saved address, or fill in a new one and drop the pin on the map.',
          'Look at the travel fee. To use another amount, turn on [[homeVisits.quote.typeFee]].',
          'Check the travel minutes, then choose the services, the person, the day and a free time.',
          'Tap [[queue.book]].',
        ],
        problems: [
          {
            q: 'The address is outside our areas. Can I still book it?',
            a: 'Yes, the front desk can: type the travel fee. Stylists and customers who book online can’t.',
          },
          {
            q: 'Does the travel fee change later?',
            a: 'No. It stays as booked. It is worked out again only if the front desk changes the address, before the stylist arrives.',
          },
          {
            q: 'Can a customer book a home visit alone?',
            a: 'Yes, on your booking page, inside your service areas. It is confirmed straight away.',
          },
        ],
        searchWords: [
          'home visit booking',
          'book at home',
          'visit customer house',
          'customer address',
          'change address',
          'home appointment',
        ],
      },
    },
  },
  {
    id: 'home-visits',
    feature: 'home_service',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/home-visits',
    screens: ['/home-visits/pay'],
    related: ['home-booking', 'home-cash', 'queue'],
    text: {
      en: {
        title: 'Your home visits: directions, On My Way, payment',
        short:
          'Home Visits shows the day’s visits in order, with the address and the note. Open directions, tell the customer you are on the way, and mark Arrived and Done.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.homeVisits]].',
          'Read the address and the note. Tap [[homeVisits.directions.google]] or [[homeVisits.directions.apple]] for the way.',
          'When you leave, tap [[homeVisits.steps.on_my_way]]. You can then send the ready message on WhatsApp.',
          'At the door, tap [[homeVisits.steps.arrived]].',
          'If you may take payment, tap [[homeVisits.steps.pay]]. The travel fee is already on the bill.',
          'Otherwise tap [[homeVisits.steps.done]] when you finish, and the front desk records the payment.',
        ],
        problems: [
          {
            q: 'Why is there no message to send after On My Way?',
            a: 'The message needs the customer’s number. The owner lets stylists see it in [[tabs.more]] → [[more.rows.settings]] → [[more.rows.controls]].',
          },
          {
            q: 'Why can’t I see Take Payment?',
            a: 'The owner decides it in More → [[more.rows.settings]] → [[more.rows.homeService]]. It works only for your own visits.',
          },
          {
            q: 'Why is the address gone?',
            a: 'Stylists see addresses only of their own visits, for 30 days. A cancelled visit shows none.',
          },
          {
            q: 'Does Saloqo send the message for me?',
            a: 'No. It opens WhatsApp with the text ready, and you send it.',
          },
        ],
        searchWords: [
          'on my way',
          'directions to customer',
          'arrived',
          'home visits today',
          'take payment at home',
          'customer location',
          'google maps',
        ],
      },
    },
  },
];
