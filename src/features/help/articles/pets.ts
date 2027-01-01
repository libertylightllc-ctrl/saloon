/** Help articles: Pet Grooming (Release 6A). */
import type { HelpArticle } from '../model';

export const PETS_ARTICLES: HelpArticle[] = [
  {
    id: 'pet-records',
    group: 'customers',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/customers',
    screens: ['/customers/[id]'],
    related: ['pet-booking', 'pet-reminders', 'add-customer'],
    text: {
      en: {
        title: 'Add a pet and its vaccinations',
        short:
          'At a pet grooming salon, each Pet Parent’s page has a list of pets: name, breed, weight, size, coat, allergies, warnings and vaccinations.',
        steps: [
          'Open [[tabs.customers]] (it is called [[pets.parents]] at a pet salon) and tap the person.',
          'Under [[pets.title]], tap [[pets.add]].',
          'Type the name and the breed, and the weight if you know it. For a dog the size follows the weight; tap another size to change it.',
          'Add the coat, allergies, warnings and notes, then tap [[common.save]].',
          'On the pet’s card, tap [[pets.vaccines.title]], then [[pets.vaccines.add]]. Choose the vaccination and the date it is valid until.',
        ],
        problems: [
          {
            q: 'Where are a pet’s past visits?',
            a: 'On its card: the date of the last groom, and a button that opens every visit with the day, the services and who did them.',
          },
          {
            q: 'Who sees the warnings and notes?',
            a: 'Only your team. They are never on the booking page, in messages or on receipts.',
          },
          {
            q: 'A pet has died or moved away. What do I do?',
            a: 'Tap the pencil on the pet and then [[pets.gone.button]]. It leaves the lists and gets no reminders; its past visits stay. [[pets.gone.back]] undoes it.',
          },
          {
            q: 'Can I add a photo of the pet or its vaccination paper?',
            a: 'Not yet. For now you save the name of the vaccination and its dates.',
          },
        ],
        searchWords: [
          'add pet',
          'new dog',
          'cat',
          'pet profile',
          'vaccination card',
          'rabies',
          'breed',
          'weight',
          'pet allergy',
          'pet died',
        ],
      },
    },
  },
  {
    id: 'pet-prices',
    group: 'services',
    roles: ['owner'],
    route: '/services',
    screens: ['/services/form'],
    related: ['add-service', 'bather-groomer', 'grooming-van', 'make-package'],
    text: {
      en: {
        title: 'Set prices by size and coat',
        short:
          'A pet service can have its own price and minutes for each size, and an extra for a coat type. Bookings, the booking page and Sale then use the right price by themselves.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.services]] and tap the service.',
          'Make sure [[pets.prices.forPets]] is on.',
          'Under [[pets.prices.title]], type the price and the minutes for each size.',
          'If a coat takes more work, type the extra under [[pets.prices.coatTitle]].',
          'Tap [[common.save]].',
        ],
        problems: [
          {
            q: 'What if I leave a size empty?',
            a: 'That size costs the usual price and takes the usual minutes.',
          },
          {
            q: 'Do bookings already made change?',
            a: 'No. They keep the price they were booked at.',
          },
          {
            q: 'Can I sell something that is not for a pet?',
            a: 'Yes. Turn [[pets.prices.forPets]] off: the service then has one price and is sold without a pet.',
          },
        ],
        searchWords: [
          'price by size',
          'large dog price',
          'small dog',
          'coat extra',
          'double coat',
          'price list for dogs',
          'grooming price',
        ],
      },
    },
  },
  {
    id: 'pet-settings',
    group: 'services',
    roles: ['owner'],
    route: '/settings/pets',
    related: ['pet-prices', 'pet-visit', 'pets-due', 'pet-reminders'],
    text: {
      en: {
        title: 'Pet Settings: sizes and required vaccinations',
        short:
          'The owner sets the weight where each dog size ends, which vaccinations you ask for, and whether a pet without them can be checked in.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.petSettings]].',
          'Choose kilos or pounds, then type the heaviest weight for small, medium and large. [[pets.settings.giant]]',
          'Under [[pets.settings.requiredDog]] and [[pets.settings.requiredCat]], tap the vaccinations you ask for, or type another.',
          'If you want, turn on [[pets.settings.block]].',
          'Tap [[common.save]].',
        ],
        problems: [
          {
            q: 'Which vaccinations are required at the start?',
            a: 'The usual ones: Rabies, DHPP and Bordetella for dogs, Rabies and FVRCP for cats, until you save your own list. A pet without them shows [[pets.vaccines.missingShort]], even when nothing is stopped.',
          },
          {
            q: 'What does the switch stop?',
            a: 'Only Check In and Start, for a pet whose required vaccination is missing or expired. Booking and payment are never stopped.',
          },
          {
            q: 'Can a pet still be let in?',
            a: 'Yes. A manager or the owner writes a reason, and it is kept with the visit.',
          },
          {
            q: 'Do the sizes of saved pets change when I change the weights?',
            a: 'No. A saved pet keeps its size until someone changes its weight or size.',
          },
        ],
        searchWords: [
          'dog sizes',
          'weight limits',
          'required vaccination',
          'rabies required',
          'stop check in',
          'pounds',
          'kilos',
        ],
      },
    },
  },
  {
    id: 'pet-booking',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/queue',
    screens: ['/appointment/new'],
    related: ['pet-visit', 'bather-groomer', 'pet-records', 'booking-page'],
    text: {
      en: {
        title: 'Book one or more pets',
        short:
          'A booking at a pet salon is made for the pets, not only the person. Several pets of one family go in one booking, side by side or one after the other.',
        steps: [
          'Open [[tabs.queue]], tap [[queue.new]] and choose [[queue.appointment]].',
          'Choose the [[pets.parent]], then tap the pets that are coming.',
          'For each pet, check the size and choose its services. The price and the time follow the size and coat.',
          'With more than one pet, choose [[pets.visit.after]] or [[pets.visit.together]].',
          'Choose the day and a free time, add an advance payment if there was one, and tap [[queue.book]].',
        ],
        problems: [
          {
            q: 'How many advance payments does a family make?',
            a: 'One, for all the pets. It is used on the bill when they pay.',
          },
          {
            q: 'How do I move or cancel all pets at once?',
            a: 'Tap the … button on one of them and choose [[pets.group.move]] or [[pets.group.cancel]]. One pet can also be moved or cancelled alone.',
          },
          {
            q: 'Can customers book several pets online?',
            a: 'Yes, up to 6, on your booking page. Their private booking link shows every pet, and from it they can pick the same pets again.',
          },
        ],
        searchWords: [
          'book two dogs',
          'several pets',
          'family booking',
          'pets together',
          'book a dog',
          'groom appointment',
          'second pet',
        ],
      },
    },
  },
  {
    id: 'pet-visit',
    group: 'bookings',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/queue',
    screens: ['/sale'],
    related: ['pet-booking', 'bather-groomer', 'pet-report-card', 'pet-settings'],
    text: {
      en: {
        title: 'The pet’s visit: check in, ready, picked up, one bill',
        short:
          'When the pets arrive you confirm their size and see their vaccinations. When a pet is done, tell the Pet Parent it is ready, take one payment for all, and mark it picked up.',
        steps: [
          'Open [[tabs.queue]] and tap [[queue.actions.checkIn]] on a pet. All pets of the family show together.',
          'Confirm the size and coat. If the price changes you see the old and the new one, and can keep the old.',
          'When the work begins, tap [[queue.actions.start]].',
          'When a pet is done, tap [[pets.steps.ready]]. You can write a report card, then send the ready message on WhatsApp.',
          'Tap [[queue.actions.complete]] to take payment. All pets that have arrived are on one bill; turn off [[pets.sale.together]] to pay for one only.',
          'When the pet leaves, tap [[pets.steps.pickedUp]].',
        ],
        problems: [
          {
            q: 'Why does the app ask who grooms the pet?',
            a: 'Nobody was chosen for the visit. The person you choose gets the sale and its commission. At [[queue.actions.start]] you can still choose later; checkout needs a name.',
          },
          {
            q: 'Two pets of one family are ready. Do I tap twice?',
            a: 'No. One tap on [[pets.steps.ready]] or [[pets.steps.pickedUp]] counts for all pets of the booking that are at that point, with one message. For one pet only, tap the … button.',
          },
          {
            q: 'Why can’t I check in a pet?',
            a: 'A required vaccination is missing or expired, and the owner turned on [[pets.settings.block]]. A manager or the owner can let the pet in with a reason.',
          },
          {
            q: 'I tapped Ready by mistake.',
            a: 'Tap the … button on the pet and choose [[pets.steps.undo.ready]]. [[pets.steps.undo.pickedUp]] works the same way.',
          },
          {
            q: 'Do they have to pay before the pick-up?',
            a: 'No. Payment can come before or after, as you like.',
          },
          {
            q: 'Whose name is on the receipt?',
            a: 'The Pet Parent’s, and each service shows the pet’s name.',
          },
        ],
        searchWords: [
          'pet ready',
          'dog is ready',
          'picked up',
          'pet arrived',
          'size changed',
          'pay for two dogs',
          'one bill',
          'vaccination missing check in',
        ],
      },
    },
  },
  {
    id: 'pet-reminders',
    group: 'customers',
    roles: ['owner', 'manager', 'cashier'],
    route: '/vaccinations',
    related: ['pets-due', 'pet-records', 'pet-settings'],
    text: {
      en: {
        title: 'Remind Pet Parents about vaccinations',
        short:
          'The Vaccinations Ending list shows whose vaccinations end this month or next. Send each Pet Parent a ready message from your own WhatsApp.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.vaccinations]].',
          'Choose [[pets.due.thisMonth]] or [[pets.due.nextMonth]].',
          'Tap [[pets.due.send]] next to a pet. WhatsApp opens with the message ready; you send it.',
          'When the new record comes, open the pet and add the new date under [[pets.vaccines.title]]. It then leaves the list.',
        ],
        problems: [
          {
            q: 'Does Saloqo send the reminders by itself?',
            a: 'No. Once a month the owner and managers get a note in the app that vaccinations are ending. You send each message yourself.',
          },
          {
            q: 'Why is a pet not on the list?',
            a: 'It has no end date saved, or it is marked [[pets.gone.button]].',
          },
          {
            q: 'How do I know someone was already reminded?',
            a: 'The list shows the date the message was opened.',
          },
        ],
        searchWords: [
          'vaccination reminder',
          'rabies reminder',
          'vaccination expired',
          'vaccines ending',
          'remind on whatsapp',
          'vaccine due',
        ],
      },
    },
  },
];
