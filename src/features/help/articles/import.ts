/** Help articles: Bring Your Data (Release 5). */
import type { HelpArticle } from '../model';

export const IMPORT_ARTICLES: HelpArticle[] = [
  {
    id: 'import-fresha',
    group: 'start',
    roles: ['owner'],
    route: '/settings/bring-data',
    related: ['import-file', 'import-team', 'import-undo'],
    text: {
      en: {
        title: 'Bring your customers from Fresha',
        short:
          'Download your client list from Fresha as CSV or Excel, then open More → [[more.rows.settings]] → [[more.rows.bringData]] and choose the file.',
        steps: [
          'In Fresha on a computer, open your client list and export it as CSV or Excel. You need the owner’s login, or the permission "Can download clients".',
          'You can export the service menu and the appointments list the same way. Each list is its own file.',
          'In Saloqo, open More → [[more.rows.settings]] → [[more.rows.bringData]] and tap [[bring.self.title]].',
          'Under [[bring.choose.from]] choose [[bring.source.fresha]], then tap [[bring.choose.button]].',
          'Check what each column is, answer the questions, and tap the import button. Bring the services first, then customers, then bookings.',
        ],
        problems: [
          {
            q: 'Where exactly is the export button in Fresha?',
            a: 'Fresha’s own help centre shows it: search there for "Export your client list". We have not checked every menu in Fresha ourselves, and Fresha can move them.',
          },
          {
            q: 'Can I bring saved cards from Fresha?',
            a: 'No. Fresha says saved cards can’t be moved, and Saloqo never imports card numbers.',
          },
          {
            q: 'Why does nobody come in as "agreed to offers"?',
            a: 'Fresha says yes by itself for customers imported into it, so its yes is not proof. Tick [[bring.match.offersTick]] only if it is true.',
          },
        ],
        searchWords: ['fresha', 'export from fresha', 'move from fresha', 'switch from fresha', 'client list'],
      },
    },
  },
  {
    id: 'import-booksy',
    group: 'start',
    roles: ['owner'],
    route: '/settings/bring-data',
    related: ['import-file', 'import-team', 'import-contacts'],
    text: {
      en: {
        title: 'Bring your customers from Booksy',
        short:
          'Get your customer list from Booksy as a file, then open More → [[more.rows.settings]] → [[more.rows.bringData]] and choose it. We have not been able to check Booksy’s own menus yet.',
        steps: [
          'In Booksy, look for an export button in the customer list. If you can’t find it, ask Booksy’s support for your customer list as a file.',
          'Bookings seem to come only from Booksy’s support, so ask for them at the same time.',
          'Services can’t be downloaded. In Saloqo, tap [[bring.choose.blank]], fill it in, and import that sheet.',
          'Open More → [[more.rows.settings]] → [[more.rows.bringData]], tap [[bring.self.title]], choose [[bring.source.booksy]], then tap [[bring.choose.button]].',
          'If Saloqo does not know a column, tell it what the column is.',
        ],
        problems: [
          {
            q: 'My Booksy file looks different. Will it work?',
            a: 'Yes, if it is CSV or Excel (.xlsx) with one customer on each row. You choose what each column is, whatever its heading says.',
          },
          {
            q: 'I can’t get a file from Booksy. What now?',
            a: 'Use [[bring.contacts.title]] for customers in your phone, or type a list in Excel and import that.',
          },
        ],
        searchWords: ['booksy', 'export from booksy', 'move from booksy', 'switch from booksy'],
      },
    },
  },
  {
    id: 'import-file',
    group: 'start',
    roles: ['owner'],
    route: '/settings/bring-data',
    screens: ['/settings/bring-data/import'],
    related: ['import-stock', 'import-gift-cards', 'import-packages', 'import-undo'],
    text: {
      en: {
        title: 'Import a CSV or Excel file',
        short:
          'Open More → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.self.title]], choose the file, check the columns, answer the questions, then import. Nothing is saved before the last step.',
        steps: [
          'Open More → [[more.rows.settings]] → [[more.rows.bringData]] and tap [[bring.self.title]], then [[bring.choose.button]]. CSV or Excel (.xlsx), up to 5 MB and 5,000 rows.',
          'Under [[bring.choose.what]] check that it says customers, services or bookings.',
          'Look at each column: you see three real values from your file. Tap a column to change what it is, or choose [[bring.match.leaveOut]].',
          'If asked, say whether dates have the day or the month first.',
          'For bookings, say what each service and person is when Saloqo does not know the name.',
          'Read the check: how many are new, already here, need a look, or are left out, each with the reason. [[bring.preview.sameForAll]] answers one kind of question at once.',
          'Tap the import button and keep the page open. At the end you can download the rows left out.',
        ],
        problems: [
          {
            q: 'What does "Phone damaged by Excel" mean?',
            a: 'Excel turned a long number into something like 9.71E+11, so the real digits are gone. Make the phone column "Text" in the original list, export again, and choose that file.',
          },
          {
            q: 'The connection dropped. Do I start again?',
            a: 'No. It carries on by itself from the last saved row. If you closed the page, open [[more.rows.bringData]] and choose the same file again.',
          },
          {
            q: 'Do my customers get a message?',
            a: 'No. Nobody gets a message, and nothing is added to your sales, points or commission. Past visits are shown as [[bring.oldVisits.title]].',
          },
          {
            q: 'A customer is already in Saloqo. What happens?',
            a: 'The same phone and name is the same person: only empty boxes are filled. With another name, you are asked. What you already have is never replaced.',
          },
          {
            q: 'Why does it say the currency is wrong?',
            a: 'The prices in the file are in another currency than your salon’s, and Saloqo does not convert. Change the prices in the file first.',
          },
        ],
        searchWords: ['csv', 'excel', 'xlsx', 'upload customers', 'import customers', 'import services', 'import bookings', 'spreadsheet', 'phone damaged by excel', '9.71E+11'],
      },
    },
  },
  {
    id: 'import-team',
    group: 'start',
    roles: ['owner'],
    route: '/settings/bring-data/team',
    related: ['import-file', 'import-undo'],
    text: {
      en: {
        title: 'Let the Saloqo team do it',
        short:
          'Open More → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.team.title]], choose the file, tick the permission and send it. You get a notification when it is done.',
        steps: [
          'Open More → [[more.rows.settings]] → [[more.rows.bringData]] and tap [[bring.team.title]].',
          'Say what is in the file, choose it, and write anything we should know.',
          'Tick [[bring.team.consent]] and tap [[bring.team.send]].',
          'Under [[bring.team.files]], tap the file to see how it stands and who opened it, and when.',
          'You can tap [[bring.team.takeBack]] until the import starts. The file is then deleted.',
        ],
        problems: [
          {
            q: 'Can the team bring in my stock, gift cards or packages?',
            a: 'No. They are money in your books, so only you, the owner, can bring them in and check the total. Open [[more.rows.bringData]].',
          },
          {
            q: 'Who can see my file?',
            a: 'Only Saloqo’s administrators, and each opening is recorded and shown to you. The file is never sent to an AI or another company.',
          },
          {
            q: 'When is the file deleted?',
            a: 'When the work is done, when you take it back, or after 30 days at the latest.',
          },
          {
            q: 'Can I send the file by email or WhatsApp?',
            a: 'Please don’t. Files with customers belong only in [[more.rows.bringData]].',
          },
        ],
        searchWords: ['do it for me', 'import for me', 'send my file', 'help moving my data'],
      },
    },
  },
  {
    id: 'import-contacts',
    group: 'start',
    roles: ['owner'],
    route: '/settings/bring-data',
    related: ['import-file', 'add-customer', 'import-undo'],
    text: {
      en: {
        title: 'Add customers from your phone contacts',
        short:
          'Open More → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.contacts.title]]. Where the browser allows it, you pick people from the phone; elsewhere you choose a contacts file (.vcf).',
        steps: [
          'Open More → [[more.rows.settings]] → [[more.rows.bringData]] and tap [[bring.contacts.title]].',
          'If you see [[bring.contacts.pick]] (Chrome on Android), tap it and choose only your customers.',
          'On iPhone, open the Contacts app, choose the people, share them and save the file. Then tap [[bring.contacts.file]].',
          'Check the list and import. People you already have are not added twice.',
        ],
        problems: [
          {
            q: 'Does Saloqo read all my contacts?',
            a: 'No. It only gets the people you choose, and only their name, phone and email.',
          },
        ],
        searchWords: ['contacts', 'vcf', 'phone book', 'iphone contacts', 'address book'],
      },
    },
  },
  {
    id: 'import-undo',
    group: 'start',
    roles: ['owner'],
    route: '/settings/bring-data',
    screens: ['/settings/bring-data/[id]'],
    related: ['import-file', 'import-team'],
    text: {
      en: {
        title: 'Undo an import',
        short:
          'For 7 days, open More → [[more.rows.settings]] → [[more.rows.bringData]], tap the import under [[bring.past.title]], then undo it. What was used since stays, and you see why.',
        steps: [
          'Open More → [[more.rows.settings]] → [[more.rows.bringData]].',
          'Under [[bring.past.title]], tap the import. It shows how many days are left to undo it.',
          'Tap [[bring.undo.do]], read what happens, then tap it again.',
          'You see [[bring.undo.removed]] and [[bring.undo.kept]].',
        ],
        problems: [
          {
            q: 'What happens to stock, gift cards and packages?',
            a: 'What nobody has used is taken off or cancelled, and your books are put back. What was used or sold stays and is listed.',
          },
          {
            q: 'Why did some customers stay?',
            a: 'They have a new booking, a sale or a note, or someone changed them after the import. Nothing you worked on is removed.',
          },
          {
            q: 'It is more than 7 days ago. What can I do?',
            a: 'Undo is closed. You can still edit customers and services one by one.',
          },
        ],
        searchWords: ['wrong file', 'remove import', 'delete import', 'reverse import', 'imported by mistake'],
      },
    },
  },
  {
    id: 'customer-details',
    group: 'customers',
    roles: ['owner', 'manager', 'cashier'],
    route: '/customers',
    screens: ['/customers/form'],
    related: ['add-customer', 'customer-history', 'import-file'],
    text: {
      en: {
        title: 'Email, birthday, products to avoid and tags on a customer',
        short:
          'Open the customer, tap [[common.edit]], and fill in the boxes you need. All of them are optional.',
        steps: [
          'Open [[tabs.customers]], tap the customer, then [[common.edit]].',
          'Type the [[customers.fields.email]]. For the [[customers.fields.birthday]], day and month are enough.',
          'In [[customers.fields.avoid]], write only the product, not the reason. The warning shows on the customer’s page.',
          'Under [[customers.fields.tags]], write short words with a comma between them, such as VIP, Bride.',
          'Tap [[common.save]]. The boxes show on the customer’s page.',
        ],
        problems: [
          {
            q: 'Can a stylist see these?',
            a: 'Products to avoid and tags, yes, for their own clients. The email only if the owner lets stylists see phone numbers. The birthday, no.',
          },
          {
            q: 'I have an old allergy note. What now?',
            a: 'Your team still sees it. Tap [[customers.oldAllergy.write]], save the product, then tap [[customers.oldAllergy.remove]]. Salons in Qatar have no [[customers.fields.avoid]] box for now.',
          },
          {
            q: 'What does [[customers.oldAllergy.nothing]] do?',
            a: 'It switches the old allergy alert off for this customer. Tap it when there is no product your team must avoid. If there is one, tap [[customers.oldAllergy.write]] instead. You see the two buttons on the customer’s page only while an old alert is on. In Qatar you can only switch it off.',
          },
          {
            q: 'Does the customer get an email or a birthday message?',
            a: 'No. Saloqo only keeps these details for you.',
          },
          {
            q: 'Can I write down a customer\'s allergies?',
            a: 'Write only the product to avoid, for example “no ammonia colour”, not the reason. Open the customer, tap [[common.edit]] and use [[customers.fields.avoid]]. Your team sees it at the next visit. For pets, allergies stay in the pet\'s own page.',
          },
          {
            q: 'Why don\'t I see the box for products to avoid?',
            a: 'In Qatar this box is off. Everywhere else the owner, managers and front desk see it when they edit a customer.',
          },
        ],
        searchWords: ['nothing to avoid', 'old alert', 'birthday', 'date of birth', 'products to avoid', 'allergy', 'tag', 'label customers', 'vip', 'customer email'],
      },
    },
  },
];
