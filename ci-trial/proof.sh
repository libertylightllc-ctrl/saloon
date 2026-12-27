#!/bin/bash
# On GitHub's machine: the whole go-live of A-2 and then Job 3, in the same order and with the same files as on live, on a made-up database at file 235.
set -u; cd "$(dirname "$0")"
P() { docker exec -i supabase_db_salon-app psql -U postgres -At -X -q "$@"; }
Q() { python3 send.py "$1" 2>&1; }
bad() { echo "PROOF FAILED: $1"; exit 1; }
echo "start: $(P -c 'select max(version) from supabase_migrations.schema_migrations')"
P -v ON_ERROR_STOP=1 -c "select cron.unschedule(jobid) from cron.job where false" >/dev/null
P -v ON_ERROR_STOP=1 -1 < seed.sql || bad seed
val() { P -c "$1"; }
BIZ=$(val "select id from businesses where name='Made Up 1'"); BR=$(val "select id from branches where business_id='$BIZ'"); SV1=$(val "select id from services where business_id='$BIZ' and name='Made Cut'"); SV2=$(val "select id from services where business_id='$BIZ' and name='Made Colour'")
RC=$(val "select receipt_no from sales group by 1 having count(*)=1 limit 1"); [ -n "$RC" ] || { P -c "select receipt_no from sales"; RC=none; }
sed -i "s/@BIZ@/$BIZ/g;s/@BR@/$BR/g;s/@SV1@/$SV1/g;s/@SV2@/$SV2/g;s/@USER@/d2600000-0000-4000-8000-000000000001/g;s/@RCPT@/$RC/g" a2_t/*.sql job3_t/*.sql
snap() { (echo "select json_build_object('rows', json_build_array(to_jsonb(q))) from ("; cat "$1"; echo ") q") | P > "$2"; [ -s "$2" ] || bad "picture $2"; }
F=0
for j in a2_t job3_t; do
  echo "== $j"
  snap $j/snap.sql $j/b0.json
  for f in dry1 dry2a dry2b dry2c; do Q $j/$f.sql > $j/$f.txt; grep -q 'DRY RUN.* OK, ROLLING BACK' $j/$f.txt || F=1; head -c 1800 $j/$f.txt; echo; done
  snap $j/snap.sql $j/b1.json; python3 diff.py $j/b0.json $j/b1.json | grep -v '^same' | sed 's/^DIFFERENT seqs.*plan_events_event_no_seq[^]]*]$/  (only the counter of plan events moved on: normal, a cancelled test uses up numbers)/'
  Q $j/apply_trial.sql > $j/at.txt; tail -c 400 $j/at.txt; [ "$(P -c 'select max(version) from supabase_migrations.schema_migrations')" = "$(python3 -c "import json;print(json.load(open('$j/b0.json'))['rows'][0]['mig'])")" ] || bad "the cancelled save saved"
  snap $j/snap.sql $j/p0.json
  Q $j/apply.sql > $j/ap.txt; tail -c 500 $j/ap.txt; grep -q APPLIED $j/ap.txt || bad "save $j"
  snap $j/snap_a.sql $j/p1.json; python3 cmp.py $j $j/p0.json $j/p1.json || F=1
done
# a second save must refuse
Q job3_t/apply.sql | grep -o 'not the start expected' || F=1
[ $F = 0 ] && echo "PROOF OK" || bad "see above"
