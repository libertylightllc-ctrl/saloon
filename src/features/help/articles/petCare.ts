/** Help articles: a pet's bather and groomer, report card, Pets Due, the grooming van and the Pet Report (Release 6B). */
import type { HelpArticle } from '../model';

export const PET_CARE_ARTICLES: HelpArticle[] = [
  {
    id: 'bather-groomer',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/queue',
    related: ['pet-booking', 'pet-visit', 'tips', 'commission'],
    text: {
      en: {
        title: 'Bather And Groomer: two people for one pet',
        short:
          'One person can bath a pet and another can groom it. Each gets their part of the time in the calendar and their part of the commission. The customer still sees one time and one price.',
        steps: [
          'The owner opens [[tabs.more]] → [[more.rows.services]], taps the service, turns on [[pets.pair.title]] and types the bath’s part of the time and of the price. An example shows who gets what.',
          'In a new booking, choose who does each part, or tap [[pets.pair.one]]. If you choose nobody, Saloqo picks two free people and shows their names with the time.',
          'On the day, the bather taps [[pets.steps.startBath]] and then [[pets.steps.bathFinished]], and the groomer taps [[pets.steps.startGroom]]. Each tap saves who and when.',
          'At checkout, check the two names. If nobody was chosen for the groom, pick the person under [[pets.sale.whoGroomed]]; the sale can’t be saved without it.',
          'If there is a tip, choose who it is for: the groomer, the bather, or [[pets.tip.split]].',
        ],
        problems: [
          {
            q: 'How is the commission shared?',
            a: 'By the bath’s part of the price. For a service of 200 with a bath’s part of 40%, the bather’s commission is worked out on 80 and the groomer’s on 120, each at their own percentage.',
          },
          {
            q: 'Can I change the share for one sale?',
            a: 'A manager or the owner can, at checkout. The service itself stays as it is.',
          },
          {
            q: 'Can the tip be changed after the sale?',
            a: 'Yes, by a manager or the owner: open the sale and tap [[pets.tip.change]]. Not once it was given back or paid out.',
          },
          {
            q: 'Can someone else do the groom after the bath has started?',
            a: 'Yes, until the groom starts. A manager or the owner taps the … button on the pet, then [[pets.pair.change]], and picks the person. The bath stays with whoever did it, and the change is in the history.',
          },
          {
            q: 'What if the bath runs late?',
            a: 'The queue and Home warn you when the groomer’s next booking will have to wait. Nothing is moved by itself.',
          },
          {
            q: 'Do two people go to a customer’s home?',
            a: 'No. At a home visit one person does it all.',
          },
        ],
        searchWords: [
          'bather',
          'who bathed',
          'two people one dog',
          'split commission',
          'bath and groom',
          'share between bather and groomer',
          'start bath',
          'bath finished',
        ],
      },
    },
  },
  {
    id: 'pet-report-card',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/queue',
    related: ['pet-visit', 'pets-due'],
    text: {
      en: {
        title: 'Write a report card for the Pet Parent',
        short:
          'When a pet is ready you can write a short note and suggest the next date. The Pet Parent gets a private link in the WhatsApp message. It is optional.',
        steps: [
          'Open [[tabs.queue]] and tap [[pets.steps.ready]] on the pet.',
          'Write the note under [[pets.card.note]]. Check the date under [[pets.card.next]], or take it away.',
          'Tap [[pets.card.save]]. With several pets of one family, each has its own card.',
          'Send the ready message on WhatsApp. The link is in it, and you send it yourself.',
          'To change it later, tap the … button on the pet and choose [[pets.card.button]].',
        ],
        problems: [
          {
            q: 'What does the Pet Parent see?',
            a: 'The pet’s name, your salon, the note, the next date and a button to book again. No phone number, price or surname, and never your team’s own notes or warnings.',
          },
          {
            q: 'How long does the link work?',
            a: '30 days. Saving the card again gives it 30 more days.',
          },
          {
            q: 'Does the next date make a booking?',
            a: 'No. It is only a suggestion. They book it on your booking page, or you do.',
          },
          { q: 'Can I add a photo?', a: 'Not yet. For now the card is a note and a date.' },
        ],
        searchWords: [
          'report card',
          'note for the owner of the dog',
          'grooming report',
          'next visit date',
          'report card link',
          'how was my dog',
        ],
      },
    },
  },
  {
    id: 'pets-due',
    group: 'customers',
    roles: ['owner', 'manager', 'cashier'],
    route: '/pets-due',
    related: ['pet-reminders', 'pet-report-card', 'pet-settings'],
    text: {
      en: {
        title: 'Pets Due: remind Pet Parents to come back',
        short:
          'Pets Due shows the pets whose usual time since the last visit has passed and that have no booking. You send each reminder from your own WhatsApp.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.petsDue]], or tap it on Home.',
          'Tap [[pets.due.send]]. WhatsApp opens with one message for all the pets of that person, in their language. You send it.',
          'They are marked as reminded, with your name and the day, and leave the list for two weeks. [[pets.rebook.undo]] takes it back. If you called instead, tap [[pets.rebook.mark]].',
          'If someone does not want reminders, open their page and turn on [[pets.rebook.no]].',
          'The owner sets the usual time in [[more.rows.petSettings]], under [[pets.rebook.usual]]. One pet can have its own time in its details.',
        ],
        problems: [
          {
            q: 'Does Saloqo send anything by itself?',
            a: 'No. Every Monday morning managers get a note in the app with how many pets are due. You send each message yourself.',
          },
          {
            q: 'Why is a pet not on the list?',
            a: 'It has a booking, it was reminded in the last two weeks, its own time is 0, it is marked [[pets.gone.button]], or its Pet Parent has [[pets.rebook.no]] turned on.',
          },
          {
            q: 'Which branches do I see?',
            a: 'A manager and the front desk see their own branch. The owner sees all of them, and can choose one.',
          },
          {
            q: 'Do messages about a booking still work with [[pets.rebook.no]]?',
            a: 'Yes. Only these reminders stop.',
          },
        ],
        searchWords: [
          'pets due',
          'rebook',
          'rebooking reminder',
          'time for the next groom',
          'ask them to come back',
          'no reminders',
          'opt out',
          'remind to book again',
        ],
      },
    },
  },
  {
    id: 'grooming-van',
    feature: 'home_service',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/home-visits',
    related: ['home-service-setup', 'home-booking', 'home-visits'],
    text: {
      en: {
        title: 'A grooming van: visit pets at home',
        short:
          'A pet salon can use Home Service too. One visit can be for several pets of a family: one person does them one after the other, and the travel fee is charged once.',
        steps: [
          'The owner turns it on in [[tabs.more]] → [[more.rows.settings]] → [[more.rows.homeService]] and adds the areas you go to.',
          'In each pet service, choose where it is done. Each size can have its own [[pets.prices.homePrice]] and [[pets.prices.homeMinutes]].',
          'In a new booking choose [[homeVisits.places.home]], then the pets, the address, the day and a free time. Customers can do the same on your booking page.',
          'The person who drives opens [[more.rows.homeVisits]]. [[homeVisits.steps.on_my_way]], [[homeVisits.steps.arrived]] and [[homeVisits.steps.done]] count for all the pets of the visit.',
          'To send someone else, tap [[pets.van.change]] before the visit starts.',
        ],
        problems: [
          {
            q: 'Can two people go in the van?',
            a: 'A visit is planned for one person. [[pets.pair.title]] works in the salon only.',
          },
          {
            q: 'A size has no price at home. What is charged?',
            a: 'The size’s price at the salon. If the size has no price at all, the service’s price at home.',
          },
          {
            q: 'Can I move one pet of the visit?',
            a: 'No, the pets of one visit move together, with one trip and one travel fee.',
          },
          { q: 'Is it in every plan?', a: 'Home Service is part of Advanced and Team.' },
        ],
        searchWords: [
          'grooming van',
          'mobile grooming',
          'mobile groomer',
          'groom at home',
          'dog grooming at home',
          'change driver',
          'van visit',
          'several pets at home',
        ],
      },
    },
  },
  {
    id: 'pet-report',
    feature: 'pet_report',
    group: 'reports',
    roles: ['owner', 'manager', 'accountant'],
    route: '/reports',
    related: ['reports', 'pets-due', 'pet-reminders'],
    text: {
      en: {
        title: 'The Pet Report: visits, sizes and pets that came back',
        short:
          'One month of your pet salon: visits by kind and size, how many pets came back, how many came after a reminder, and how many vaccinations end.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.reports]] and tap [[reports.types.pets]] at the top.',
          'Pick the month. One visit is one pet on one day, booked or sold at the counter.',
          '[[reports.pets.cameBack]] counts pets that had been here before. [[reports.pets.afterReminder]] counts pets that came within 30 days after a reminder.',
          'Print it, share a PDF, or tap [[reports.csv]] for a spreadsheet.',
        ],
        problems: [
          { q: 'Why do I see a lock?', a: 'The Pet Report is part of Advanced and Team.' },
          {
            q: 'What does [[reports.pets.noSize]] mean?',
            a: 'No size was saved for those pets, so their visits are counted there.',
          },
          {
            q: 'Is [[reports.pets.due]] for the month I picked?',
            a: 'No. It is the list as it is today.',
          },
        ],
        searchWords: [
          'pet report',
          'how many dogs',
          'visits by size',
          'pets came back',
          'returning pets',
          'pet statistics',
        ],
      },
    },
  },
];
