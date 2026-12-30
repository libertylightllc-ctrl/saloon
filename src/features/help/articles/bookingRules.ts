/** Help articles: Booking Rules, Approve First, add-ons, a price by person and the waitlist (Release 7 A-1). */
import type { HelpArticle } from '../model';

export const RULES_ARTICLES: HelpArticle[] = [
  {
    id: 'booking-rules',
    group: 'bookings',
    roles: ['owner'],
    route: '/settings/booking-rules',
    related: ['booking-page', 'approve-bookings', 'waitlist', 'opening-hours'],
    text: {
      en: {
        title: 'Booking Rules: how late and how far ahead people can book online',
        short:
          'The owner sets how long before a visit customers can still book online, and how many days ahead. The rules are for your booking page only: your team can always book any time.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branch]].',
          'Under [[booking.owner.title]], tap [[bookingRules.title]].',
          'Choose [[bookingRules.notice]]. With 2 hours, a customer at 10:00 sees times from 12:00.',
          'Choose [[bookingRules.ahead]], up to 180 days.',
          'If you like, turn on [[bookingRules.approve]] or [[bookingRules.waitlist]].',
          'Tap [[common.save]].',
        ],
        problems: [
          {
            q: 'How do I stop bookings less than 2 hours before?',
            a: 'Set [[bookingRules.notice]] to 2 hours. Your page then hides every time that is closer.',
          },
          {
            q: 'What happens if I change nothing?',
            a: 'Your page stays as it is: 30 minutes notice, and nobody has to wait for an answer.',
          },
          {
            q: 'Do the rules stop my own team?',
            a: 'No. The front desk, managers and staff can book any free time.',
          },
          {
            q: 'Do bookings I already have change?',
            a: 'No. The rules are only for new online bookings.',
          },
          {
            q: 'Does every branch have its own rules?',
            a: 'Yes. Switch to the other branch and set them there.',
          },
        ],
        searchWords: [
          'minimum notice',
          'last minute bookings',
          'how far ahead',
          'advance booking',
          'less than 2 hours before',
          'book too late',
          'booking limit',
          'days ahead',
        ],
      },
    },
  },
  {
    id: 'approve-bookings',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier'],
    route: '/queue',
    screens: ['/settings/booking-rules'],
    related: ['booking-rules', 'online-booking-alerts', 'queue'],
    text: {
      en: {
        title: 'Check each online booking before it is confirmed',
        short:
          'With [[bookingRules.approve]] on, an online booking waits until your team confirms or declines it. The time is held meanwhile. It is off until the owner turns it on.',
        steps: [
          'The owner opens [[more.rows.branch]] → [[bookingRules.title]], turns on [[bookingRules.approve]] and chooses [[bookingRules.answer]].',
          'When a customer books, the front desk and managers get an alert. The customer sees “[[booking.approval.waiting]]”.',
          'Open [[tabs.queue]]. The waiting bookings are at the top, each with the time to answer by.',
          'Tap [[requests.confirm]] or [[requests.decline]]. When you decline you can write a reason that only your team sees.',
          'Send the ready WhatsApp message to the customer.',
        ],
        problems: [
          {
            q: 'What if nobody answers in time?',
            a: 'The time becomes free again, your team gets an alert, and the customer’s page asks them to call you.',
          },
          {
            q: 'How long is the time held?',
            a: '12 hours, or what you set from 1 to 48. Never later than one hour before the visit.',
          },
          {
            q: 'Who can answer?',
            a: 'The owner, managers and the front desk. A stylist sees the booking but cannot answer it.',
          },
          {
            q: 'Do bookings my team makes wait too?',
            a: 'No. Only bookings from your booking page.',
          },
          {
            q: 'Does Saloqo send the message by itself?',
            a: 'No. It opens WhatsApp with the text ready, and you send it.',
          },
        ],
        searchWords: [
          'approve bookings',
          'confirm booking',
          'accept or reject booking',
          'booking request',
          'check a booking before it is confirmed',
          'decline a booking',
          'pending booking',
          'manual confirmation',
        ],
      },
    },
  },
  {
    id: 'add-ons',
    group: 'services',
    roles: ['owner'],
    route: '/services',
    screens: ['/services/form'],
    related: ['add-service', 'price-by-person', 'quick-sale'],
    text: {
      en: {
        title: 'Add-ons: charge more for long hair, a wash or a treatment',
        short:
          'A service can have add-ons, each with its own price and minutes. Customers choose them on your booking page, and your team can add them at checkout.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.services]], then tap the service.',
          'Under [[addOns.title]], tap [[addOns.addGroup]] and give it a name, such as Hair Length.',
          'Choose [[addOns.pickOne]] or [[addOns.pickAny]]. Turn on [[addOns.required]] if customers have to choose.',
          'Type each add-on with its [[addOns.extraPrice]] and [[addOns.extraMinutes]]. Tap [[addOns.addItem]] for more.',
          'Tap [[common.save]]. Your booking page shows the new total and only the times that are long enough.',
          'At checkout, tap the add-ons under the service. Each is its own line on the receipt.',
        ],
        problems: [
          {
            q: 'How do I charge more for long hair?',
            a: 'Make a group called Hair Length with Short at 0 and Long at your extra price, and choose [[addOns.pickOne]].',
          },
          {
            q: 'Does a package or membership pay for add-ons?',
            a: 'No. The service is covered, and the add-on is paid as usual.',
          },
          {
            q: 'What if I change an add-on’s price later?',
            a: 'Bookings already made keep the price they were booked with. Old receipts never change.',
          },
          { q: 'Can I use add-ons for pets and home visits?', a: 'Yes, they work the same there.' },
          { q: 'Can I refund only the add-on?', a: 'Yes. Refund its amount on the sale.' },
        ],
        searchWords: [
          'add on',
          'extras',
          'long hair',
          'extra charge',
          'hair length',
          'upgrade',
          'extra service',
          'charge more for thick hair',
          'options for a service',
        ],
      },
    },
  },
  {
    id: 'price-by-person',
    feature: 'staff_prices',
    group: 'services',
    roles: ['owner'],
    route: '/services',
    screens: ['/services/form'],
    related: ['add-service', 'add-ons', 'change-price'],
    text: {
      en: {
        title: 'A different price or time for each stylist',
        short:
          'A senior can cost more or take longer than the others. The owner sets a price and minutes for a person inside the service. Empty means the usual price.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.services]], then tap the service.',
          'Scroll to [[staffPrices.title]].',
          'Next to the person, type their price, their minutes, or both. Leave the others empty.',
          'Tap [[common.save]].',
        ],
        problems: [
          {
            q: 'What do customers see on my booking page?',
            a: '“From” and the lowest price until they choose a person, then that person’s exact price and time.',
          },
          {
            q: 'What if they choose anyone?',
            a: 'They get the usual price and time. The price stays, whoever does the work.',
          },
          {
            q: 'Which price does checkout use?',
            a: 'The price of the person you choose for that service. A booked price stays as booked.',
          },
          {
            q: 'Can pet services have it?',
            a: 'No. Pet services use a price for each size and coat.',
          },
          {
            q: 'Is it in every plan?',
            a: 'It is part of Advanced and Team. If you move to Starter the prices you saved stay, but you can’t add new ones.',
          },
        ],
        searchWords: [
          'senior stylist price',
          'different price per stylist',
          'stylist costs more',
          'barber price',
          'price per staff',
          'senior barber',
          'master stylist',
          'longer time for a junior',
        ],
      },
    },
  },
  {
    id: 'waitlist',
    feature: 'waitlist',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier'],
    route: '/waitlist',
    screens: ['/waitlist/add'],
    related: ['booking-rules', 'new-booking', 'queue'],
    text: {
      en: {
        title: 'The waitlist: fill a cancelled booking',
        short:
          'When a day is full, customers can join the waitlist. When a booking is cancelled or moved, your team gets an alert if someone on the list fits, and offers the time on WhatsApp.',
        steps: [
          'The owner opens [[more.rows.branch]] → [[bookingRules.title]] and turns on [[bookingRules.waitlist]].',
          'On a full day your booking page shows [[booking.waitlist.join]]. The customer picks a part of the day.',
          'To add someone yourself, open [[tabs.more]] → [[more.rows.waitlist]] and tap [[waitlist.add]].',
          'When a time becomes free you get an alert. Tap it to open the list.',
          'Tap [[waitlist.offer]], choose the time and send the message.',
          'When they say yes, make the booking as usual, or they book it on your page.',
        ],
        problems: [
          {
            q: 'Is the offered time held?',
            a: 'No. Whoever books first gets it, and the message says so.',
          },
          {
            q: 'A client wants Friday but it is full. What can I do?',
            a: 'Add them to the waitlist for Friday. You get an alert when a time that fits becomes free.',
          },
          {
            q: 'How long does someone stay on the list?',
            a: 'Until they book that day, you take them off, they leave, or the day is over.',
          },
          {
            q: 'Who gets the alert?',
            a: 'The front desk and managers. The owner gets it when there is nobody else.',
          },
          {
            q: 'Is it in every plan?',
            a: 'It is part of Advanced and Team. It works for pets, but not for home visits.',
          },
        ],
        searchWords: [
          'waitlist',
          'wait list',
          'fully booked',
          'no times left',
          'day is full',
          'friday is full',
          'cancelled booking free time',
          'fill a gap',
        ],
      },
    },
  },
];
