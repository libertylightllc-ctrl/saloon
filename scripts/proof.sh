#!/bin/bash
# The backup user for real, on a fresh made-up database: signs in directly and through the pooler, copies, cannot write.
set -uo pipefail
fail() { echo "NOT OK $*"; BAD=1; }; ok() { echo "OK $*"; }; BAD=0
docker ps --format '{{.Names}} {{.Ports}}'
DB=supabase_db_salon-app; P=$(docker ps --format '{{.Names}}' | grep -i pooler | head -1)
sql() { docker exec -i $DB psql -U postgres -At -X -q -v ON_ERROR_STOP=1 "$@"; }
eval "$(npx supabase status -o env 2>/dev/null | grep -E '^(ANON_KEY|SERVICE_ROLE_KEY|API_URL)=')"
A="$API_URL"
user() { curl -s -X POST "$A/auth/v1/admin/users" -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"password\":\"made-up-$2-150\",\"email_confirm\":true}" | jq -r .id; }
O=$(user owner@test.local owner); F=$(user files@test.local files); echo "made-up sign-ins: ${#O} ${#F}"
sql <<S || fail "made-up salon"
select set_config('salon.plan_check','off',false);
select set_config('request.jwt.claims', json_build_object('sub','$O','role','authenticated')::text, false);
select create_business('{"business_name":"Copy One","owner_name":"Owner","mode":"gents"}') is not null;
insert into customers (business_id, name, phone) select b.id, 'Guest ' || n, '+97150000' || lpad(n::text, 4, '0') from businesses b, generate_series(1, 500) n;
S
B=$(sql -c 'select id from businesses limit 1')
head -c 300000 /dev/urandom > /tmp/a.bin
curl -s -o /dev/null -w 'upload by the server: %{http_code}\n' -X POST "$A/storage/v1/object/receipts/$B/a.jpg" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H 'Content-Type: image/jpeg' --data-binary @/tmp/a.bin

echo '--- before the password'
docker exec -e PGPASSWORD=x $DB psql -h 127.0.0.1 -U saloqo_backup postgres -c 'select 1' 2>&1 | tail -1
PW=$(sql -c 'select new_backup_password()'); echo "::add-mask::$PW"; [ ${#PW} = 48 ] && ok "a password of 48 signs" || fail "password"
direct="host=$DB port=5432 user=saloqo_backup dbname=postgres"
pooled="host=$P port=5432 user=saloqo_backup.pooler-dev dbname=postgres"

for w in direct pooled; do
  r=$(docker exec -e PGPASSWORD="$PW" $DB psql "${!w}" -At -X -c 'select current_user || $$ $$ || current_setting($$transaction_read_only$$) || $$ $$ || (select count(*) from public.customers)' 2>&1 | tail -1)
  [ "$r" = 'saloqo_backup on 500' ] && ok "$w: signed in, read only, sees 500 customers" || fail "$w: $r"
done
docker exec -e PGPASSWORD=wrong $DB psql "$direct" -c 'select 1' >/dev/null 2>&1 && fail "a wrong password works" || ok "a wrong password is refused"

echo '--- the copy'
for w in direct pooled; do
  s=$(date +%s)
  if docker exec -e PGPASSWORD="$PW" $DB pg_dump "${!w}" -Fc --no-owner -n public -n auth -n storage -n supabase_migrations -f /tmp/$w.dump 2>/tmp/$w.err; then ok "$w: copied in $(( $(date +%s) - s )) s, $(docker exec $DB stat -c %s /tmp/$w.dump) bytes"; else fail "$w copy: $(tail -3 /tmp/$w.err)"; fi
done
docker exec $DB pg_restore -f - --data-only /tmp/pooled.dump | awk '/^COPY /{t=$2;n=0;on=1;next} on&&/^\\\.$/{print t, n;on=0;next} on{n++}' | sort > /tmp/copied.txt
sql -c "select format('select %L || \$\$ \$\$ || count(*) from %I.%I;', quote_ident(n.nspname) || '.' || quote_ident(c.relname), n.nspname, c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and n.nspname in ('public','auth','storage','supabase_migrations')" > /tmp/count.sql
docker exec -i $DB psql -U postgres -At -X -q < /tmp/count.sql | sort > /tmp/there.txt
echo "tables: $(wc -l < /tmp/there.txt), rows: $(awk '{s+=$2} END{print s}' /tmp/there.txt)"
diff /tmp/there.txt /tmp/copied.txt && ok "every table and every row is in the copy" || fail "the copy differs"

echo '--- writing, for real'
cat > /tmp/w.sql <<'S'
begin read write;
do $$ declare t record; v text; n int := 0; bad text[] := '{}';
begin
  for t in select c.oid::regclass::text as name, (select quote_ident(a.attname) from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attidentity = '' and a.attgenerated = '' order by a.attnum limit 1) as col
           from pg_class c join pg_namespace s on s.oid = c.relnamespace where c.relkind in ('r','p') and s.nspname in ('public','auth','storage','supabase_migrations','vault') loop
    foreach v in array array[format('insert into %s default values', t.name), format('update %s set %s = %s', t.name, t.col, t.col), format('delete from %s', t.name), format('truncate %s', t.name)] loop
      n := n + 1;
      begin execute v; bad := bad || v; exception when insufficient_privilege then null; when others then bad := bad || (v || ': ' || sqlerrm); end;
    end loop;
  end loop;
  raise notice 'tries % got through %', n, bad;
end $$;
rollback;
S
for w in direct pooled; do r=$(docker exec -i -e PGPASSWORD="$PW" $DB psql "${!w}" -X -q < /tmp/w.sql 2>&1 | tail -1); echo "$w: $r"; echo "$r" | grep -q 'got through {}' && ok "$w: nothing could be changed" || fail "$w: writes"; done
r=$(docker exec -e PGPASSWORD="$PW" $DB psql "$pooled" -X -At -c 'select decrypted_secret from vault.decrypted_secrets' 2>&1 | tail -1); echo "$r" | grep -q 'permission denied' && ok "the server secrets stay locked" || fail "vault: $r"
r=$(docker exec -e PGPASSWORD="$PW" $DB psql "$pooled" -X -At -c 'begin read write; select backup_done(1000000, 500, 1); commit' 2>&1); sql -c "select detail from health_log where kind = 'backup'" | grep -q '1.0 MB, 500 rows, 1 files' && ok "it says: done" || fail "done: $r"

echo '--- a third connection'
for i in 1 2; do docker exec -d -e PGPASSWORD="$PW" $DB psql "$direct" -c 'select pg_sleep(8)'; done; sleep 2
r=$(docker exec -e PGPASSWORD="$PW" $DB psql "$direct" -c 'select 1' 2>&1 | tail -1); echo "$r" | grep -q 'too many connections' && ok "is refused" || fail "third: $r"

echo '--- a new password'
N=$(sql -c 'select new_backup_password()'); echo "::add-mask::$N"; sleep 1
[ "$(sql -c "select count(*) from pg_stat_activity where usename = 'saloqo_backup' and query like '%pg_sleep%'")" = 0 ] && ok "whoever was signed in is thrown out" || fail "still signed in"
docker exec -e PGPASSWORD="$PW" $DB psql "$direct" -c 'select 1' >/dev/null 2>&1 && fail "the old one still works" || ok "the old one stopped"
docker exec -e PGPASSWORD="$N" $DB psql "$direct" -c 'select 1' >/dev/null 2>&1 && ok "the new one works" || fail "the new one"
sleep 3; docker exec -e PGPASSWORD="$N" $DB psql "$pooled" -At -c 'select 1' 2>&1 | tail -1 | sed 's/^/through the pooler: /'
l=$(docker logs $DB 2>&1 | grep -cE "$PW|$N"); q=$(docker exec -i $DB psql -U postgres -At -X -c "select count(*) from extensions.pg_stat_statements where query ~ '$PW|$N'" | head -1)
echo "passwords in the log: $l, in the statement list: $q"; [ "$l" = 0 ] && ok "no log has a password" || fail "log"

echo '--- the files'
tok() { curl -s -X POST "$A/auth/v1/token?grant_type=password" -H "apikey: $ANON_KEY" -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"password\":\"made-up-$2-150\"}" | jq -r .access_token; }
g() { curl -s -o /tmp/got.bin -w '%{http_code}' "$A/storage/v1/object/authenticated/receipts/$B/a.jpg" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $1"; }
T=$(tok files@test.local files); [ "$(g "$T")" != 200 ] && ok "before: no file" || fail "read before it was named"
sql -c "select set_backup_files_login('files@test.local')"
[ "$(g "$T")" = 200 ] && cmp -s /tmp/a.bin /tmp/got.bin && ok "then the file comes, byte for byte" || fail "download"
r=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$A/storage/v1/object/receipts/$B/b.jpg" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $T" -H 'Content-Type: image/jpeg' --data-binary @/tmp/a.bin); [ "$r" -ge 400 ] && ok "adding a file: $r" || fail "upload $r"
r=$(curl -s -o /dev/null -w '%{http_code}' -X PUT "$A/storage/v1/object/receipts/$B/a.jpg" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $T" -H 'Content-Type: image/jpeg' -d 'x'); [ "$r" -ge 400 ] && ok "changing it: $r" || fail "change $r"
curl -s -X DELETE "$A/storage/v1/object/receipts" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d "{\"prefixes\":[\"$B/a.jpg\"]}" | head -c 200; echo
[ "$(g "$T")" = 200 ] && cmp -s /tmp/a.bin /tmp/got.bin && ok "deleting it did nothing" || fail "deleted"
r=$(curl -s "$A/rest/v1/customers?select=id" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $T"); [ "$r" = '[]' ] && ok "no salon's data in the app" || fail "rest: ${r:0:100}"
sql -c 'select stop_backups()'; [ "$(g "$T")" != 200 ] && ok "stopped: no file, " || fail "still reads"; docker exec -e PGPASSWORD="$N" $DB psql "$direct" -c 'select 1' >/dev/null 2>&1 && fail "still signs in" || ok "and no sign-in"
echo "PROBLEMS=$BAD"; exit $BAD
