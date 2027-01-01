#!/bin/bash
# On GitHub's machine, with made-up salons: the dry run, both saves, both ways back and both saves once more.
set -u; cd "$(dirname "$0")"
P() { docker exec -i supabase_db_salon-app psql -U postgres -At -X -q "$@"; }
Q() { python3 send.py "$1" 2>&1; }
bad() { echo "PROOF FAILED: $1"; exit 1; }
LAST="select max(version) from supabase_migrations.schema_migrations"
[ "$(P -c "$LAST")" = 20270101000251 ] || bad start
P -v ON_ERROR_STOP=1 -1 < seed.sql || bad seed
P -v ON_ERROR_STOP=1 <<'S' || bad seed2
insert into storage.objects (bucket_id, name) select 'documents', id||'/compliance/a.pdf' from businesses order by created_at limit 2;
insert into storage.objects (bucket_id, name) select 'documents', id||'/wps/b.pdf' from businesses order by created_at limit 1;
insert into storage.objects (bucket_id, name) select 'documents', id||'/compliance/c'||g||'.pdf' from businesses, generate_series(1,3) g where name = 'Made Up 4';
update businesses set closed_at = now() where name = 'Made Up 4';
update members set active = false where business_id = (select id from businesses where name = 'Made Up 4');
update customers set allergies = 'Old note', risk_flags = array['allergy'] where name = 'Person 1';
update customers set risk_flags = array['allergy'], marketing_opt_in = true where name = 'Person 2';
S
snap() { (echo "select json_build_object('rows', json_build_array(to_jsonb(q))) from ("; cat sw/snap.sql; echo ") q") | P > "$1"; [ -s "$1" ] || bad "picture $1"; }
F=0; snap b0.json
Q sw/dry1.sql > dry1.txt; head -c 2600 dry1.txt; echo; grep -q 'DRY RUN OK, ROLLING BACK' dry1.txt || F=1; grep -q 'copies of salons without an owner[^0-9]*3' dry1.txt && grep -q 'old copies to download[^0-9]*3' dry1.txt || { echo 'copies counted wrong'; F=1; }
snap b1.json; python3 diff.py b0.json b1.json | grep -v '^same'; cp b1.json now.json
for j in sa sb; do echo "===== $j"
  Q $j/apply.sql > ap.txt; tail -c 900 ap.txt; echo; grep -q APPLIED ap.txt || bad "save $j"
  snap p_$j.json; python3 cmp.py $j now.json p_$j.json || F=1; cp p_$j.json now.json
  Q $j/apply.sql | grep -o 'not the start expected' || F=1
done
echo "===== ways back"
P -v ON_ERROR_STOP=1 < sb/way-back-253.sql >/dev/null || bad "back 253"; snap w1.json; echo "- 253 back, against after 252:"; python3 diff.py p_sa.json w1.json | grep -v '^same'
P -v ON_ERROR_STOP=1 < sa/way-back-252.sql >/dev/null || bad "back 252"; snap w0.json; echo "- 252 back, against the start:"; python3 diff.py b1.json w0.json | grep -v '^same'
[ $F = 0 ] && echo "PROOF OK" || bad "see above"
