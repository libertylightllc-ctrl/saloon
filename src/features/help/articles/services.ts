/** Help articles: services. */
import type { HelpArticle } from '../model';

export const SERVICES_ARTICLES: HelpArticle[] = [
  {
    id: 'add-service',
    group: 'services',
    roles: ['owner'],
    route: '/services',
    screens: ['/services/form'],
    related: ['service-categories', 'change-price', 'stop-service', 'quick-sale'],
    text: {
      en: {
        title: 'Add a service and its price',
        short:
          'The owner adds services in More → Services. Give the service a name, a category and a price, then save. It shows in Sale and in bookings at once.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.services]].',
          'Tap [[common.new]] at the top.',
          'Type the [[services.fields.name]].',
          'Under [[services.fields.category]], tap the category it belongs to.',
          'Type the [[services.fields.price]].',
          'If you like, type how long it takes in [[services.fields.duration]] and any [[services.fields.buffer]]. Bookings use these to find free times.',
          'Tap [[common.save]].',
        ],
        problems: [
          {
            q: "Why can't I see the New button?",
            a: 'Only the owner adds and changes services. Everyone else can see the list but not change it.',
          },
          {
            q: "Why won't it save?",
            a: 'A service needs a name, a category and a price. If the category you want is missing, add it first under [[services.categories]].',
          },
          {
            q: 'Why are there services I never added?',
            a: 'A new salon starts with some starter services. Change their names and prices, and archive the ones you do not offer.',
          },
          {
            q: 'How do I offer a service at home?',
            a: 'With Home Service on, the service has [[homeVisits.service.where]]. Choose at home or both, and if you like its own price and minutes there.',
          },
          {
            q: 'Can a price depend on the size of the dog?',
            a: 'Yes, at a pet salon. The service has [[pets.prices.title]] and [[pets.prices.coatTitle]].',
          },
          {
            q: 'Can it cost more for long hair, or with a senior?',
            a: 'Yes. Long hair is one of the [[addOns.title]]. For a senior, use [[staffPrices.title]].',
          },
        ],
        searchWords: [
          'new service',
          'create service',
          'service list',
          'price list',
          'menu',
          'treatment',
          'add haircut',
        ],
      },
    },
  },
  {
    id: 'service-categories',
    group: 'services',
    roles: ['owner'],
    route: '/services/categories',
    related: ['add-service', 'stop-service'],
    text: {
      en: {
        title: 'Service categories',
        short:
          'Categories group your services, for example Hair, Nails or Beard. They show as tabs in Sale. The owner adds and renames them in Services → Categories.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.services]].',
          'Tap [[services.categories]].',
          'Tap [[common.new]] to add one, or tap a category to rename it.',
          'Type the [[services.fields.categoryName]] and choose an icon.',
          'Tap [[common.save]].',
          'To put a service in a category, open the service and tap the category under [[services.fields.category]].',
        ],
        problems: [
          {
            q: "Why can't I archive a category?",
            a: '[[services.archiveCategory]] shows only when no active service is in it. Move its services to another category, or archive them first.',
          },
          {
            q: "Why won't the name save?",
            a: 'Another category already has that name. Choose a different name.',
          },
          {
            q: "Why don't I see a category in Sale?",
            a: 'Sale shows a category only when it has at least one active service.',
          },
        ],
        searchWords: [
          'category',
          'group services',
          'service groups',
          'sections',
          'rename category',
          'tabs in sale',
        ],
      },
    },
  },
  {
    id: 'change-price',
    group: 'services',
    roles: ['owner'],
    route: '/services',
    screens: ['/services/form'],
    related: ['add-service', 'discount', 'tax'],
    text: {
      en: {
        title: 'Change a price',
        short:
          'The owner changes a price in Services: open the service, type the new price and save. New sales use the new price. Past sales and receipts keep the price they were sold at.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.services]].',
          'Tap the service.',
          'Type the new [[services.fields.price]].',
          'Tap [[common.save]].',
        ],
        problems: [
          {
            q: 'Will old sales change to the new price?',
            a: 'No. Each sale keeps the price it was sold at, so old receipts and reports stay the same.',
          },
          {
            q: 'Does the new price apply to all my branches?',
            a: 'Yes. Your services and prices are the same for every branch of the salon.',
          },
          {
            q: 'How do I charge a different price for one customer only?',
            a: 'Do not change the list. At checkout, tap the pencil next to the service and type the price for this sale, or give a [[sale.discount]].',
          },
        ],
        searchWords: [
          'new price',
          'edit price',
          'raise prices',
          'update price',
          'price increase',
          'cost of service',
        ],
      },
    },
  },
  {
    id: 'stop-service',
    group: 'services',
    roles: ['owner'],
    route: '/services',
    screens: ['/services/form'],
    related: ['add-service', 'service-categories', 'change-price'],
    text: {
      en: {
        title: 'Stop or delete a service',
        short:
          'Archive a service you no longer offer: it leaves Sale and bookings, and old receipts stay right. A service that was never sold, booked or used anywhere can be deleted completely.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.services]].',
          'Tap the service.',
          'To stop offering it, tap [[services.archive]].',
          'To remove it completely, tap [[services.delete]], then tap [[services.delete]] again to confirm.',
          'To bring an archived service back, tap [[services.archived]] at the top, then tap [[services.restoreRow]] on it.',
        ],
        problems: [
          {
            q: "Why can't I delete a service?",
            a: 'A service that has sales or bookings, or is in a package, membership or product recipe, cannot be deleted. Archive it instead: it leaves the lists, and old receipts and reports stay right.',
          },
          {
            q: 'Where did my service go?',
            a: 'It may be archived. Tap [[services.archived]] at the top of Services to see it and restore it.',
          },
        ],
        searchWords: [
          'remove service',
          'hide service',
          'delete service',
          'archive',
          'no longer offer',
          'restore service',
          'turn off service',
        ],
      },
    },
  },
];
