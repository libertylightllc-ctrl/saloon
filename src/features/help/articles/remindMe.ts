/** Help articles: Send Booking Link and Remind Me (Release 7 B-1). */
import type { HelpArticle } from '../model';

export const REMIND_ARTICLES: HelpArticle[] = [
  {
    id: 'send-booking-link',
    group: 'customers',
    roles: ['owner', 'manager', 'cashier'],
    route: '/customers',
    screens: ['/customers/[id]'],
    related: ['booking-page', 'customer-reminders', 'customer-flags'],
    text: {
      en: {
        title: 'Send a booking link to a customer on WhatsApp',
        short: 'Choose the services and the person, and WhatsApp opens with a ready message in the customer\'s language. The customer opens your booking page with your choice filled in and picks the time.',
        steps: [
          'Open [[tabs.customers]] and tap the customer.',
          'Tap [[customers.selling]] → [[bookLink.title]].',
          'Choose services, and a person if you like. You can also leave both open.',
          'Tap [[sale.sendWhatsApp]] and send the message in WhatsApp. Or tap [[bookingMessage.copy]].',
        ],
        problems: [
          {
            q: 'Why is there no [[bookLink.title]] button?',
            a: 'Online booking is off for this branch. The owner turns it on in [[more.rows.branch]], under [[booking.owner.title]].',
          },
          {
            q: 'Does the link show the customer\'s name or number?',
            a: 'No. It holds only your booking page, the services and the person.',
          },
          {
            q: 'Can the customer change the services?',
            a: 'Yes. Your choice is only a start.',
          },
          {
            q: 'What if a service is no longer on the booking page?',
            a: 'The page opens without it, and the customer chooses again.',
          },
          {
            q: 'Can I send it to a blocked customer?',
            a: 'You can, but the page will ask them to call you.',
          },
          {
            q: 'Is it in every plan?',
            a: 'Yes.',
          },
        ],
        searchWords: [
          'send booking link',
          'invite customer to book',
          'whatsapp booking link',
          'rebook a customer',
          'ask customer to book online',
        ],
      },
    },
  },
  {
    id: 'customer-reminders',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier'],
    related: ['booking-page', 'send-booking-link', 'online-booking-alerts'],
    text: {
      en: {
        title: 'Remind Me: your customers get a reminder on their phone',
        short: 'Customers can tap [[remind.title]] on the page of their own booking. Their phone or computer then shows a notification one day and 2 hours before the visit. It is free and needs no app or account.',
        steps: [
          'The customer books online, or opens the booking link you sent.',
          'On the page of their booking they tap [[remind.title]] and allow notifications.',
          'On an iPhone they first add the page to the Home Screen, open it from there and then tap [[remind.title]]. The page shows the steps.',
          'To stop, they tap [[remind.off]] on the same page.',
        ],
        problems: [
          {
            q: 'When does it ring?',
            a: 'One day before and 2 hours before. Between 21:00 and 8:00 it stays quiet: that reminder comes at 21:00 the evening before.',
          },
          {
            q: 'What if the visit is moved or cancelled?',
            a: 'A moved visit is reminded of at its new time. A cancelled visit gets no reminder.',
          },
          {
            q: 'What does the notification say?',
            a: 'Your salon’s name, the day and the time. It has no customer’s name and no service, because others may see the screen.',
          },
          {
            q: 'Can I see who turned it on?',
            a: 'No. Saloqo keeps the device\'s address only for that booking and deletes it one day after the visit.',
          },
          {
            q: 'Should I still send my own reminder?',
            a: 'Yes, if the visit matters. A phone that is off or blocks notifications may not show it.',
          },
          {
            q: 'Is it in every plan?',
            a: 'Yes.',
          },
        ],
        searchWords: [
          'remind me',
          'customer reminder',
          'reminder before appointment',
          'notification for customers',
          'customers forget their booking',
          'automatic reminder',
        ],
      },
    },
  },
];
