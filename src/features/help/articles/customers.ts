/** Help articles: customers. */
import type { HelpArticle } from '../model';

export const CUSTOMERS_ARTICLES: HelpArticle[] = [
  {
    id: 'add-customer',
    group: 'customers',
    roles: ['owner', 'manager', 'cashier'],
    route: '/customers',
    screens: ['/customers/form'],
    related: ['same-phone', 'customer-details', 'import-file', 'customer-history'],
    text: {
      en: {
        title: 'Add a customer',
        short:
          'Open Customers, tap New, type the name (and the phone if you have it), then tap Save. You can also add a customer at checkout.',
        steps: [
          'Open [[tabs.customers]].',
          'Tap [[customers.new]] at the top.',
          'Type the [[customers.fields.name]]. Add the [[customers.fields.phone]] if you have it: it is needed later to sell a package or membership.',
          'Add [[customers.fields.preferences]], [[customers.fields.notes]] or an alert under [[customers.fields.risk]] if you want.',
          'Turn on [[customers.fields.marketing]] only if the customer agrees.',
          'Tap [[common.save]]. The customer gets a customer number and their page opens.',
        ],
        problems: [
          {
            q: "Why can't I see the New button?",
            a: 'Only the owner, managers and the front desk add customers. A staff member finds their own clients in More → [[more.rows.myClients]].',
          },
          {
            q: 'Why does it say the phone number belongs to someone else?',
            a: 'Another customer already has that phone. Tap [[customers.openProfile]] to use that customer, or [[customers.saveAnyway]] if they share a family phone.',
          },
          {
            q: 'How do I add a customer during a sale?',
            a: 'At [[sale.checkout]], under [[sale.customer]], tap [[customers.new]], type the name and phone, then tap [[customers.add]].',
          },
          {
            q: 'Where do I add a customer’s pet?',
            a: 'At a pet salon, [[tabs.customers]] is called [[pets.parents]]. Open the person and tap [[pets.add]] under [[pets.title]].',
          },
        ],
        searchWords: [
          'new customer',
          'new client',
          'add client',
          'create customer',
          'register customer',
          'save customer',
        ],
      },
    },
  },
  {
    id: 'customer-numbers',
    group: 'customers',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/customers',
    screens: ['/customers/mine'],
    related: ['add-customer', 'customer-history', 'merge-customers'],
    text: {
      en: {
        title: 'Customer numbers (C-0001) and finding a customer',
        short:
          'Every customer gets their own number, like C-0042. It never changes and is never given to anyone else, so two people with the same name are easy to tell apart. Search by name, phone or number.',
        steps: [
          'Open [[tabs.customers]] (a staff member opens More → [[more.rows.myClients]]).',
          'Tap the search box and type a name, a phone number or a customer number.',
          'For a number you can type C-0042, C42, #42 or just 42.',
          'Tap the customer to open their page. The number shows under their name.',
        ],
        problems: [
          {
            q: 'Where else does the number show?',
            a: 'In the customer list, at checkout when you choose the customer, in the queue and calendar, on receipts and on the customer’s card.',
          },
          {
            q: 'I searched an old number and got a different customer. Why?',
            a: 'That customer was merged into another one. The old number now finds the customer that was kept.',
          },
          {
            q: "Why can't I search by phone?",
            a: "A staff member searches by name only, unless the owner lets staff see their clients' phone numbers in More → [[more.rows.settings]] → [[more.rows.controls]].",
          },
        ],
        searchWords: [
          'customer number',
          'client number',
          'customer id',
          'find customer',
          'search customer',
          'look up client',
        ],
      },
    },
  },
  {
    id: 'same-phone',
    group: 'customers',
    roles: ['owner', 'manager', 'cashier'],
    route: '/customers',
    screens: ['/customers/form'],
    related: ['add-customer', 'merge-customers'],
    text: {
      en: {
        title: 'Two customers with the same phone',
        short:
          'When you type a phone number another customer already has, the app tells you who has it. Open that customer if it is the same person, or tap Save Anyway if they share a family phone.',
        steps: [
          'Type the phone number on [[customers.newTitle]] or [[customers.editTitle]].',
          'If someone already has it, a box shows their name and customer number.',
          'Same person? Tap [[customers.openProfile]] and use that customer instead of making a new one.',
          'A different person on a family phone (for example a mother and daughter)? Tap [[customers.saveAnyway]].',
          'At checkout the same box shows: tap the customer in it to choose them.',
        ],
        problems: [
          {
            q: 'I already have two records for the same person. What now?',
            a: 'Merge them: open the customer you want to keep and tap [[customers.merge.button]].',
          },
          {
            q: 'Why does it say the phone number is not right?',
            a: 'The number is checked for your country. Check the digits, or start with + and the country code.',
          },
        ],
        searchWords: [
          'duplicate phone',
          'phone already used',
          'family phone',
          'shared number',
          'same number',
          'phone taken',
        ],
      },
    },
  },
  {
    id: 'merge-customers',
    group: 'customers',
    roles: ['owner', 'manager'],
    route: '/customers',
    screens: ['/customers/[id]'],
    related: ['same-phone', 'customer-numbers', 'customer-history'],
    text: {
      en: {
        title: 'Merge two customers',
        short:
          'Open the customer you want to keep, tap Merge A Duplicate and pick the other record. Its visits, sales, notes, packages, memberships, stamps, points and gift cards move to the customer you keep.',
        steps: [
          'Open [[tabs.customers]] and tap the customer you want to keep.',
          'Scroll to the bottom and tap [[customers.merge.button]].',
          'Search for the other record of the same person and tap it.',
          'Check the names, then tap [[customers.merge.do]].',
          'The other record leaves the customer list. Its old customer number now finds the customer you kept.',
        ],
        problems: [
          {
            q: "Why can't I see Merge A Duplicate?",
            a: 'Only the owner and managers can merge customers.',
          },
          {
            q: 'Can I undo a merge?',
            a: 'No. Check that both records are the same person before you tap [[customers.merge.do]].',
          },
        ],
        searchWords: [
          'duplicate customer',
          'combine customers',
          'join records',
          'double customer',
          'same customer twice',
          'merge clients',
        ],
      },
    },
  },
  {
    id: 'customer-history',
    group: 'customers',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/customers',
    screens: ['/customers/[id]', '/customers/mine'],
    related: ['customer-numbers', 'customer-details', 'use-package', 'member-card', 'add-customer'],
    text: {
      en: {
        title: "A customer's visits, balance and notes",
        short:
          "Open the customer's page to see their visits, what they have left (packages, membership, stamps, points, gift card), upcoming bookings and notes.",
        steps: [
          'Open [[tabs.customers]] and tap the customer (a staff member opens More → [[more.rows.myClients]]).',
          'At the top: [[customers.visits]], [[customers.lastVisit]] and [[customers.noShowsLabel]], with any alerts.',
          'Below: their [[giftCards.customerBalance]], [[prepaid.packages.title]], [[prepaid.memberships.title]] and [[prepaid.loyalty.title]], each with what is left.',
          'Under [[customers.upcoming]], see their next bookings. Under [[customers.history]], tap a sale to open it.',
          'Under [[customers.serviceNotes.title]], tap [[customers.serviceNotes.add]] to write what was done (colour formula, products), then [[customers.serviceNotes.save]].',
          'To change the name, phone, preferences or notes, tap [[common.edit]] at the top.',
        ],
        problems: [
          {
            q: 'Why do I see only some visits?',
            a: 'A staff member sees only their own visits and bookings with the client, and the service notes.',
          },
          {
            q: "Why can't I see the Edit button?",
            a: 'Only the owner, managers and the front desk edit customer details.',
          },
          {
            q: 'What counts as a visit?',
            a: 'A sale with a service done, also one paid by a package or a membership. Buying only a product, a package or a gift card is not a visit.',
          },
          {
            q: 'A customer bought a gift card for a friend. Where is it?',
            a: 'Under [[giftCards.boughtFor]] on their page, with the friend’s name. That money is the friend’s, so it is not in the customer’s own balance.',
          },
          {
            q: 'Where do I save a customer’s address?',
            a: 'With Home Service on, the customer’s page has [[homeVisits.address.list]]. Owner, managers and the front desk can add, change and remove them.',
          },
          {
            q: 'What is [[bring.oldVisits.title]]?',
            a: 'Past visits you brought in with an import. They are only for reading: they don’t count as visits, sales or loyalty in Saloqo.',
          },
        ],
        searchWords: [
          'customer profile',
          'client history',
          'past visits',
          'customer notes',
          'sessions left',
          'customer balance',
        ],
      },
    },
  },
];
