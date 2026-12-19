# Release 3 plan: packages, memberships, loyalty

Brief: Arafath, 17 Dec 2026. Decisions agreed the same day (suggestions 1–11 with additions). Branch `release-3`.

**Live 17–20 Dec 2026** (Arafath's OK for all six go-live steps): migrations 165 to 170, main 11eee35, help assistant
version 27. Details in PENDING-FIXES.md under Done.
Screens say **Memberships** for customers' monthly plans: "Plan" stays the salon's own Saloqo plan.

## Order of work
1. Database and its tests (this plan).
2. Screens, after a second batch of new words is agreed in Arabic, Urdu and Hindi.
3. Full test run, screenshots (390 px and 320 px; English, Arabic, Urdu), one review page.
4. Live only with Arafath's OK: SQL shown, read-only compare, dry run, then apply and read back.

## Migrations
| No. | File | What |
|---|---|---|
| 165 | `release3_kinds` | New sale line kinds (package, membership, package_use, membership_use) on their own, as Postgres needs |
| 166 | `release3_catalog` | Packages, memberships, loyalty settings; branches; save / delete; activity log; account 2510 "Prepaid By Customers"; permissions |
| 167 | `release3_balances` | Customers' packages, memberships, stamps and points; what a customer can use at a branch today |
| 168 | `release3_sale` | `create_sale` and `refund_sale` with the new lines, rewards and loyalty; commission on sessions and visits |
| 169 | `release3_actions` | Package refund (as refunding a sale), extend, sharing; membership cancel; Return Session; stamps and points back with a refund; stamps and points by hand (PIN or reason, in Approvals); hourly expiry job |
| 170 | `release3_reports` | Sales counted once; Staff report services; VAT report base; merge, receipt link, private booking link, export, purge |

## The three things a salon sets up
**Package** (`packages`, `package_items`, `package_branches`): a name, one or more services each with a number of
sessions, a price, how many months it lasts (or no expiry), whether it can be shared, and its branches.

**Membership** (`memberships`, `membership_services`, `membership_branches`): a name, a monthly price, one benefit:
- *Visits*: N visits a month, each one of the listed services;
- *Unlimited*: any number of visits of the listed services, with a **value per visit** for commission;
- *% Off*: a percentage off the listed services (or all services);

plus grace days (default 3), carry over unused visits (default off), and its branches.

**Loyalty** (`loyalty_settings`, one row per salon, `loyalty_branches`): off, stamp card, points or both.
- Stamp card: the services that count, stamps needed, the reward (a free service or a % off one counted service), and
  months before a stamp expires (default 12).
- Points: points per 1 of the salon's currency, the reward (for example 100 points = AED 10 off), the minimum to use,
  and months without a visit before points expire.
- "Commission On Free Rewards": None (default) or Normal Price.

**All Branches** is a switch: on, it covers every branch, including ones added later; off, the picked branches only.

**Edit** any time; customers who bought keep what they bought (their sessions, price, expiry and terms are copied at
the sale). Loyalty rule changes apply from now; stamps and points already earned stay.
**Delete**: never sold or used → removed completely. Sold → stops selling and is hidden; customers' balances keep
working. Every create, edit and delete is in the activity log.

## What customers hold
- `customer_packages` + `customer_package_items` (sessions bought and used per service, each part's value) +
  `customer_package_users` (who else may use a shared package).
- `customer_memberships` + `membership_periods` (one per month paid: dates, visits allowed and used).
- `loyalty_entries`: every stamp and point earned, used, added by hand, moved by a merge or expired.

## Rules, with the money
**Package sold** (line kind `package`, a customer required):
- Tax once, now. The price (after any sale discount) is split over its services by their normal price × sessions; the
  parts add up exactly to the price, the rounding on the last part; each part is taxed in its service's tax category.
- Journal: tax to VAT payable; the rest to **2510 Prepaid By Customers** (a liability), not to income.
- The money is in that day's Sales and cash closing, like any sale.
- Valid until: the day before the same date N months later (31 Jan + 1 month: 28 Feb, the month's last day).

**Session used** (line kind `package_use`, shown "From Package"):
- No tax, no takings. Exact shares (Arafath, 17 Dec): after k of N sessions, exactly k/N of the part's value has gone
  (rounded down to the fil), so session n is worth ⌊value × n ÷ N⌋ − ⌊value × (n−1) ÷ N⌋ (an AED 380.95 part of 10:
  38.09 or 38.10). The last session, refund or expiry takes whatever remains, so the part ends at exactly 0.
- Journal on the sale: Dr Prepaid By Customers, Cr Service revenue, the session's value.
- Commission to the stylist who did it: their rate × the session's value. A visit paid only with sessions has a 0
  receipt with "Blow-Dry · From Package · 6 left"; it is a visit and a service done, not sales.
- Shared package: anyone on its list may use it; the receipt says who used it. Changing the list (Arafath, 17 Dec):
  owner or manager with a reason, the front desk with a manager's or the owner's PIN, as stamps by hand; in Approvals
  and the activity log.

**Package ends unused**: the hourly job moves what is left from Prepaid By Customers to Service revenue on the day
after it ends; nothing is refunded. The owner can extend it before or after (activity log); extending one that has
ended brings its sessions back and moves their value back to Prepaid By Customers. A package with no expiry has
nothing to extend.

**Package refund**: unused sessions at their exact share of what was paid (8 of 10 sessions of AED 400: exactly
AED 320.00), with a credit note (CN-…) at the sale's tax rates; the tax is the share of the price less the share of
the value, so VAT kept + VAT refunded = the VAT charged. Dr Prepaid By Customers (value) and VAT payable (tax), Cr cash
/ card / wallet. Who may: as refunding a sale (owner; manager with a reason, a second person's PIN on a sale they rang
up or served; front desk with a manager's or the owner's PIN), in Approvals. The normal Refund can refund a sale with
a package only whole and only while no session was used (as gift cards today).

**Return Session** (Arafath, 17 Dec): a session or membership visit used by mistake goes back; owner or manager, with
a reason, in the activity log. A session: back on its package (a used-up package is active again), the last session's
share back from Service revenue to Prepaid By Customers (Dr Service revenue, Cr Prepaid By Customers), so the next one
used takes it again. A visit: back on its month. The line stays on the receipt but is no longer a service done (Home,
Staff report), and its commission comes off the month it was returned in, as a refund's does. Once per line.

**Membership paid** (line kind `membership`, a customer required): tax now, as packages (split over its services);
the money is income now (Service revenue) and in that day's Sales and cash closing. The first payment starts it; each
next payment adds a month from the due date, keeping the start day (as Saloqo plan end dates). A payment more than a
month after the due date starts a new month that day.
- Due date shown, with a WhatsApp reminder button ("Your membership renews on 1 Jan").
- After the due date + grace days, unpaid: **Paused**, no benefits until paid. In the grace days, visits left from the
  last paid month can still be used.
- Visits: unused visits end with the month, unless carry over is on (then up to one month's visits carry once).
- Cancel any time (owner or manager): it stops renewing; no refund for the current month unless one is chosen
  ("Refund This Month", a credit note), which follows the rule for refunding a sale.

**Membership visit** (line kind `membership_use`): no tax, no takings, no journal. Commission: Visits = the month's
value (paid less tax) ÷ visits a month; Unlimited = the value per visit set by the owner (hint: paid on every visit).
**% Off**: the discount sits on that line only; tax on the lower amount; commission on what was paid.

**Loyalty**:
- Points: earned on what the customer pays, after discounts, tax included, without the tip and without gift cards
  bought; paying with a gift card earns points. Package and membership payments earn points; sessions and visits used
  never do. Whole points (rounded down).
- Stamps: one per counted service paid for at the till (not free, not from a package or membership). Package and
  membership payments earn points, not stamps (Arafath, 17 Dec: a package's stamps up front would give a free reward
  on top of its discount, and could be kept after refunding the unused sessions).
- A reward is a discount on its line only (stamp reward: one counted service free or % off; points: an amount off the
  bill's paid lines, spread by amount). Tax on the lower amount; never the discount PIN; named on the receipt.
- Free reward line: no commission, or the normal price's commission if the salon chose Normal Price.
- Stamps expire 12 months after earning (oldest used first); points expire when the customer has had no visit for the
  set months. Both are worked out each time, so a late job never gives old points back.
- Adding or taking away by hand: front desk with a manager's or the owner's PIN; manager or owner with a reason. All
  logged, and in Approvals.
- Back with a refund (Arafath, 17 Dec): points: the sale keeps the share of what it earned that matches the money it
  kept (without the tip), rounded down, as when earned. Stamps: refunded money comes off the services that earn no
  stamp first; the sale keeps one stamp for each counted service the money kept still fully covers, cheapest first (a
  haircut and a beard trim, the beard trim refunded: 1 stamp kept; the haircut refunded: 0; a haircut and a dearer hair
  colour, the colour refunded: 1). Each refund takes back the rest not yet taken. A whole refund takes all. Never below
  0: if the customer has used them, the balance goes to 0 and the activity log says how many were due and how many
  came back. Rewards already given stay given. The same for refunds of unused sessions and of a membership month.
- Before a refund is approved, the refund screen says what it would take back that the customer has already used
  ("Points from this sale were already used, worth AED 6.00"), so the person approving sees it.

**Sales counted once**: Sales = total − tip − the part paid with a gift card (the card's money was counted when it was
sold). Using a session or a membership visit adds nothing. Same rule on Home, Monthly, Staff, digests and Control.

**Staff report**: services done = price-list services + typed lines with a stylist + sessions and visits used.

**Where balances show**: customer page; checkout ("Use Package (7 left)", "Free Haircut Ready!", points); WhatsApp
receipt and receipt link (frozen on the sale: "7 sessions left, valid until 31 Mar", "6 of 10 stamps"); the private
booking link (live). Never on the salon's public booking page.

**Also fixed**: merging customers moves gift cards, packages, memberships, stamps and points; the books name "Gift
cards sold", "VAT recoverable" and "Prepaid By Customers" in every language.

## Tests (database)
`121_release3_prepaid`: one salon walked through setting up, packages (the worked figures), memberships, loyalty,
Sales counted once, the Staff report's services count (typed lines with and without a stylist), the VAT report,
merging customers and the private link's balances, and a guard that no link table gives the web layer a second path
between two tables already joined directly (the first loyalty branch list did, and broke "a salon with its branches"
reads in two browser tests; the loyalty lists are now keyed by service or branch, and package sharers by their own id);
plus the existing tests kept green (access list 25, roles 69, export count 111). The browser Staff report test now
expects 2 services for the stylist's two typed lines.
