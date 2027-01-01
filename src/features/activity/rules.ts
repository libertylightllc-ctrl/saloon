/**
 * Every activity sentence the server writes (audit_log.summary, in English), so the app can show it in the reader's
 * language (owner's app check E3). Old rows are matched too, as they were worded then.
 *
 * `en` is the sentence with named values: `{name}` is any text, `{name:type}` a value of that type (see VALUE_TYPES);
 * `{part?}` is an optional piece whose English is in `parts`. The i18n keys are `activity.<key>.text` and
 * `activity.<key>.<part>`. Order matters: the first rule that matches wins, so the more specific come first.
 * A sentence no rule matches is shown as written. activityText.test.ts checks every sentence in the migrations.
 */
export interface ActivityRule {
  key: string;
  en: string;
  parts?: Record<string, string>;
}

/** What a typed value looks like, and how it is shown (activityText.ts). */
export const VALUE_TYPES = {
  time: '\\d{1,2}:\\d{2}',
  int: '-?\\d+',
  /** Minutes, shown as people say them: "12 min", "12 h 3 min" (owner's brief A8: "late 723 min"). */
  minutes: '\\d+',
  count: '-?\\d+',
  money: '-?[A-Z]{3} -?[\\d,]+(?:\\.\\d+)?',
  kind: '[Bb]onus|[Dd]eduction|[Aa]dvance',
  method: 'cash|bank|card',
  role: 'owner|manager|cashier|staff|accountant',
  mode: 'gents|ladies|unisex|wellness|pets',
  items: 'items?',
  guest: '.+?',
  doc: '.+?',
  dayMon: '\\d{1,2} [A-Z][a-z]{2}',
  dayMonYear: '\\d{1,2} [A-Z][a-z]{2} \\d{4}|—',
  /** A booking's day and time in the salon's time zone, "Tue 15 Dec 2026 16:00" (Release 1: moving a booking). */
  dayTime: '[A-Z][a-z]{2} \\d{1,2} [A-Z][a-z]{2} \\d{4} \\d{2}:\\d{2}',
  /** A staff member's name, or "Anyone" for a booking with whoever is free. */
  staff: '.+?',
  /** Hours of Special Hours and breaks: "20:00–02:00, 14:00–16:00". */
  ranges: '\\d{2}:\\d{2}–\\d{2}:\\d{2}(?:, \\d{2}:\\d{2}–\\d{2}:\\d{2})*',
  /** A break's kind as the server writes it ("friday prayer"), or its own name. */
  breakName: '.+?',
  isoDate: '\\d{4}-\\d{2}-\\d{2}',
  period: '\\d{4}-\\d{2}',
  channel: 'WhatsApp|email',
  ending: 'free period|pilot',
  /** Staff leave (Release 2): a type's name, the starters in English ("Annual"), or as the owner typed it. */
  leaveType: '.+?',
  /** Whole or half days: "30", "2.5", "-1". */
  days: '-?\\d+(?:\\.\\d+)?',
  half: 'morning|afternoon',
  pay: 'half pay|no pay|full pay',
} as const;
export type ValueType = keyof typeof VALUE_TYPES;

const BY = { by: ' — recorded by {by}' };
const FOR = { for: ' for {person}' };

const LEAVE = '{type:leaveType}, {from:isoDate} to {to:isoDate}';
const HALF = { half: ' ({half:half})' };
const CHECKED = { checked: ' · tax checked with the accountant' };
const REASON = { reason: ': {reason}' };
const PAY = { pay: ' — {pay:pay}' };

export const ACTIVITY_RULES: readonly ActivityRule[] = [
  // Release 7: booking rules, requests, add-ons, prices by person and the waitlist.
  { key: 'bookingRules', en: 'Changed the booking rules' },
  { key: 'flagBlocked', en: 'Blocked from online booking: {name} ({reason})' },
  { key: 'flagDeposit', en: 'Deposit required: {name} ({reason})' },
  { key: 'flagUnblocked', en: 'No longer blocked from online booking: {name}' },
  { key: 'flagNoDeposit', en: 'Deposit no longer required: {name}' },
  { key: 'requestConfirmed', en: 'Confirmed the booking request of {customer:guest}{reason?}', parts: REASON },
  { key: 'requestDeclined', en: 'Declined the booking request of {customer:guest}{reason?}', parts: REASON },
  { key: 'requestTimedOut', en: 'Booking request not answered in time: {customer:guest}' },
  { key: 'addOnsChanged', en: 'Changed the add-ons of {name}' },
  { key: 'staffPricesChanged', en: 'Changed the prices by person of {name}' },
  { key: 'freeTimeChanged', en: 'Changed the free time inside {name}' },
  { key: 'waitlistJoined', en: 'Joined the waitlist online: {name}' },
  { key: 'waitlistAdded', en: 'Added {name} to the waitlist' },
  { key: 'waitlistOffered', en: 'Offered a time to {name} from the waitlist' },
  { key: 'waitlistTakenOff', en: 'Took {name} off the waitlist' },
  // Pet Grooming (Release 6): the customer's name, never the pet's.
  { key: 'petSettings', en: 'Changed the pet settings' },
  { key: 'petSizePrices', en: 'Changed the size prices of {name}' },
  { key: 'petStarter', en: 'Added the pet starter services' },
  { key: 'petAdded', en: 'Added a pet for {name}' },
  { key: 'petEdited', en: 'Edited a pet of {name}' },
  { key: 'petGone', en: 'Marked a pet as no longer with us: {name}' },
  { key: 'petBack', en: 'Brought back a pet of {name}' },
  { key: 'vaccinationAdded', en: 'Added a vaccination: {name}, until {day:dayMonYear}' },
  { key: 'vaccinationRemoved', en: 'Removed a vaccination: {name}' },
  { key: 'petLetIn', en: 'Let a pet in without a valid vaccination: {reason}' },
  { key: 'petSizeKept', en: "Changed a pet's size at check-in, price kept" },
  { key: 'petSize', en: "Changed a pet's size at check-in" },
  { key: 'petNotReady', en: 'Not ready for pick-up yet: {customer:guest}' },
  { key: 'petReady', en: 'Ready for pick-up: {customer:guest}' },
  { key: 'petPickBack', en: 'Pick-up taken back: {customer:guest}' },
  { key: 'petPicked', en: 'Picked up: {customer:guest}' },
  // Release 6B: bather and groomer, Pets Due and the report card.
  { key: 'groomStarted', en: 'Started the groom of {pet}: {name}' },
  { key: 'bathFinished', en: 'Bath finished: {pet}' },
  { key: 'pairChanged', en: 'Changed who does {pet}: {from:staff} → {to:staff}' },
  { key: 'visitPerson', en: 'Changed who does the home visit for {customer:guest} to {to:staff}' },
  { key: 'batherShare', en: "Changed the bather's share of a service" },
  { key: 'tipPeople', en: 'Changed who has the tip of {receipt}' },
  { key: 'tipNamed', en: 'Gave the unnamed tip {amount:money} of {receipt} to {name}' },
  { key: 'tipMoved', en: 'Moved the tip {amount:money} of {receipt} from {from} to {name}' },
  { key: 'petsReminded', en: 'Reminded to book again: {name}' },
  { key: 'petsRemindedBack', en: 'Took back a rebooking reminder for {name}' },
  { key: 'noReminders', en: 'No reminders for {name}' },
  { key: 'remindersBack', en: 'Reminders allowed again for {name}' },
  { key: 'reportCard', en: 'Saved the report card for {customer:guest}' },
  { key: 'petsMoved', en: 'Moved all pets of {customer:guest} from {from:dayTime} to {to:dayTime} by {name}' },
  { key: 'guestsMoved', en: 'Moved all guests of {customer:guest} from {from:dayTime} to {to:dayTime} by {name}' },
  { key: 'guestsMovedOnline', en: 'All guests moved online by {customer:guest} from {from:dayTime} to {to:dayTime}' },
  { key: 'petsMovedOnline', en: 'All pets moved online by {customer:guest} from {from:dayTime} to {to:dayTime}' },
  // Bring Your Data (Release 5): counts only, never a name from the file.
  { key: 'importCustomers', en: 'Imported customers: {n}, from {rows} rows' },
  { key: 'importServices', en: 'Imported services: {n}, from {rows} rows' },
  { key: 'importBookings', en: 'Imported bookings: {n} and past visits: {visits}, from {rows} rows' },
  { key: 'teamCustomers', en: 'The Saloqo team imported customers: {n}, from {rows} rows' },
  { key: 'teamServices', en: 'The Saloqo team imported services: {n}, from {rows} rows' },
  { key: 'teamBookings', en: 'The Saloqo team imported bookings: {n} and past visits: {visits}, from {rows} rows' },
  // Opening balances (Release 5B), one for each file; the tick on the tax question is part of the sentence.
  { key: 'importStock', en: 'Imported stock: {n} products · {amount:money}, from {rows} rows{checked?}', parts: CHECKED },
  { key: 'importGiftCards', en: 'Imported gift cards: {n} · {amount:money}, from {rows} rows{checked?}', parts: CHECKED },
  { key: 'importPackages', en: 'Imported packages: {n} · {amount:money}, from {rows} rows{checked?}', parts: CHECKED },
  { key: 'balanceCardCancelled', en: 'Cancelled the gift card ending {ending4} · {value:money} left, {back:money} given back: {reason}' },
  { key: 'balancePackageCancelled', en: 'Cancelled package {name} of {customer} · {value:money} left, {back:money} given back: {reason}' },
  { key: 'importUndone', en: 'Undid an import; records in use that stayed: {n}' },
  { key: 'importFileGiven', en: 'Gave the Saloqo team a file to import' },
  { key: 'importFileBack', en: 'Took back a file given to the Saloqo team' },
  // Home Service (Release 4): never the address itself.
  { key: 'homeSettings', en: 'Updated Home Service settings' },
  { key: 'areaSaved', en: 'Saved service area {name}' },
  { key: 'areaDeleted', en: 'Deleted service area {name}' },
  { key: 'addressSaved', en: 'Saved an address of {name}' },
  { key: 'addressRemoved', en: 'Removed an address of {name}' },
  { key: 'homeAddressChanged', en: 'Changed the address of the home visit for {name:guest}' },
  { key: 'homeOnTheWay', en: 'On the way to {name:guest}' },
  { key: 'homeArrived', en: 'Arrived at {name:guest}' },
  { key: 'homeDone', en: 'Finished the visit at {name:guest}' },
  { key: 'cashHandedIn', en: 'Cash handed in by {name}: {amount:money}' },
  // Special Hours (22 Dec 2026): before the wider "Removed …" and "Break …" sentences.
  { key: 'branchDay', en: 'Day ends at {time:time}, time zone {zone}, from {date:dayMonYear}' },
  { key: 'usualHours', en: 'Updated the usual opening hours' },
  {
    key: 'specialClosed',
    en: 'Special Hours {from:dayMonYear}{to?}: closed{called?}',
    parts: { to: ' to {last:dayMonYear}', called: ' ({name})' },
  },
  {
    key: 'specialOpen',
    en: 'Special Hours {from:dayMonYear}{to?}: {hours:ranges}{called?}',
    parts: { to: ' to {last:dayMonYear}', called: ' ({name})' },
  },
  { key: 'specialRemoved', en: 'Removed Special Hours from {date:dayMonYear}{called?}', parts: { called: ' ({name})' } },
  { key: 'breakRemoved', en: 'Removed the break {break:breakName}' },
  { key: 'breakSaved', en: 'Break {break:breakName} {hours:ranges}{who?}', parts: { who: ' for {name}' } },

  // Packages, memberships and loyalty (Release 3, migrations 166 and 169). First, as "Cancelled {name}: {reason}" and
  // the plain edits would take them.
  // Prepaid clarity (23 Dec 2026, migration 189): gift cards are named by their last four letters only.
  { key: 'giftCardNewCode', en: 'Gave a gift card a new code, now ending {ending}: {reason}' },
  { key: 'giftCardExtended', en: 'Extended the gift card ending {ending} to {date:dayMonYear}: {reason}' },
  { key: 'giftCardNoEnd', en: 'Removed the end date of the gift card ending {ending}: {reason}' },
  { key: 'giftCardMonths', en: 'New gift cards last {count:count} months' },
  { key: 'giftCardsNeverEnd', en: 'New gift cards never end' },
  { key: 'packageCreated', en: 'Created package {name}' },
  { key: 'packageEdited', en: 'Edited package {name}' },
  { key: 'packageDeleted', en: 'Deleted package {name}' },
  { key: 'packageStopped', en: 'Stopped selling package {name}' },
  { key: 'membershipCreated', en: 'Created membership {name}' },
  { key: 'membershipEdited', en: 'Edited membership {name}' },
  { key: 'membershipDeleted', en: 'Deleted membership {name}' },
  { key: 'membershipStopped', en: 'Stopped selling membership {name}' },
  { key: 'loyaltyEdited', en: 'Edited loyalty settings' },
  { key: 'packageRefunded', en: 'Refunded {sessions:count} unused sessions of package {name} for {customer} · {amount:money}' },
  { key: 'packageExtended', en: 'Extended package {name} for {customer} to {date:dayMonYear}' },
  { key: 'packageUsersChanged', en: 'Changed who can use package {name} of {customer}' },
  { key: 'membershipCancelled', en: 'Cancelled membership {name} for {customer}: {reason}' },
  { key: 'stampsAdded', en: 'Added {n:count} stamps for {name}: {reason}' },
  { key: 'stampsTaken', en: 'Took away {n:count} stamps from {name}: {reason}' },
  { key: 'pointsAdded', en: 'Added {n:count} points for {name}: {reason}' },
  { key: 'pointsTaken', en: 'Took away {n:count} points from {name}: {reason}' },
  // A refund takes back the stamps or points its part earned; never below 0 (the owner, 17 Dec). The longer ones first.
  { key: 'stampsRefundedShort', en: 'Took back {n:count} of {due:count} stamps from {name} with refund {credit}: the rest were already used, balance now 0' },
  { key: 'pointsRefundedShort', en: 'Took back {n:count} of {due:count} points from {name} with refund {credit}: the rest were already used, balance now 0' },
  { key: 'stampsRefunded', en: 'Took back {n:count} stamps from {name} with refund {credit}' },
  { key: 'pointsRefunded', en: 'Took back {n:count} points from {name} with refund {credit}' },
  // A session or visit used by mistake, returned (owner or manager).
  { key: 'sessionReturned', en: 'Returned a session of package {name} to {customer}: {reason}' },
  { key: 'visitReturned', en: 'Returned a visit of membership {name} to {customer}: {reason}' },
  // Release 3.1 (migrations 172–174). "Started selling …" first, as "Started {name:guest}" would take it.
  { key: 'packageSellAgain', en: 'Started selling package {name} again' },
  { key: 'membershipSellAgain', en: 'Started selling membership {name} again' },
  { key: 'membershipPaused', en: 'Paused {membership} of {customer} until {date:dayMonYear}: {reason}' },
  { key: 'pointsGivenBack', en: 'Gave back {points:count} points used on sale {number}: {reason}' },
  { key: 'cardLinkNew', en: 'Made a new card link for {name} ({number})' },
  { key: 'serviceDeleted', en: 'Deleted service {name}' },
  // Staff leave (Release 2, migration 163). First, as "Cancelled {name}: {reason}" would take "Cancelled leave for …".
  { key: 'leaveTypeSaved', en: 'Saved leave type {type:leaveType}' },
  { key: 'leaveYearJoining', en: "Leave year starts on each person's joining date" },
  { key: 'leaveYearJanuary', en: 'Leave year starts on 1 January' },
  { key: 'leaveDaysStopped', en: 'Stopped counting {type:leaveType} days for {name}' },
  { key: 'leaveDaysSet', en: 'Set {type:leaveType} days per year for {name}: {days:days}' },
  { key: 'leaveDaysChanged', en: 'Changed {type:leaveType} days for {name} this leave year by {days:days}' },
  { key: 'leaveRequested', en: `Asked for leave: ${LEAVE}{half?}`, parts: HALF },
  { key: 'leaveAdded', en: `Added leave for {name}: ${LEAVE}{half?}{pay?}`, parts: { ...HALF, ...PAY } },
  { key: 'leaveApproved', en: `Approved leave for {name}: ${LEAVE}{half?}{pay?}`, parts: { ...HALF, ...PAY } },
  { key: 'leaveDeclined', en: `Declined leave for {name}: ${LEAVE}{half?}{pay?}`, parts: { ...HALF, ...PAY } },
  { key: 'leavePayChanged', en: `Changed leave pay for {name}: ${LEAVE} — {pay:pay}` },
  { key: 'leaveWithdrawn', en: `Withdrew a leave request: ${LEAVE}` },
  { key: 'leaveCancelled', en: `Cancelled leave for {name}: ${LEAVE}` },
  // Sales, refunds, customers, the queue
  { key: 'saleSaved', en: 'Saved sale #{number} · {amount:money}' },
  { key: 'saleRefunded', en: 'Refunded {amount:money} on sale #{number}: {reason}' },
  // Global tax (migration 145): receipt numbers (PC-000123) and credit notes (CN-PC-000004).
  { key: 'saleSavedReceipt', en: 'Saved sale {number} · {amount:money}' },
  { key: 'creditNoteIssued', en: 'Refunded {amount:money} on {receipt} ({credit}): {reason}' },
  { key: 'taxInvoiceIssued', en: 'Full tax invoice v{version:int} for {receipt}' },
  { key: 'taxSettingsUpdated', en: 'Updated tax and receipts' },
  { key: 'itemTaxUpdated', en: 'Updated the tax of {count:count} items' },
  { key: 'refundRequested', en: 'Asked for a refund of {amount:money} on sale #{number}: {reason}' },
  { key: 'refundRequestedReceipt', en: 'Asked for a refund of {amount:money} on sale {number}: {reason}' },
  { key: 'refundDeclined', en: 'Declined a refund request{note?}', parts: { note: ': {note}' } },
  { key: 'customerDeleted', en: "Deleted a customer's personal details: {reason}" },
  { key: 'customersMerged', en: 'Merged customer {from}{phone?} into {into}', parts: { phone: ' ({phone})' } },
  { key: 'walkInAdded', en: 'Added walk-in {name:guest}' },
  { key: 'bookedOnline', en: 'Booked online: {name}' },
  { key: 'booked', en: 'Booked {name:guest}' },
  { key: 'checkedIn', en: 'Checked in {name:guest}' },
  { key: 'serviceStarted', en: 'Started {name:guest}' },
  { key: 'noShow', en: 'Marked no-show {name:guest}' },
  // On a later day, with a reason (migration 242); before the one of the same day.
  { key: 'noShowUndoneLater', en: 'Undid no-show for {name:guest} ({at:dayTime}): {reason}' },
  { key: 'noShowUndone', en: 'Undid no-show for {name:guest}' },
  { key: 'completedNoBill', en: 'Completed without a bill: {name:guest} ({at:dayTime}): {reason}' },
  { key: 'cancelledOnline', en: 'Cancelled online by {name:guest}' },
  { key: 'movedOnline', en: 'Moved online by {customer:guest} from {from:dayTime} to {to:dayTime}' },
  {
    key: 'moved',
    en: 'Moved {customer:guest} from {from:dayTime} ({fromStaff:staff}) to {to:dayTime} ({toStaff:staff}) by {name}',
  },
  // A visit started by mistake (migration 239). Before the next one, which would take the whole sentence as a name.
  { key: 'visitPutBack', en: 'Put back {name:guest}, started {at:dayTime}' },
  { key: 'startedVisitCancelled', en: 'Cancelled the started visit of {name:guest} ({at:dayTime}): {reason}' },
  { key: 'appointmentCancelled', en: 'Cancelled {name:guest}: {reason}' },
  { key: 'salonCancelledLate', en: 'The salon cancelled {name:guest} and gave back {amount:money} it could have kept: {reason}' },
  { key: 'salonCancelled', en: 'The salon cancelled {name:guest}: {reason}' },

  // Cash and the drawer
  { key: 'drawerFromBank', en: 'Added {amount} cash to the drawer from the bank' },
  { key: 'drawerFromOwner', en: 'Added {amount} cash to the drawer from the owner' },
  { key: 'openingCash', en: 'Set opening cash' },
  {
    key: 'closeSubmitted',
    en: 'Submitted cash close {day:dayMon}: counted {counted:money}, expected {expected:money}, difference {difference:money}{first?}',
    // A big difference whose second count said something else (25 Dec 2026).
    parts: { first: ', first count {first:money}' },
  },
  { key: 'closeApproved', en: 'Approved cash close {day:dayMon} · difference {amount:money}' },
  { key: 'closeReturned', en: 'Sent cash close {day:dayMon} back: {reason}' },
  {
    key: 'depositBanked',
    en: 'Bank deposit {amount:money} from the {day:dayMon} close reached the bank on {banked:dayMon}{ref?}',
    parts: { ref: ' · {ref}' },
  },

  // Money out and the books
  { key: 'expenseRecorded', en: 'Expense {category} · {amount:money}' },
  { key: 'expenseReversed', en: 'Reversed expense {category} · {amount:money} — {reason}' },
  { key: 'expenseCategory', en: 'Expense category {name}' },
  { key: 'purchasePosted', en: 'Purchase {number} from {supplier} · {amount:money}' },
  { key: 'purchaseReversed', en: 'Reversed purchase {number} — {reason}' },
  { key: 'billPosted', en: 'Bill #{number} from {supplier} · {amount:money}' },
  { key: 'billReversed', en: 'Reversed bill #{number} — {reason}' },
  { key: 'supplierSaved', en: 'Supplier {name}' },
  { key: 'receiptAdded', en: 'Added a receipt photo' },
  { key: 'booksClosed', en: 'Closed the books for {month:period}' },
  { key: 'booksReopened', en: 'Reopened the books for {month:period}: {reason}' },

  // Stock and deliveries
  { key: 'stockAdjusted', en: 'Adjusted {item} by {qty} {unit}: {reason}' },
  { key: 'stockCounted', en: 'Counted {count:count} items, {changed:int} changed, value {amount:money}' },
  { key: 'openingStock', en: 'Counted opening stock' },
  { key: 'stockDifferenceFixed', en: 'Fixed the stock difference: {amount:money}' },
  { key: 'itemAdded', en: 'Added item {name}' },
  { key: 'itemUpdated', en: 'Updated item {name}' },
  {
    key: 'deliveryReceived',
    en: 'Delivery {number} received{from?}: {count:count} {items:items}, waiting for prices',
    parts: { from: ' from {supplier}' },
  },
  { key: 'deliveryPriced', en: 'Delivery {number} priced: {bill} · {amount:money}' },
  { key: 'deliveryCancelled', en: 'Delivery {number} cancelled: {reason}' },

  // Payroll
  { key: 'commissionPaid', en: 'Paid {month:period} commission {amount:money} to {name} by {method:method}' },
  { key: 'commissionUndone', en: 'Undid paid commission {month:period} {amount:money} for {name} — {reason}' },
  { key: 'payrollGenerated', en: 'Generated payroll {month:period}: net {amount:money}' },
  { key: 'payrollApprovedEarly', en: 'Approved payroll {month:period} before the month ended ({reason}): net {amount:money}' },
  { key: 'payrollApproved', en: 'Approved payroll {month:period}: net {amount:money}' },
  {
    key: 'salaryPaid',
    en: 'Paid {month:period} salary {amount:money} to {name} by {method:method}{on?}',
    parts: { on: ' on {date:isoDate}' },
  },
  { key: 'tipsPaid', en: 'Paid tips {amount:money} to {name}' },
  { key: 'supplierPaid', en: 'Paid {name} {amount:money}' },
  { key: 'adjustmentRecorded', en: '{kind:kind} {amount:money} for {name}{note?}', parts: { note: ': {note}' } },
  { key: 'adjustmentReversed', en: 'Reversed {kind:kind} {amount:money}: {reason}' },
  { key: 'wpsAdded', en: 'Added WPS transfer proof' },
  { key: 'wpsSent', en: 'Marked a WPS transfer as sent' },
  { key: 'wpsNotSent', en: 'Marked a WPS transfer as not sent' },
  { key: 'oldAllergyRemoved', en: 'Removed the old allergy note of {name}' },
  { key: 'nothingToAvoid', en: 'Nothing to avoid for {name}' },

  // Attendance
  {
    key: 'clockIn',
    en: '{name} clocked in at {time:time}{late?}{by?}',
    parts: { late: ' (late {minutes:minutes} min)', ...BY },
  },
  { key: 'clockOut', en: '{name} clocked out at {time:time}{by?}', parts: BY },
  { key: 'breakStart', en: '{name} started a break at {time:time}{by?}', parts: BY },
  { key: 'breakEnd', en: '{name} back from a break at {time:time} ({minutes:int} min){by?}', parts: BY },
  { key: 'resumed', en: '{name} back at work at {time:time} (had clocked out at {out:time}){by?}', parts: BY },
  { key: 'shiftClosed', en: '{name} did not clock out on {day:dayMon}: shift closed at {time:time}' },
  {
    key: 'missedClockOutFixed',
    en: "{name}'s missed clock-out on {day:dayMon} set to {time:time} by {by}{reason?}",
    parts: { reason: ': {reason}' },
  },
  { key: 'rosterUpdated', en: 'Updated the weekly roster of {name}' },

  // Staff and logins
  { key: 'staffAdded', en: 'Added staff {name}' },
  { key: 'staffUpdated', en: 'Updated staff {name}{salary?}', parts: { salary: ' (salary {from:money} → {to:money})' } },
  { key: 'staffRemoved', en: 'Removed {name} from the staff (no records)' },
  { key: 'staffArchived', en: 'Archived {name} (records kept; login off)' },
  { key: 'staffRestored', en: 'Brought {name} back to the staff' },
  { key: 'staffRecordsMerged', en: 'Merged the two records of {name} (Staff & payroll and Team & logins) into one' },
  { key: 'loginCreated', en: 'Created login {username} ({role:role}){for?}', parts: { for: ' for {name}' } },
  { key: 'loginTypeChanged', en: "Changed {name}'s login to {role:role}" },
  { key: 'passwordReset', en: 'Reset password for {name}' },
  { key: 'loginEnabled', en: 'Enabled login for {name}' },
  { key: 'loginDisabled', en: 'Disabled login for {name}' },
  { key: 'pinSet', en: 'Set a quick-switch PIN' },
  { key: 'pinLocked', en: "Manager approval: {name}'s PIN is locked (asked by {by})" },
  { key: 'profileUpdated', en: 'Updated their profile{name?}', parts: { name: ': name {from} → {to}' } },
  { key: 'loginDeleted', en: 'Deleted their own login' },
  { key: 'accountDeleted', en: 'The owner deleted their account; the salon is closed' },

  // The salon and its settings
  { key: 'salonSetUp', en: 'Set up {name}' },
  { key: 'salonRenamed', en: 'Renamed the salon: {from} → {to}' },
  { key: 'salonCodeChanged', en: 'Changed the salon code: {from} → {to}' },
  { key: 'customerPhonesCountryCode', en: 'Added the country code to {count:count} customer phone numbers' },
  { key: 'salonClosedByPlatform', en: 'Salon closed by the platform owner: {note}' },
  { key: 'ownerMessaged', en: 'The platform owner opened a message to the salon owner by {channel:channel}: the {what:ending} ends on {date:isoDate}' },
  // Console brief C3: from the salon's card, about nothing ending.
  { key: 'ownerMessagedGeneral', en: 'The platform owner opened a message to the salon owner by {channel:channel}' },
  // C4: a plan request answered from the console; C5: a closed salon reopened.
  { key: 'planRequestDeclined', en: 'Plan request declined by the platform owner: {message}' },
  { key: 'planRequestPilot', en: 'Plan request answered with a pilot until {date:isoDate}' },
  { key: 'planRequestFree', en: 'Plan request answered with free time until {date:isoDate}' },
  { key: 'salonReopened', en: 'Salon reopened by the platform owner: {reason}' },
  { key: 'branchAdded', en: 'Added the branch {name}' },
  { key: 'branchUpdated', en: 'Updated branch settings' },
  { key: 'modeSwitched', en: 'Switched salon type to {mode:mode}' },
  {
    key: 'countryChanged',
    en: 'Changed the country from {from} ({fromCurrency}, {fromZone}) to {to} ({toCurrency}, {toZone})',
  },
  { key: 'bookingOn', en: 'Online booking on: {slug}{was?}', parts: { was: ' (was {old})' } },
  { key: 'bookingOff', en: 'Online booking off{was?}', parts: { was: ' (was {old})' } },
  { key: 'coverOff', en: 'Took the cover photo off the booking page' },
  { key: 'coverOn', en: 'Put a cover photo on the booking page' },
  { key: 'instagramOff', en: 'Took Instagram off the booking page' },
  { key: 'instagramOn', en: 'Instagram on the booking page: @{handle}' },
  { key: 'googleReviewSaved', en: 'Google review link saved: {link}' },
  { key: 'googleReviewOff', en: 'Took the Google review link off' },
  { key: 'googleReviewLineOn', en: 'Turned on the Google review line on receipts' },
  { key: 'googleReviewLineOff', en: 'Turned off the Google review line on receipts' },
  { key: 'logoOff', en: 'Took the logo off receipts' },
  { key: 'logoOn', en: 'Put a logo on receipts' },
  { key: 'logoNew', en: 'Put a new salon logo' },
  { key: 'logoCropped', en: 'Cropped the salon logo again' },
  { key: 'roomAdded', en: 'Added the room {name}' },
  { key: 'roomStopped', en: 'Stopped using the room {name}' },
  { key: 'roomSaved', en: 'Room {name}' },
  { key: 'serviceSaved', en: 'Saved service {name}' },
  { key: 'controlChanged', en: 'Controls: {control} {from} → {to}' },
  { key: 'planAsked', en: 'Asked for the plan: {plan}, {count:count} month(s)' },
  { key: 'planRequested', en: 'Asked for the plan: {count:count} month(s)' },
  { key: 'pilotJoined', en: 'Joined the pilot with code {code}, free until {date:isoDate}' },
  { key: 'hygieneSigned', en: 'Signed the hygiene log: {done:int} of {total:int} done' },

  // Compliance records (after every other "Added …", since a record's name can be anything)
  { key: 'evidenceAdded', en: 'Added evidence for {doc:doc}' },
  { key: 'documentDeleted', en: 'Deleted {doc:doc}{for?} from the register{reason?}', parts: { ...FOR, reason: ': {reason}' } },
  { key: 'documentRestored', en: 'Put back {doc:doc}{for?}', parts: FOR },
  {
    key: 'documentEdited',
    en: 'Edited {doc:doc}{for?}{expiry?}',
    parts: { ...FOR, expiry: ': expires {from:dayMonYear} → {to:dayMonYear}' },
  },
  { key: 'documentRenewed', en: 'Renewed {doc:doc}{for?}{expires?}', parts: { ...FOR, expires: ', expires {date:dayMonYear}' } },
  { key: 'documentAdded', en: 'Added {doc:doc}{for?}{expires?}', parts: { ...FOR, expires: ', expires {date:dayMonYear}' } },
];
