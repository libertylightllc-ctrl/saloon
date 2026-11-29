# Privacy: what Saloqo does, and what is still missing

Still-open console brief of 29 Nov 2026, Part 3.5. Written 30 Nov 2026.

**This is not legal advice.** It is a working list made from the app as it is built and from public summaries of each
law. Laws and their rules change; some of the rules below are new or not yet in force. Before relying on any of it,
check with a lawyer who practises in that country.

## Who is responsible for what

- **The salon** decides why it records its customers' and staff's details. Under these laws it is the *controller*
  (in India: the *data fiduciary*).
- **Saloqo** stores and works on that data for the salon. It is the salon's *processor*. The terms already include the
  processing terms (Terms → "Your customers' and staff's data").
- **Saloqo is the controller** for its own customers' data: owner accounts, sign-ins, plan payments, invoices, support
  conversations and emails to owners.

## What Saloqo does now (after Part 3)

| Need | What the app does |
|---|---|
| Copy of a salon's data | The owner: Settings → Backup & recovery (ZIP). The console: the salon's page → Data requests → Export all data. Both are written in Changes. |
| Copy of one person's data | The console: the salon's page → find the customer or staff member → Export. |
| Deleting one person's data | The console: Delete, with DELETE typed. Their name, phone, notes and documents go, and a staff member's login stops working. Sales, bookings and pay stay in the books under "Deleted customer" / "Former staff member". |
| Deleting a closed salon | On request, or automatically after the retention period (12 months after closing by default; Settings → Data). The owner is emailed 30 days before. Everything goes, including stored files and staff logins. Saloqo's own payment records and invoices stay, under the salon's code. |
| Deleting an owner account | Profile → Delete account. Also accounts with no salon, after a warning email (Console → Accounts). |
| Proof of agreement | Every acceptance of the terms, and every WhatsApp or marketing yes or no, is a record with its time. It is never changed. New terms are accepted again at the next sign-in. |
| Where the data is | Seoul, South Korea (Supabase, region ap-northeast-2). Shown in Console → Settings → Data. |
| Security | Encrypted connections. Each salon's rows are kept apart by the database itself (row-level security). Each role sees only what its job needs. Console actions are checked on the server and logged in Changes. |
| Breach promise to salons | The terms say salons are told within 48 hours of Saloqo learning of a breach. |

## Gaps that apply under every law

Most urgent first.

1. **Health details in customer notes.** Notes such as "allergic to ammonia" are health data. Every law here treats
   health data as sensitive (GDPR article 9, UAE "sensitive data", Saudi "sensitive data", Qatar "special nature",
   India via its general rules). *To do:* tell owners in the notes field to record only what the service needs, and
   with the customer's agreement. Better: a separate "allergies" field with a tick for "the customer agreed", recorded
   with its time.
2. **No written breach plan.** The terms promise salons 48 hours. GDPR, Saudi and Qatar give the authority 72 hours.
   *To do:* one page saying who decides, where the 72-hour clock starts, and who tells the salons, the authorities and
   the people affected. Include a ready-made email to salons in the 7 languages.
3. **Backups keep deleted data for a while.** Supabase backups still hold deleted rows until they roll off (the period
   depends on the Supabase plan). *To do:* check the plan's backup period and state it in the privacy policy ("deleted
   data leaves our backups within N days").
4. **A closed salon's books are deleted after 12 months, but salons may have to keep them longer.** UAE tax law, for
   example, expects records to be kept for 5 years. *To do:* say in the retention warning email that the owner should
   export a copy for their tax records. Or keep the books (not the customers) for longer. Owner's decision.
5. **No record of processing.** GDPR article 30 asks for a list of what is processed, why, for how long, by whom and
   where. The others expect the same in practice. *To do:* write it once, from this file and the privacy policy's
   provider list.
6. **Salons cannot answer a person's request themselves.** Today the owner has to ask Saloqo to export or delete one
   customer. *To do:* add "Export this customer" and "Delete personal data" to the customer's card for owners, using
   the same server functions as the console.
7. **Customer consent for WhatsApp receipts has no time.** `customers.marketing_opt_in` says yes or no, but not when or
   how it was given. *To do:* keep the time it was ticked, the same way the owners' consents are kept now.
8. **Logs have no retention period.** Error logs are deleted after 90 days. Sign-in history and the salon's own change
   history are kept as long as the salon exists. *To do:* choose a period for sign-in history (for example 12 months)
   and add a nightly clean-up.
9. **Marketing emails.** Owners' yes or no is now recorded, but nothing sends marketing yet. *Before the first
   campaign:* send only to owners whose latest record is yes, add an unsubscribe link that writes a "no" record, and
   keep marketing separate from service emails.
10. **A 30-day target for requests.** GDPR allows one month and Saudi 30 days. *To do:* write down that Saloqo answers
    any request (copy, correction, deletion) within 30 days, and track each one in Changes, as the console already
    does.

## Law by law

### EU GDPR and UK GDPR

- **Applies when:** a salon in the EU or UK uses Saloqo. The app is offered in Spanish, French and Portuguese, which
  points to the EU.
- **In place:** processing terms (article 28), a lawful basis named in the privacy policy, people's rights covered by
  the console tools, consent records, and data kept in South Korea. The EU has an adequacy decision for South Korea
  (2021) and the UK has a data bridge (2022), so storing EU and UK data there does not need extra transfer papers.
  Check that every other provider (email, website, card payments) has transfer terms in place.
- **Gaps:**
  - A **representative** in the EU and in the UK (article 27). This is needed once Saloqo serves EU or UK salons
    without an office there.
  - The 72-hour breach notice to the regulator (article 33), and the breach plan above.
  - A **data protection impact assessment** is probably not required, but write a short one because of the health
    notes.
  - Cookie consent on the website if it uses any analytics or advertising cookies. *To do:* check.

### UAE PDPL (Federal Decree-Law No. 45 of 2021)

- **Applies when:** a salon in the UAE (outside DIFC and ADGM, which have their own laws), or Saloqo itself, as a UAE
  company.
- **Status:** the law is in force, but its detailed rules (executive regulations) were still not published as of
  mid-2026. In June 2026 a new Federal Authority for Artificial Intelligence and Data was announced, which is expected
  to take this over. Expect the details to arrive, and recheck then.
- **In place:** consent records, people's rights, security, and retention.
- **Gaps:**
  - **Transfers outside the UAE** (data in South Korea). The law allows them to countries with adequate protection, or
    with safeguards in a contract. *To do:* add transfer wording to the processing terms. Recheck once the regulations
    say which countries count.
  - Breach notice "on becoming aware" to the UAE Data Office (or its successor). Add it to the breach plan.
  - Whether Saloqo needs a **data protection officer**: it depends on the coming regulations. Health notes on a large
    scale may trigger it.
  - The Arabic privacy policy is already there. Keep it in step with the English one.

### Qatar PDPPL (Law No. 13 of 2016)

- **Applies when:** a salon in Qatar (outside the QFC, which has its own rules).
- **Gaps:**
  - **"Special nature" data** (health, children, among others) can need a permit from the national privacy office
    (NCSA) before it is processed. The health notes make this real. *To do:* a lawyer's view before Qatari salons
    record health details.
  - Breach notice to NCSA within 72 hours (its guidelines) and to the people affected. Add it to the breach plan.
  - Transfers abroad are allowed unless they breach the law. Keep the transfer wording in the processing terms.
  - A privacy notice in Arabic: in place.

### Saudi PDPL (Royal Decree M/19, in force since September 2023, enforced since September 2024)

- **Applies when:** a salon in Saudi Arabia, or data about people in Saudi Arabia.
- **Gaps:**
  - **Transfers outside the Kingdom**: allowed to countries SDAIA has assessed as adequate (its list was not public
    when last checked), or with safeguards such as standard contract clauses. Safeguards also need a **risk
    assessment** before the transfer. *To do:* standard clauses in the processing terms for Saudi salons, a short
    transfer risk assessment for South Korea, and a check of SDAIA's current list.
  - Breach notice to SDAIA within **72 hours** through its National Data Governance Platform, and to the people
    affected without undue delay.
  - Registration on SDAIA's national platform and a data protection officer, in the cases the regulations name. *To
    do:* a lawyer's check.
  - Health notes are sensitive data: as in the first gap above.

### India DPDP Act 2023 and DPDP Rules 2025

- **Applies when:** a salon in India, or data about people in India.
- **Status:** the rules were notified in November 2025. Consent managers start in November 2026, and most duties
  (notices, consent, rights, security, breach notices, retention, children) apply from **May 2027**.
- **Gaps (to close before May 2027):**
  - **Notice** to each person in plain language, in English or a listed Indian language. Hindi is in the app; check
    the notice wording against the rules.
  - **Children:** verifiable consent from a parent for anyone under 18. Salons cut children's hair. *To do:* a "this
    customer is a child" tick with the parent's agreement, or a rule not to record children's details beyond the
    booking.
  - **Breach notice** to the Data Protection Board and to each person affected.
  - **Erasing data** once it is no longer needed, and telling the person 48 hours before (the rules' wording for some
    data fiduciaries). Compare this with the salon retention flow, which emails 30 days before.
  - Transfers abroad are allowed except to countries the government restricts. Recheck the list.
  - A **grievance contact** shown to people. Use the privacy email.

## Suggested order

1. The breach plan (one page), and add the 72-hour notice to the processing terms.
2. Health details in notes: change the wording now, and decide on a separate allergies field.
3. The tax-records line in the retention email, and the backup period in the privacy policy.
4. Transfer wording (UAE, Saudi) in the processing terms. EU and UK representatives once salons there sign up.
5. Customer export and erase in the salon app. Customer WhatsApp consent with its time.
6. India: notices and children, before May 2027.
7. Recheck the UAE executive regulations and SDAIA's adequacy list every quarter.
