# Release 3.1 plan: packages, memberships, loyalty and services made professional; customer numbers and cards

Brief: Arafath, 20 Dec 2026 (parts A–G, then part H), with his answers the same day. Branch `release-3-1` (from main
11eee35). One review page with screenshots (390 and 320 px; English, Arabic, Urdu; both looks), new words through a
word check in all 7 languages, full test run, nothing live without Arafath's OK for each step. No paid services.
Item 13 (a floating help button) is dropped: it is Vercel's own toolbar, seen only by people signed in to Vercel.

## Order of work
1. Plan and word check 5 (this file; the words in `SALOQO_WORD_LIST.md`). Screens wait for the words.
2. Database and its tests (migrations 171–174), while the words are checked.
3. Screens, website calculator, then the full test run, screenshots and the review page.
4. Live only with Arafath's OK for each step: SQL shown, read-only compare, dry runs, apply, read back.

## Migrations
- **171 `release31_kinds`**: a new kind of sale line, `joining_fee`, on its own (a new enum value can't be used in the
  transaction that adds it, as with 165). Goes live alone, first.
- **172 `release31_customers`** (part H, 27–30):
  - `customers.number int`, unique per salon, given on insert from `businesses.next_customer_number`; existing
    customers numbered by `created_at` then `id`. Shown as `C-0042` (four digits at least, `C-10000` after 9,999),
    the same in every language, like sale numbers. Never reused.
  - `customer_numbers_merged (business_id, number, customer_id)`: a merged customer's number points to the kept one;
    `merge_customers` writes it; search by number finds either.
  - `customer_cards (customer_id, token, created_at, replaced_at)`: a private link with a long random code; "New Card
    Link" replaces it (the old one stops working). `public_card(token)` (no sign-in) returns what the card shows;
    `card_customer(token)` returns the customer for signed-in staff of the same salon (their camera opens her profile).
  - `create_sale` refuses a package or membership sold to a customer with no phone (`phone_required`).
  - `customer_member_status(ids)`: each customer's membership state for the Member badge (lists, queue, bookings).
- **173 `release31_memberships`** (part H, 31–32), all optional on the plan:
  - `terms text`; `daily_limit int` (Unlimited only, default 1); `joining_fee_minor bigint`; `min_months int`;
    `max_pause_days int` (a year). Copied onto the customer's membership when sold, like the other terms.
  - Joining fee: a `joining_fee` line with the first month, taxed like the membership's month (the country's tax
    rules), income when paid, earns points like any payment, no commission (it is not a service), in that day's cash.
  - Daily limit: checkout refuses a second visit the same business day with a clear message (`daily_limit`).
  - Minimum months: cancelling earlier shows the months left; only the owner may then cancel, with a reason.
  - Pause: `membership_pauses (customer_membership_id, starts_on, days, reason, created_by)`; `pause_membership` for
    the owner or a manager; the due date moves by the same days; the year's total is capped by `max_pause_days`;
    no visits while paused; logged. Shown as "Paused Until …".
  - `customer_memberships.notes`; the months paid (periods with their sale and receipt link), who sold it and where.
- **174 `release31_catalog`** (parts B, D, E, F):
  - Packages and memberships: Stopped Selling (today's `deleted` status) can be opened and sold again
    (`sell_again_package`, `sell_again_membership`); `prepaid_counts()` gives each one's active and sold numbers.
  - Loyalty points in the salon's own words: `points_earn int` + `points_earn_minor bigint` ("Earn 200 points for
    every QAR 200"), replacing `points_per_unit` (kept, filled from the new pair, read by nothing new). The live
    salon's settings carry over unchanged. Whole numbers only.
  - Refund: "Give Back Points Used (100)", default off, logged (`loyalty_entries` reason `given_back`), once per sale:
    the points the sale used, in proportion to the money refunded, rounded down (a full refund gives back all,
    half the money half), the same way points are taken back.
  - Services: `delete_service` removes a service never sold, booked or used in a package, membership or recipe;
    otherwise it can only be archived (Restore in Archived, as today). `save_service` takes `earns_stamps`, kept in
    step with the Loyalty page's list. `businesses.services_checked_at`: "Check Your Services" is done once a
    service is changed, added or removed, or the starter-services note is closed with Got It.
  - Receipts: `public_receipt` and the receipt copies carry the customer number and each reward's name.

## Screens (after word check 5)
- **A** More → new group "Customers & Loyalty" after Business (Packages, Memberships, Loyalty, Gift Cards), in the
  phone menu and the computer side menu. Home: a one-time card "New: Packages, Memberships And Loyalty" (Set Up / Not
  Now), for the owner, closed on that device for good.
- **Gift Cards page**: search by code, customer or phone; Active / Used Up tabs; each card's uses with receipt links;
  Sell Gift Card opens Quick Sale's gift card item. A customer's gift card balance on her profile and card.
- **B** Packages and Memberships lists like Services: "+ New" in the header; Active / Stopped Selling tabs; cards
  with what's included, price, validity, branches, active and sold counts; Edit, Delete and "⋯" (Duplicate); empty
  states with an example and a big button.
- **C** Forms in the order Name → Services → Price → Validity → Branches → Sharing; one service picker everywhere
  (search, categories with Select All, chosen services on top with steppers); a live summary card; validity buttons
  1, 3, 6, 12 months, Custom, No Expiry; Cancel and Save fixed at the bottom with the reason Save is off; the delete
  sheet titled "Delete Package" with text that fits who holds it now.
- **D** Loyalty: a line under each type, a preview (stamp circles; a points example), the points rule in the salon's
  own numbers with a live example line, "The next counted service is free (up to its normal price)", sticky Save.
  Number fields refuse what they can't take and say why; they never change it.
- **E** Quick Sale tab "Packages & Memberships"; customer page Sell Package / Sell Membership next to Book and New
  Sale, progress bars ("9 of 10 left"), status badges, History collapsed; Return Session on the sale page as a clear
  button (not small text), for each package session or membership visit on the sale;
  checkout for a basket of only packages or memberships hides Tip and Guest Name and says "Sold By"; the note under
  the total follows the payment method; rewards named on the sale page and receipts; refund "Give Back Points Used".
- **F** Services: the starter-services note with Got It; Delete or Archive; Earns Stamps on the service form.
- **G** Website calculator: one row per branch (2–10), each with its price, and the total; the label says "staff who
  sign in", with the line "The owner and the accountant count at the first branch. Staff who don't sign in are free."
- **H** Customer number on the profile, list, every customer search, receipts and the card; search by number; the
  Customers list shows each customer's number and phone on every row (two "Fatima Ali" no longer look the same); same-
  phone warning (Open Profile / Save Anyway); phone required to sell a package or membership; the card page (private
  link + QR, New Card Link, Send Card On WhatsApp, printable 85.6 × 54 mm PDF front and back, Add To Home Screen
  hint, right to left in Arabic and Urdu); the Member badge in its status colour everywhere the name appears;
  membership rules on the plan form; pause; the member's details under the membership.

## Choices made where the brief is silent (in DECISIONS.md; Arafath can change any)
1. Customer numbers are per salon (not per branch) and the same in every language: `C-0042`.
2. "Open Profile", not "Open Her Profile": barbershops' customers are men.
3. A travel pause shows "Paused Until 10 Jan" in grey; "Paused" in red stays for a membership not paid after its grace
   days (the badge colours Arafath gave: green Active, amber Due Soon, orange Grace, red Paused).
4. The joining fee earns no commission; it is taxed like the membership's month.
5. Before the minimum months, only the owner can cancel (with a reason); after it, the same as today.
6. A service in a package, membership or recipe counts as used: archive it, or take it out of them first.
7. The Home card shows to the owner until a package, membership or loyalty is set up, or Not Now is tapped.
8. The Duplicate action opens the form filled in as "Name (Copy)"; nothing is saved until Save.
9. "Give Back Points Used" gives back the sale's points in proportion to the money refunded, rounded down, once per
   sale, default off, logged (Arafath changed this choice on 20 Dec).
Choices 1–8 agreed by Arafath on 20 Dec; word check 5 agreed with changes the same day.

## Tests
- Database (pgTAP, new `122_release31.test.sql`): numbers (backfill order, never reused, merge alias, search),
  card links (replace, public read, staff-only profile), phone required, member status, joining fee (tax, cash
  closing, points, no commission), daily limit, minimum months, pause (dates, yearly cap, no visits while paused,
  due date and grace moved), sell again, counts, points rule (carry-over, whole numbers, live example), give back
  points (once, logged), delete or archive service, earns stamps, Check Your Services.
- App (jest): number format, same-phone lookup, summary card maths, points example, calculator per branch.
- Browser (Playwright): the new screens in both looks, plus the screenshot spec for the review page.
