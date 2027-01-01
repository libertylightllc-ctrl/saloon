/** Help articles: pay. */
import type { HelpArticle } from '../model';

export const PAY_ARTICLES: HelpArticle[] = [
  {
    id: 'payroll',
    feature: 'payroll',
    group: 'pay',
    roles: ['owner', 'accountant'],
    route: '/payroll',
    screens: ['/payroll/adjustments'],
    related: ['commission', 'attendance', 'leave-approve', 'my-pay'],
    text: {
      en: {
        title: 'Run payroll',
        short:
          'Once a month: work out the payroll, check it, approve it, then pay each person in cash or by bank. In the UAE, for staff paid through WPS you also tick when the bank has sent it.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.payroll]]. Pick the month at the top.',
          'To add a bonus, deduction or advance first, tap [[payroll.adjustments]], then [[common.new]].',
          'Tap [[payroll.generate]]. Base salary, commission, leave, bonuses, deductions and advances are added up for each person.',
          'Check each person. If something changed since, tap [[payroll.regenerate]]. When the payroll is out of date, a warning on top shows the commission now and in this payroll.',
          'The owner taps [[payroll.approve]]. Nothing is in the books until then.',
          'Tap a person, then [[payroll.payBy.cash]] or [[payroll.payBy.bank]]. For a bank transfer you can pick the day it went out.',
          'UAE only: for someone marked [[staff.wpsYes]], open their payslip and tap [[payroll.wpsMark]] when the bank has sent the salary. It then shows [[payroll.wps.proven]].',
        ],
        problems: [
          {
            q: 'I already paid the commission. Is it paid twice?',
            a: 'No. Commission marked paid in [[more.rows.commission]] is left out of the payroll for that month.',
          },
          {
            q: "Why can't I approve the payroll?",
            a: 'Only the owner approves; the accountant works it out. If pay details changed since it was worked out, tap [[payroll.regenerate]] first. Before the month ends, use [[payroll.early.approve]] and give a reason.',
          },
          {
            q: "Why can't I change an approved month?",
            a: '[[errors.payroll_approved]] Add a bonus or deduction in next month instead.',
          },
          {
            q: 'Is there a WPS file to upload to the bank?',
            a: 'No. You only tick each WPS salary when the bank has sent it. Keep the bank’s paper in your shop. WPS shows only for salons in the UAE; elsewhere you pay and download each payslip as a PDF.',
          },
          {
            q: 'Why is the commission different on other screens?',
            a: 'Payroll keeps the figures of the moment it was worked out. [[more.rows.commission]] and Reports count every sale up to now. Tap [[payroll.regenerate]].',
          },
        ],
        searchWords: [
          'salary',
          'wages',
          'pay staff',
          'payslip',
          'WPS',
          'monthly pay',
          'advance',
          'bonus',
          'out of date',
          'commission wrong in payroll',
        ],
      },
    },
  },
  {
    id: 'commission',
    group: 'pay',
    roles: ['owner'],
    route: '/staff',
    screens: ['/staff/form', '/staff/[id]'],
    related: ['pay-commission', 'payroll', 'add-staff', 'my-pay'],
    text: {
      en: {
        title: 'Set commission for a staff member',
        short:
          'Each staff member has one commission percentage on their record. They earn it on the services they do, after discount and without tax, and [[more.rows.commission]] adds it up.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.staff]].',
          'Tap the person.',
          'Tap [[common.edit]].',
          'Type the [[staff.fields.commission]], for example 30.',
          'Tap [[common.save]].',
          'Commission counts on each sale where they are chosen as the staff member for the service.',
        ],
        problems: [
          {
            q: "Why can't I change commission?",
            a: 'Only the owner edits staff records. A number must be between 0 and 100.',
          },
          {
            q: 'Why is there no commission on a tip, package or membership?',
            a: 'The whole tip goes to the staff member, so there is no commission on it. Nobody earns commission on packages and memberships.',
          },
          {
            q: 'Can I give different rates for different services?',
            a: 'No. There is one percentage per person. You can pay extra as a bonus in [[payroll.adjustments]].',
          },
        ],
        searchWords: [
          'commission rate',
          'percentage',
          'incentive',
          'staff share',
          'earnings',
          'cut',
        ],
      },
    },
  },
  {
    id: 'my-pay',
    group: 'pay',
    roles: ['staff'],
    route: '/pay',
    related: ['commission', 'leave-request', 'attendance'],
    text: {
      en: {
        title: 'My Pay: what a staff member sees',
        short:
          'My Pay shows your commission and tips this month, any advance, bonus or deduction, and your payslips once the owner approves a month.',
        steps: [
          'Tap [[tabs.pay]] at the bottom.',
          'At the top, see [[myPay.commission]], [[myPay.advances]] and [[myPay.tips]].',
          'Under [[myPay.thisMonth]], see each bonus, deduction or advance.',
          'Under [[myPay.payslips]], tap a month to see the full payslip.',
          'Tap [[payroll.slip.download]] to keep a copy.',
          'For your sales line, open [[tabs.more]] and tap [[more.rows.myReport]].',
        ],
        problems: [
          {
            q: 'Where is the commission I was paid?',
            a: 'When commission is paid on its own, [[myPay.title]] shows the amount and the day it was paid.',
          },
          {
            q: "Why don't I see a payslip?",
            a: 'Your payslips appear once the owner approves a month.',
          },
          {
            q: 'Why does my commission look low?',
            a: 'Commission counts only on services where you are chosen on the sale, after discount and without tax. Ask the front desk to choose you on each service.',
          },
          {
            q: "Why can't I see My Pay?",
            a: "My Pay is only for staff member logins. The owner and the accountant see everyone's pay in [[more.rows.payroll]].",
          },
        ],
        searchWords: [
          'my salary',
          'my commission',
          'payslip',
          'my tips',
          'how much I earn',
          'wages',
        ],
      },
    },
  },
  {
    id: 'attendance',
    feature: 'attendance',
    group: 'pay',
    roles: ['owner', 'manager', 'cashier', 'staff'],
    route: '/attendance',
    related: ['leave-request', 'payroll', 'roles'],
    text: {
      en: {
        title: 'Clock in and clock out',
        short:
          'Staff members and the front desk clock in on Home. The owner and managers can record it for anyone in Attendance, and fix a missed clock-out.',
        steps: [
          'On [[tabs.home]], find [[attendance.myDay]] and tap [[attendance.clockIn]] when you start.',
          'Going out for a while? Tap [[attendance.startBreak]], then [[attendance.endBreak]] when you are back.',
          'At the end of the day, tap [[attendance.clockOut]] and confirm.',
          'Owner or manager: open [[tabs.more]] and tap [[more.rows.attendance]] to see who is in, late or off today.',
          'Tap the button next to a person to record for them, type the [[attendance.time]] and confirm.',
          'Under the missed clock-outs, tap [[attendance.missed.fix]] and type when they left.',
        ],
        problems: [
          {
            q: "Why don't I see My Day on Home?",
            a: 'It shows for staff members and the front desk who have a staff record in this branch. The owner and managers use [[more.rows.attendance]].',
          },
          {
            q: 'I clocked out by mistake. What do I do?',
            a: 'Tap [[attendance.backToWork]]. Your day carries on, and the time away counts as a break.',
          },
          {
            q: 'Why does the front desk need a PIN to clock someone else in?',
            a: "Recording for another person needs a manager's or the owner's PIN, so nobody clocks in for a friend.",
          },
        ],
        searchWords: [
          'clock in',
          'check in',
          'time sheet',
          'late',
          'attendance',
          'punch in',
          'break',
        ],
      },
    },
  },
  {
    id: 'leave-request',
    feature: 'leave',
    group: 'pay',
    roles: ['manager', 'cashier', 'staff'],
    route: '/leave',
    related: ['leave-approve', 'my-pay', 'notifications'],
    text: {
      en: {
        title: 'Ask for leave',
        short:
          'Ask for leave in More → Leave. The owner or a manager approves it, and you get an alert with the answer.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.leave]].',
          'If you see tabs, tap [[leave.tabs.mine]]. Your days used and left show here.',
          'Tap [[leave.request]].',
          'Choose the [[leave.fields.type]] and the [[leave.fields.from]] date.',
          'Choose [[leave.fields.length]]. For more than one day, choose the [[leave.fields.to]] date.',
          'Add a [[leave.fields.note]] if you want, then tap [[leave.request]].',
        ],
        problems: [
          {
            q: "Why can't I send my request?",
            a: '[[errors.leave_overlaps]] Or the dates are outside your time with the salon, or more than a year ahead.',
          },
          {
            q: 'How do I take back a request?',
            a: 'Open it and tap [[leave.withdraw]] while it is still [[leave.status.requested]].',
          },
          {
            q: "Why can't a manager approve their own leave?",
            a: "A manager's own leave is decided by the owner.",
          },
        ],
        searchWords: ['day off', 'holiday', 'vacation', 'sick leave', 'time off', 'annual leave'],
      },
    },
  },
  {
    id: 'leave-approve',
    feature: 'leave',
    group: 'pay',
    roles: ['owner', 'manager'],
    route: '/leave',
    screens: ['/settings/leave-types'],
    related: ['leave-request', 'staff-leaves', 'payroll'],
    text: {
      en: {
        title: 'Approve leave and set leave types',
        short:
          "Leave requests wait in More → Leave. The owner sets the leave types and each person's days per year.",
        steps: [
          'Open [[tabs.more]], tap [[more.rows.leave]], then [[leave.tabs.requests]].',
          'Tap a request. Check the [[leave.fields.pay]], and add a [[leave.fields.note]] if you want.',
          'Tap [[leave.approve]] or [[leave.decline]]. The person gets an alert.',
          'If they have bookings on those days, tap [[leave.bookingsButton]] and move each one.',
          'To add leave yourself, tap [[leave.tabs.branch]], then [[leave.add]].',
          'Owner: to set the types, open [[tabs.more]] → [[more.rows.settings]], tap [[more.rows.leaveTypes]], then [[leave.settings.add]] or tap a type.',
          'Owner: to set days per year, open [[more.rows.staff]], tap the person and tap [[leave.allowance.button]].',
        ],
        problems: [
          {
            q: "Why can't I change a leave's pay?",
            a: '[[errors.leave_pay_approved]]',
          },
          {
            q: "Why can't I approve my own leave?",
            a: "A manager's own leave is decided by the owner.",
          },
          {
            q: "Why can't I see Leave Types?",
            a: 'Only the owner sets the leave types and the leave year.',
          },
        ],
        searchWords: [
          'approve holiday',
          'leave request',
          'sick leave',
          'annual leave',
          'days off',
          'leave balance',
        ],
      },
    },
  },
  {
    id: 'approvals',
    group: 'pay',
    roles: ['owner', 'manager'],
    route: '/approvals',
    related: ['roles', 'controls', 'cash-closing', 'leave-approve'],
    text: {
      en: {
        title: 'Approvals: what waits for the owner',
        short:
          "Things waiting for you show on Home under Needs Attention. Approvals is the month's record of every PIN approval and every action over the limit, with names and reasons.",
        steps: [
          'Open [[tabs.home]] and look under [[home.needsAttention]]: cash closes, payroll, stock, bills and more that wait for you.',
          'Leave requests wait in [[more.rows.leave]] under [[leave.tabs.requests]].',
          'Deliveries waiting for prices show in [[deliveries.title]].',
          'To see what was allowed, open [[tabs.more]] and tap [[more.rows.approvals]].',
          'Pick the month at the top.',
          'Each line shows who asked, who approved with their PIN, and the reason. Tap a sale to open it.',
        ],
        problems: [
          {
            q: 'The front desk sees [[errors.approval_needed]] Why?',
            a: 'Their limit was reached, for example a big discount or a refund. A manager or the owner types their quick-switch PIN on that device.',
          },
          {
            q: 'Why does it say nobody here can approve?',
            a: 'The owner or a manager of the branch first sets a quick-switch PIN in More → [[more.yourAccount]] → [[more.rows.pin]].',
          },
          {
            q: "Why can't I see Approvals?",
            a: 'Only the owner and managers see it; a manager sees their own branch.',
          },
        ],
        searchWords: [
          'PIN approval',
          'manager approval',
          'waiting for me',
          'pending',
          'override',
          'authorise',
        ],
      },
    },
  },
  {
    id: 'pay-commission',
    group: 'pay',
    roles: ['owner', 'accountant'],
    route: '/commission',
    screens: ['/commission'],
    related: ['commission', 'my-pay', 'payroll'],
    text: {
      en: {
        title: 'Mark commission as paid',
        short:
          'See each person’s sales and commission by day and month, and mark a month as paid. A month can be paid only once, here or in a pay run.',
        steps: [
          'Open [[tabs.more]] and tap [[more.rows.commission]].',
          'Choose the month.',
          'Tap [[commission.markPaid]] next to the person.',
          'Choose cash or bank and confirm. Cash leaves the drawer today.',
          'The person sees it in their own [[myPay.title]].',
        ],
        problems: [
          {
            q: "Why can't I mark this month paid?",
            a: 'The month must be over. For someone who has left, you can pay it at once. If it shows [[commission.inPayroll]], the pay run pays it.',
          },
          {
            q: 'I marked the wrong person',
            a: 'The owner taps [[commission.undo]] and types a reason. Both entries stay in the records.',
          },
          {
            q: 'It says sales changed after it was paid',
            a: 'A sale was refunded or added later. Check the new amount and settle the difference with the person.',
          },
          {
            q: 'Payroll shows another commission. Why?',
            a: 'It was worked out earlier, before the latest sales. Open [[more.rows.payroll]] and tap [[payroll.regenerate]]. Until then it can’t be approved.',
          },
        ],
        searchWords: ['pay commission', 'commission paid', 'daily commission', 'commission by day', 'stylist earnings', 'barber commission payment'],
      },
    },
  },
];
