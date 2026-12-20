# Release 3.1 plan: packages, memberships, loyalty and services made professional; customer numbers and cards

Brief: Arafath, 20 Dec 2026 (parts A–G, then part H), with his answers the same day. Branch `release-3-1` (from main
11eee35). One review page with screenshots (390 and 320 px; English, Arabic, Urdu; both looks), new words through a
word check in all 7 languages, full test run, nothing live without Arafath's OK for each step. No paid services.
Item 13 (a floating help button) is dropped: it is Vercel's own toolbar, seen only by people signed in to Vercel.

## Order of work
1. Plan and word check 5 (this file; the words in `SALOQO_WORD_LIST.md`). Agreed with changes on 20 Dec.
2. Database and its tests (migrations 171–174, `122_release31.test.sql`). Agreed as planned on 20 Dec: it goes live on
   the same day as the screens, with Arafath's OK for each step. Word check 6 (count forms) agreed on 20 Dec.
   Migration 175 (customer numbers on stylists' rows, `123_release31_numbers.test.sql`) approved on 20 Dec; its SQL
   is shown with the others before go-live.
3. Screens, website calculator, then the full test run, screenshots and the review page. (In progress.)
4. Live only with Arafath's OK for each step: SQL shown, read-only compare, dry runs, apply, read back; then the
   website, then the help assistant again (its menu words now include Gift Cards), after its size check.

## Migrations (as written)
- **171 `release31_kinds`**: a new kind of sale line, `joining_fee`, on its own (a new enum value can't be used in the
  transaction that adds it, as with 165). Goes live alone, first.
- **172 `release31_customers`** (part H, 27–29):
  - `customers.number int`, unique per salon (`customer_counters` gives the next one on every insert, however the
    customer is added); existing customers numbered in the order they were added, merged and deleted ones too, so a
    number is never given again. `customer_no(n)` shows it as `C-0042` (four digits at least, `C-10000` after 9,999),
    the same in every language. A merged customer keeps its row and number and points at the one kept, so
    `customer_by_number` finds her by either number.
  - `customers_with_phone(phone, except)`: who already has this phone (the same-phone warning).
  - `customer_cards (customer_id, token, created_at, replaced_at)`: `customer_card(branch, customer, new)` gives the
    private link (a long random code, as receipt links); "New Card Link" replaces it and the old one stops working.
    `card_customer(token)` gives the customer to signed-in staff of the same salon (their camera opens her profile).
- **173 `release31_catalog`** (parts B, D, F, H 29–32):
  - Packages and memberships: Stopped Selling can be sold again (`sell_again_package`, `sell_again_membership`);
    `prepaid_counts()` gives each one's active and sold numbers.
  - Loyalty points in the salon's own numbers: `points_earn` for every `points_earn_minor` ("Earn 200 points for
    every QAR 200"), whole numbers only; `points_per_unit` kept, filled from the pair; the live salon's rule unchanged.
  - Services: `delete_service` for a service never sold, booked or used in a package, membership or recipe; otherwise
    Archive (choice 6). `earns_stamps` on `save_service`. `businesses.services_checked_at` and
    `mark_services_checked()` for "Check Your Services".
  - `customer_member_status(ids)`: each customer's membership state for the Member badge.
  - Membership rules on the plan, all optional: `terms`, `daily_limit`, `joining_fee_minor`, `min_months`,
    `max_pause_days`, copied onto the customer's membership when sold. `membership_pauses` and `pause_membership`
    (owner or manager; due date and grace move by the same days; yearly cap; logged), `membership_held_until`,
    `membership_pause_days`; `set_membership_notes`. Cancelling before the minimum months: owner only, with a reason.
  - `public_card(token)` (no sign-in): what the card shows, in the salon's language; `customer_gift_balance`.
- **174 `release31_sale`** (parts E, H): `create_sale` and `refund_sale` (migration 168's) with only these changes:
  the joining fee line with the first month (taxed like the month, no commission, income when paid, earns points:
  choice 4); a package or new membership needs a customer with a phone (`phone_required`); a paused membership can't
  be used (`membership_held`); an Unlimited plan's visits a day (`daily_limit`); points from the whole-number rule;
  Give Back Points Used (choice 9, `already_given_back`, `no_points_used`); the receipt carries each membership's
  terms and the customer's number.
- **175 `release31_stylist_numbers`** (part H 27, approved by Arafath 20 Dec): `customer_numbers(branch, ids)` gives
  the number of each customer on screen, and nothing else, to everyone who may see customers (owner, manager, front
  desk, a stylist for their own clients; not the accountant), like the Member badge. Stylists can't read the customer
  book, so their queue, calendar, visit panel, My Clients and customer search rows now show the number too.

## Screens (after word check 5)
- **A** More → new group "Customers & Loyalty" after Business (Packages, Memberships, Loyalty, Gift Cards), in the
  phone menu and the computer side menu. Home: a one-time card "New: Packages, Memberships And Loyalty" (Set Up / Not
  Now), for the owner, closed on that device for good.
- **Gift Cards page** (`/gift-cards`): search by code, customer or phone; Active / Used Up tabs; each card's uses with receipt links;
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
  phone warning (Open Profile / Save Anyway); phone required to sell a package or membership; the card page
  (`saloqo.com/card/<code>`: private link + QR, New Card Link, Send Card On WhatsApp, printable 85.6 × 54 mm PDF front and back, Add To Home Screen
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
