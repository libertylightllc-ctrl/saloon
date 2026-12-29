/** Help articles: money. */
import type { HelpArticle } from '../model';

export const MONEY_ARTICLES: HelpArticle[] = [
  {
    id: 'cash-closing',
    group: 'money',
    roles: ['owner', 'manager', 'cashier'],
    route: '/cash-closing',
    screens: ['/closing-tab', '/cash-closing/[date]'],
    related: ['opening-cash', 'petty-cash', 'tips', 'reports'],
    text: {
      en: {
        title: 'Close the day (cash closing)',
        short:
          'At the end of the day, open Closing, count the cash in the drawer, type what you counted, tick the box and send it. The app shows the expected cash and any difference; the owner or a manager approves and the day is locked.',
        steps: [
          'Open the [[nav.short.cashClosing]] tab. The owner opens More → [[more.rows.cashClosing]].',
          'Look at [[closing.expected]]: the cash brought forward plus today’s cash sales, minus cash paid out.',
          'Under [[closing.count]], count the drawer. Type the total in [[closing.counted]], or tap [[closing.countNotes]], type how many of each note and coin, and tap [[closing.useCount]].',
          'If the count is short or over, type the [[closing.reason]]. Write it in words, for example “Change given twice”.',
          'Owner or manager: if cash goes to the bank or the owner now, tap [[closing.takenOut]], type the amount and choose where it goes.',
          'Tick [[closing.confirm]].',
          'Tap [[closing.submit]]. The owner taps [[closing.approve]] instead, and the day is closed at once.',
          'If you counted 0, or the difference is big, the app asks you to count again. Then it shows the amount and asks for the reason.',
          'The owner or another manager then opens the day and taps [[closing.approve]], or [[closing.sendBack]] for a recount. A big difference waits for the owner.',
        ],
        problems: [
          {
            q: "Why can't I see the expected cash?",
            a: 'Your owner turned on [[controls.blindCount]]. Count first; the expected cash and the difference show after you send the count.',
          },
          {
            q: "Why can't I approve my own count?",
            a: 'Someone else approves a count you made: the owner or another manager.',
          },
          {
            q: 'Why does it say an earlier close is waiting?',
            a: 'The day before is still waiting for approval. The owner or a manager approves it first, under [[closing.history]].',
          },
          {
            q: 'What does “With” and a name mean?',
            a: 'Cash a stylist took at a home visit and has not handed in yet. It is not in the drawer and not in the expected cash. Tap [[homeVisits.cash.handedIn]] when you get it.',
          },
          {
            q: 'Why must I count twice?',
            a: 'The difference reached the limit set in [[more.rows.controls]]. Count again, check the amount and write the reason. Only the owner can approve that day.',
          },
          {
            q: 'Does a day with only card sales need closing?',
            a: 'No. It shows [[closing.day.no_cash]]. If a day was missed and its cash was counted later, it names the day it was counted with.',
          },
        ],
        searchWords: [
          'end of day',
          'count the cash',
          'close the till',
          'cash up',
          'day end',
          'close register',
          'drawer count',
          'count twice',
          'day with only card sales',
        ],
      },
    },
  },
  {
    id: 'opening-cash',
    group: 'money',
    roles: ['owner'],
    route: '/settings/branch',
    related: ['cash-closing', 'petty-cash'],
    text: {
      en: {
        title: 'Set the opening cash',
        short:
          'Opening cash is the cash in the drawer on the day you start using the app. The owner sets it once in Branch Settings. After that, each day starts with what was counted at the last close.',
        steps: [
          'Open [[tabs.more]] → [[more.rows.settings]] and tap [[more.rows.branch]].',
          'Find [[branch.openingCash]].',
          'Count the drawer and type the [[branch.fields.openingCash]].',
          'Tap [[branch.setOpeningCash]]. It shows as [[closing.opening]] on the first cash closing.',
          'Later, to put change into the drawer, open Cash Closing and tap [[closing.addCash.button]].',
        ],
        problems: [
          {
            q: 'Why can I not change the opening cash?',
            a: 'It is set once. After that, the count at each day’s close carries over. To add cash to the drawer, use [[closing.addCash.button]] on Cash Closing.',
          },
          {
            q: "Why can't I see Branch Settings?",
            a: 'Only the owner sets the opening cash. Managers and the front desk use [[closing.addCash.button]] on Cash Closing.',
          },
        ],
        searchWords: [
          'float',
          'starting cash',
          'cash in drawer',
          'change float',
          'opening balance',
          'till float',
        ],
      },
    },
  },
  {
    id: 'expenses',
    group: 'money',
    roles: ['owner', 'manager', 'accountant'],
    route: '/expenses',
    screens: ['/expenses/[id]'],
    related: ['petty-cash', 'suppliers-bills', 'accounting', 'cash-closing'],
    text: {
      en: {
        title: 'Record an expense',
        short:
          'Open More → Expenses, tap New, type the amount, pick a category and how it was paid, then tap Save Expense. Cash from the drawer lowers the expected cash.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.expenses]].',
          'Tap [[common.new]].',
          'Type the [[expenses.amount]] and choose a [[expenses.category]] (the owner can add a [[expenses.newCategory]]). Tap All to see every category.',
          'Under [[expenses.paidBy]], choose [[expenses.methods.cash]], [[expenses.methods.card]] or [[expenses.methods.bank]].',
          'Choose the [[expenses.date]] and add a [[expenses.note]].',
          'If your salon is registered for tax and the bill shows tax, turn on the tax switch and check the amount.',
          'Add a [[receipts.photo]] if you have one, then tap [[expenses.save]].',
        ],
        problems: [
          {
            q: 'How do I delete a wrong expense?',
            a: 'Expenses are never deleted. The owner opens it and taps [[expenses.reverse]] with a reason; it stays on record, marked reversed.',
          },
          {
            q: 'Why does it say there isn’t enough cash in the drawer?',
            a: 'The drawer can’t pay more than it holds. Pay another way, or first record the cash you put in with [[closing.addCash.button]] on Cash Closing.',
          },
          {
            q: "Why can't I choose Cash?",
            a: 'The accountant records card and bank payments only; cash from the drawer is for the owner, managers and the front desk.',
          },
        ],
        searchWords: [
          'add expense',
          'spending',
          'cost',
          'bill paid',
          'rent',
          'electricity',
          'money out',
        ],
      },
    },
  },
  {
    id: 'petty-cash',
    group: 'money',
    roles: ['owner', 'manager', 'cashier'],
    route: '/expenses/new',
    related: ['expenses', 'cash-closing', 'approvals'],
    text: {
      en: {
        title: 'Petty cash',
        short:
          'Petty cash is a small payment straight from the drawer, like tea or cleaning supplies. The front desk opens More → Petty Cash, takes a photo of the receipt and saves it; above the owner’s limit a manager’s or the owner’s PIN is needed.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.pettyCash]] (the owner and managers tap [[more.rows.expenses]]).',
          'Tap [[common.new]].',
          'Type the [[expenses.amount]] and choose a [[expenses.category]].',
          'Under [[receipts.photoNeeded]], tap [[receipts.takePhoto]] or [[receipts.choosePhoto]].',
          'Add a [[expenses.note]] and tap [[expenses.save]].',
          'Above the limit, a manager or the owner picks their name and types their PIN to approve.',
        ],
        problems: [
          {
            q: 'Why is Save off?',
            a: 'The front desk must add a photo of the receipt, an amount and a category.',
          },
          {
            q: 'Why is a PIN needed?',
            a: 'The amount is above the petty cash limit the owner set in More → [[more.rows.settings]] → [[more.rows.controls]]. A manager or the owner approves with their quick-switch PIN.',
          },
          {
            q: 'Why does it say there isn’t enough cash in the drawer?',
            a: 'Petty cash comes out of the drawer, so it can’t be more than the drawer holds today.',
          },
        ],
        searchWords: [
          'petty cash',
          'cash expense',
          'small expense',
          'pay from drawer',
          'tea money',
          'till payout',
        ],
      },
    },
  },
  {
    id: 'suppliers-bills',
    feature: 'stock',
    group: 'money',
    roles: ['owner', 'manager', 'accountant'],
    route: '/purchases',
    screens: ['/purchases/new', '/purchases/[id]'],
    related: ['deliveries', 'expenses', 'accounting'],
    text: {
      en: {
        title: 'Suppliers & Bills: add a bill and pay it',
        short:
          'Open More → Suppliers & Bills, tap New Bill, pick the supplier, add what was bought and save. Pay it now or later; stock items go into stock.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.suppliersBills]].',
          'Tap [[purchases.newBill]]. The same button is in [[more.rows.inventory]].',
          'Under [[purchases.supplier]], pick the supplier, or tap [[purchases.newSupplier]].',
          'Type the [[purchases.invoiceRef]] and choose the [[purchases.billDate]].',
          'Under [[purchases.payment.title]], choose [[purchases.payment.credit]] to pay later, or how it was paid now.',
          'Under [[purchases.lines]], add each item: [[purchases.addStockItem]] for products that go into stock, [[purchases.addOtherLine]] for anything else.',
          'Add the [[purchases.photo]] and tap [[purchases.saveBill]].',
          'To pay later: open the bill, tap [[purchases.pay]], type the [[purchases.amountPaid]], choose how, and tap [[purchases.payAmount]].',
        ],
        problems: [
          {
            q: "Why can't I pay the bill?",
            a: 'The owner or the accountant records payments to suppliers. A manager can add bills only.',
          },
          {
            q: 'How do I undo a wrong bill?',
            a: 'The owner taps [[purchases.reverse]] on a bill with nothing paid yet. Stock it added goes back out; the bill stays on record.',
          },
        ],
        searchWords: [
          'supplier bill',
          'purchase',
          'invoice',
          'pay supplier',
          'vendor',
          'buy stock',
          'credit purchase',
        ],
      },
    },
  },
  {
    id: 'accounting',
    group: 'money',
    roles: ['owner', 'accountant'],
    route: '/accounts',
    screens: ['/accounts-tab'],
    related: ['close-period', 'reports', 'expenses', 'tax'],
    text: {
      en: {
        title: 'Accounting: profit, balance and books',
        short:
          'Accounting shows how the numbers are made: the month’s revenue, costs and result, the tax collected, every journal entry and the trial balance. The books are written for you by every sale, expense and bill.',
        steps: [
          'Open More → [[more.rows.accounts]]. The accountant opens the [[tabs.accountsTab]] tab.',
          'In [[accounts.tabs.overview]], see today’s expected cash and the month: [[accounts.revenue]], [[accounts.costs]] and [[accounts.result]].',
          '[[accounts.tips.owed]] shows the tips collected, refunded and paid out, and what staff still get.',
          'Open [[accounts.tabs.journal]] to see every entry, with what caused it.',
          'Open [[accounts.tabs.balance]] to see each account’s debit and credit. It should say [[accounts.balancedYes]].',
          'Open [[accounts.tabs.history]] for who did what, and sign-ins.',
          'To lock a finished month or export the ledger, tap [[accounts.months]].',
        ],
        problems: [
          {
            q: "Why can't I see Accounting?",
            a: 'Only the owner and the accountant see the books.',
          },
          {
            q: 'How do I correct a wrong entry?',
            a: 'Entries are never edited. Refund the sale, or reverse the expense or bill; the correction is posted as a new entry.',
          },
        ],
        searchWords: [
          'profit and loss',
          'books',
          'ledger',
          'journal',
          'trial balance',
          'bookkeeping',
          'income',
        ],
      },
    },
  },
  {
    id: 'close-period',
    feature: 'accounting',
    group: 'money',
    roles: ['owner', 'accountant'],
    route: '/accounts/close-period',
    related: ['accounting', 'reports', 'payroll'],
    text: {
      en: {
        title: 'Close a month in the books',
        short:
          'Closing a month locks it, so nothing more can be posted into it. Open Accounting, tap Months, then Close on a finished month.',
        steps: [
          'Open More → [[more.rows.accounts]] (the accountant opens the [[tabs.accountsTab]] tab).',
          'Tap [[accounts.months]] at the top.',
          'Next to a finished month, tap [[accounts.period.close]].',
          'Read the note and tap [[accounts.period.confirmClose]].',
          'To export everything for your accountant, tap [[accounts.exportLedger]].',
          'To open a closed month again, the owner taps [[accounts.period.reopen]], types a [[accounts.period.reason]] and taps [[accounts.period.confirmReopen]].',
        ],
        problems: [
          {
            q: "Why can't I see Close on this month?",
            a: 'Only finished months can be closed. The current month waits until it is over.',
          },
          {
            q: 'Why does it say the books do not balance?',
            a: 'Check [[accounts.tabs.balance]] first; debits and credits must be equal before the month can close.',
          },
          {
            q: 'Why does a sale say the period is closed?',
            a: 'That month is locked. Use today’s date, or ask the owner to reopen the month.',
          },
        ],
        searchWords: [
          'month end',
          'lock month',
          'close books',
          'period close',
          'reopen month',
          'export ledger',
        ],
      },
    },
  },
  {
    id: 'home-cash',
    feature: 'home_service',
    group: 'money',
    roles: ['owner', 'manager', 'cashier'],
    route: '/cash-closing',
    related: ['cash-closing', 'home-visits', 'tips'],
    text: {
      en: {
        title: 'Cash from home visits: Cash Handed In',
        short:
          'Cash a stylist takes at a home visit stays under the stylist’s name, not in the drawer, until it is handed in. Closing shows it as “With” the stylist’s name.',
        steps: [
          'Open the [[nav.short.cashClosing]] tab. The owner opens More → [[more.rows.cashClosing]].',
          'Look at [[homeVisits.cash.title]]: who still holds cash, and how much.',
          'Count the cash the stylist gives you, then tap [[homeVisits.cash.handedIn]].',
          'If one visit’s cash is not there yet, untick it.',
          'Confirm, and put the cash in the drawer. It is now part of today’s expected cash.',
        ],
        problems: [
          {
            q: 'Is this cash part of the expected cash?',
            a: 'Not until it is handed in. Then it is added to the drawer that day.',
          },
          {
            q: 'What if it is not handed in today?',
            a: 'You can still close the day. It stays under the stylist’s name the next day.',
          },
          {
            q: 'Can I take in my own cash?',
            a: 'No, someone else at the front desk does it. Only the owner can take in their own.',
          },
          {
            q: 'The stylist is already back and I record the payment. What then?',
            a: 'At checkout turn on [[homeVisits.pay.inDrawer]], and the cash goes straight into the drawer.',
          },
        ],
        searchWords: [
          'cash handed in',
          'cash with stylist',
          'home visit cash',
          'stylist has cash',
          'collect cash from staff',
          'cash not in drawer',
        ],
      },
    },
  },
];
