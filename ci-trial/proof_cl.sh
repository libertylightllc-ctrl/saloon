#!/bin/bash
# On GitHub's machine, with made-up salons: for each file the dry run, the cancelled save, the save, the way back, and the save once more.
set -u; cd "$(dirname "$0")"
P() { docker exec -i supabase_db_salon-app psql -U postgres -At -X -q "$@"; }
Q() { python3 send.py "$1" 2>&1; }
bad() { echo "PROOF FAILED: $1"; exit 1; }
val() { P -c "$1"; }
LAST="select max(version) from supabase_migrations.schema_migrations"
[ "$(val "$LAST")" = 20261231000247 ] || bad "start"
P -v ON_ERROR_STOP=1 -1 < seed.sql || bad seed
BIZ=$(val "select id from businesses where name='Made Up 1'"); BR=$(val "select id from branches where business_id='$BIZ'")
SV1=$(val "select id from services where business_id='$BIZ' and name='Made Cut'"); SV2=$(val "select id from services where business_id='$BIZ' and name='Made Colour'")
RC=$(val "select receipt_no from sales group by 1 having count(*)=1 limit 1"); [ -n "$RC" ] || RC=none
sed -i "s/@BIZ@/$BIZ/g;s/@BR@/$BR/g;s/@SV1@/$SV1/g;s/@SV2@/$SV2/g;s/@USER@/d2600000-0000-4000-8000-000000000001/g;s/@RCPT@/$RC/g" ??_t/*.sql
snap() { (echo "select json_build_object('rows', json_build_array(to_jsonb(q))) from ("; cat $J/snap.sql; echo ") q") | P > "$1"; [ -s "$1" ] || bad "picture $1"; }
val "insert into platform_admins (user_id) values ('d2600000-0000-4000-8000-000000000001') on conflict do nothing"
F=0
for j in cl; do
  J=${j}_t; echo "===== $j"; S=$(val "$LAST"); rm -rf $j; cp -r $J $j
  P < ${j}_defs.sql > defs_$j.json; python3 back.py $j defs_$j.json back_$j.sql || bad "way back"
  snap b0.json
  Q $J/dry1.sql > dry1.txt; head -c 2600 dry1.txt; echo; grep -q 'DRY RUN OK, ROLLING BACK' dry1.txt || F=1
  Q $J/apply_trial.sql > at.txt; tail -c 700 at.txt; echo; grep -q 'SAVE TRIAL OK, ROLLING BACK' at.txt || F=1
  [ "$(val "$LAST")" = "$S" ] || bad "a cancelled run saved"
  snap b1.json; python3 diff.py b0.json b1.json | grep -v '^same'
  Q $J/apply.sql > ap.txt; tail -c 700 ap.txt; echo; grep -q APPLIED ap.txt || bad save
  snap p1.json; python3 cmp.py $J b1.json p1.json || F=1
  Q $J/apply.sql | grep -o 'not the start expected' || F=1
  echo "-- the way back"; P -v ON_ERROR_STOP=1 < back_$j.sql > /dev/null || bad "way back"; snap w.json; python3 diff.py b1.json w.json | grep -v '^same'
  Q $J/apply.sql | grep -q APPLIED || bad "save again"; snap p2.json; python3 diff.py p1.json p2.json | grep -v '^same'
done
[ $F = 0 ] && echo "PROOF OK" || bad "see above"
