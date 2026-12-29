#!/bin/bash
# On GitHub's machine: the dry run, the cancelled save and the real save of file 243, on a made-up database at file 242.
set -u; cd "$(dirname "$0")"
P() { docker exec -i supabase_db_salon-app psql -U postgres -At -X -q "$@"; }
Q() { python3 send.py "$1" 2>&1; }
bad() { echo "PROOF FAILED: $1"; exit 1; }
val() { P -c "$1"; }
LAST="select max(version) from supabase_migrations.schema_migrations"
[ "$(val "$LAST")" = 20261231000242 ] || bad "start"
P -v ON_ERROR_STOP=1 -1 < seed.sql || bad seed
# old alerts: ended and unread, ended and read, 61 days old, a test
val "update notifications set expires_at=now()-interval '1 day' where id in (select id from notifications order by id limit 3)"
val "update notifications set created_at=now()-interval '61 days' where id in (select id from notifications order by id desc limit 2)"
echo "alerts: $(val "select count(*)||', ended unread '||count(*) filter (where read_at is null and expires_at<=now()) from notifications")"
BIZ=$(val "select id from businesses where name='Made Up 1'"); BR=$(val "select id from branches where business_id='$BIZ'"); SV1=$(val "select id from services where business_id='$BIZ' and name='Made Cut'"); SV2=$(val "select id from services where business_id='$BIZ' and name='Made Colour'")
RC=$(val "select receipt_no from sales group by 1 having count(*)=1 limit 1"); [ -n "$RC" ] || RC=none
sed -i "s/@BIZ@/$BIZ/g;s/@BR@/$BR/g;s/@SV1@/$SV1/g;s/@SV2@/$SV2/g;s/@USER@/d2600000-0000-4000-8000-000000000001/g;s/@RCPT@/$RC/g" al_t/*.sql
snap() { (echo "select json_build_object('rows', json_build_array(to_jsonb(q))) from ("; cat al_t/snap.sql; echo ") q") | P > "$1"; [ -s "$1" ] || bad "picture $1"; }
F=0
snap b0.json
Q al_t/dry1.sql > dry1.txt; head -c 3000 dry1.txt; echo; grep -q 'DRY RUN OK, ROLLING BACK' dry1.txt || F=1
Q al_t/apply_trial.sql > at.txt; tail -c 900 at.txt; grep -q 'SAVE TRIAL OK, ROLLING BACK' at.txt || F=1
[ "$(val "$LAST")" = 20261231000242 ] || bad "a cancelled run saved"
snap b1.json; python3 diff.py b0.json b1.json | grep -v '^same'
Q al_t/apply.sql > ap.txt; tail -c 900 ap.txt; grep -q APPLIED ap.txt || bad save
snap p1.json; python3 cmp.py al_t b1.json p1.json || F=1
Q al_t/apply.sql | grep -o 'not the start expected' || F=1
[ $F = 0 ] && echo "PROOF OK" || bad "see above"
