#!/bin/bash
# On GitHub's machine, with made-up salons: the dry run, both saves, both ways back and both saves once more.
set -u; cd "$(dirname "$0")"
P() { docker exec -i supabase_db_salon-app psql -U postgres -At -X -q "$@"; }
Q() { python3 send.py "$1" 2>&1; }
bad() { echo "PROOF FAILED: $1"; exit 1; }
LAST="select max(version) from supabase_migrations.schema_migrations"
[ "$(P -c "$LAST")" = 20270103000254 ] || bad start
P -v ON_ERROR_STOP=1 -1 < seed.sql || bad seed
P -v ON_ERROR_STOP=1 <<'S' || bad seed2
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
values ('d2600000-0000-4000-8000-0000000000f1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'desk@test.invalid', now(), now(), now(), '{}', '{}');
update platform_settings set terms_version='2026-12-29', billing_enabled=true;
insert into owner_emails (user_id, kind, language, claimed_at, created_at) values ('d2600000-0000-4000-8000-0000000000f1','account_delete_warning','en',now()-interval '9 days',now()-interval '9 days');
insert into account_deletions (user_id, who, reason, warning_email, delete_after) select user_id,'Made Up','Never used',id,now()+interval '20 days' from owner_emails limit 1;
insert into consents (user_id, kind, granted, version, source) select user_id,'terms',true,'2026-12-29',(select min(source) from consents) from members where role='owner';
insert into test_salons (business_id, test) select id, true from businesses where name = 'Made Up 1';
with m as (insert into members (business_id, user_id, role, display_name, username) select id, 'd2600000-0000-4000-8000-0000000000f1', 'cashier', 'Desk', 'desk1' from businesses where name = 'Made Up 1' returning id, business_id)
insert into member_branches (member_id, branch_id) select m.id, b.id from m join branches b on b.business_id = m.business_id;
S
snap() { (echo "select json_build_object('rows', json_build_array(to_jsonb(q))) from ("; cat nw/snap.sql; echo ") q") | P > "$1"; [ -s "$1" ] || bad "picture $1"; }
F=0; snap b0.json
P -c "update test_salons set test = false" ; Q nw/dry1.sql | grep -o 'no test salon' || { echo 'started without a test salon'; F=1; }; P -c "update test_salons set test = true"
snap b0.json
Q nw/dry1.sql > dry1.txt; head -c 2600 dry1.txt; echo; grep -q 'DRY RUN OK, ROLLING BACK' dry1.txt && grep -q 'salon is a test[^,}]*true' dry1.txt || F=1
snap b1.json; python3 diff.py b0.json b1.json | grep -v '^same'
Q nw/apply.sql > ap.txt; tail -c 900 ap.txt; echo; grep -q APPLIED ap.txt || bad "save"
snap p.json; python3 cmp.py nw b1.json p.json || F=1
Q nw/apply.sql | grep -o 'not the start expected' || F=1
echo "===== way back"
P -v ON_ERROR_STOP=1 < nw/way-back.sql >/dev/null || bad "back"; snap w.json; python3 diff.py b1.json w.json | grep -v '^same'
[ $F = 0 ] && echo "PROOF OK" || bad "see above"
