/** Help articles: Booking Flags and the cancellation policy (Release 7 C-1). */
import type { HelpArticle } from '../model';

export const FLAGS_ARTICLES: HelpArticle[] = [
  {
    id: 'customer-flags',
    group: 'customers',
    roles: ['owner', 'manager', 'cashier'],
    route: '/customers',
    screens: ['/customers/[id]'],
    related: ['cancellation-policy', 'queue', 'booking-page'],
    text: {
      en: {
        title: 'Booking Flags: ask a customer for an advance payment, or stop their online bookings',
        short: 'The owner or a manager can mark a customer who misses bookings. The front desk sees the flag, but not the reason. A flag stays until someone removes it.',
        steps: [
          'Open [[tabs.customers]] and tap the customer.',
          'Under [[customers.selling]] → [[flags.title]], tap [[flags.set.deposit]] or [[flags.set.blocked]].',
          'Choose a reason and save.',
          'To take it off, open the customer again and tap [[common.remove]].',
        ],
        problems: [
          {
            q: 'What does a blocked customer see?',
            a: 'The booking page says: “[[errors.please_call]]” It never says that they are blocked. Someone who already has too many bookings coming up sees the same words.',
          },
          {
            q: 'Can my team still book a blocked customer?',
            a: 'Yes. The flag is only for your booking page. Bookings already made stay too.',
          },
          {
            q: 'Who sees the reason?',
            a: 'Only the owner and managers. You choose it from a short list, so nobody writes anything unkind.',
          },
          {
            q: 'What does [[flags.deposit]] do?',
            a: 'Your team sees a note when they book this customer, so they take an advance payment first. Your booking page does not ask for an advance payment.',
          },
          {
            q: 'Why does a block not work?',
            a: 'The customer needs a valid phone number on their page. The booking page knows people only by the number they type, so another number is not blocked.',
          },
          {
            q: 'Does a flag end by itself?',
            a: "No. The customer's page shows since when it is there, so you can decide.",
          },
          {
            q: 'Is it in every plan?',
            a: 'Yes.',
          },
        ],
        searchWords: [
          'block a customer',
          'ban a customer',
          'blacklist',
          'customer keeps not coming',
          'no shows again and again',
          'stop someone booking online',
          'deposit required',
          'advance payment required',
          'unblock customer',
        ],
      },
    },
  },
  {
    id: 'cancellation-policy',
    group: 'bookings',
    roles: ['owner'],
    route: '/settings/booking-rules',
    related: ['booking-rules', 'customer-flags', 'booking-page'],
    text: {
      en: {
        title: 'Cancellation policy: customers agree to your words before they book online',
        short: 'Write your own cancellation policy. On your booking page the customer reads it and ticks a box before booking. The booking keeps the words of that day and the time of the tick.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branch]].',
          'Under [[booking.owner.title]], tap [[bookingRules.title]].',
          'Turn on [[policy.title]].',
          'Choose a language and write your words. Do the same for other languages if you like.',
          'Tap [[common.save]].',
        ],
        problems: [
          {
            q: 'Where do I see that a customer agreed?',
            a: 'Open the booking in the queue. Under [[policy.title]] you see when they ticked it, and the words.',
          },
          {
            q: 'What if I change the words later?',
            a: 'New bookings use the new words. Bookings already made keep the words they had.',
          },
          {
            q: 'What about bookings my team makes?',
            a: 'They keep the policy too, but without a tick, because the customer did not tick it.',
          },
          {
            q: 'What does a customer see in another language?',
            a: 'Your words in their language, if you wrote them. If not, English, or the first language you wrote.',
          },
          {
            q: 'Does Saloqo check my policy or take a fee from customers?',
            a: 'No. The words are yours, and Saloqo never charges your customers. Ask a local adviser if you are not sure what you may ask for.',
          },
          {
            q: 'Is it in every plan?',
            a: 'Yes. It is off until the owner turns it on.',
          },
        ],
        searchWords: [
          'terms and conditions',
          'late cancellation',
          'cancellation rules',
          'customer agrees',
          'tick box',
          'no refund rule',
          'policy on the booking page',
          'late cancel fee',
        ],
      },
    },
  },
];
