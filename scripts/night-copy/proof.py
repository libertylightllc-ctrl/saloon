"""The whole nightly copy on a test machine with made-up data: put aside, locked, saved, read back, good; then every way
it can fail; then day 29; then opened with the key and built up again in a new database made from the code.

  proof.py <folder of the made-up store> <folder with key.pem and lock.pem>"""
import glob, gzip, hashlib, json, os, shutil, subprocess, sys, time, urllib.request

store, keys = sys.argv[1:3]
PSQL = ['docker', 'exec', '-i', 'supabase_db_salon-app', 'psql', '-U', 'postgres', '-d', 'postgres']
ADMIN = 'docker exec -i -e PGPASSWORD=postgres supabase_db_salon-app psql -U supabase_admin -h 127.0.0.1 -d postgres'
HERE = os.path.dirname(os.path.abspath(__file__))
bad = 0


def sql(q):
    p = subprocess.run([*PSQL, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1'], input=q.encode(), capture_output=True)
    if p.returncode:
        sys.exit('SQL: ' + p.stderr.decode()[:600])
    return p.stdout.decode().strip()


def http(path, body=None):
    r = urllib.request.Request('http://127.0.0.1:8791' + path, data=None if body is None else json.dumps(body).encode())
    return json.loads(urllib.request.urlopen(r).read())


def check(what, ok, more=''):
    global bad
    bad += not ok
    print(('ok      ' if ok else 'NOT OK  ') + what + (f'  [{more}]' if more != '' else ''), flush=True)


def copy(mode=None):
    """One copy by hand; waits for its end."""
    http('/_mode', mode or {})
    sql("update night.copies set started_at = started_at - interval '1 day' where by_hand")
    t, did = time.time(), sql('select night.begin(true)')
    if did != 'started':
        sys.exit('did not start: ' + did)
    while time.time() - t < 150:
        r = json.loads(sql("select to_jsonb(c) from night.copies c order by started_at desc limit 1"))
        if r['step'] == 'end':
            return r, round(time.time() - t, 1)
        time.sleep(1)
    check('came to an end', False, r['step'] + ' ' + str(r['why']))
    print(sql("select left(string_agg(status_code || ' ' || coalesce(content, error_msg, ''), ' | '), 800) from net._http_response"))
    sys.exit('stopped')
    return r, 150


def left():
    return sql("select (select count(*) from night.raw) + (select count(*) from night.parts) + (select count(*) from night.counts) || ' rows, ' || (pg_relation_size('night.raw') + pg_relation_size('night.parts')) || ' bytes'")


# Made-up data: 12 salons, a lot of lines, letters of every kind, one logo.
sql("""select set_config('salon.plan_check','off',false);
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000009000' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'proof-' || x || '@test.local', 'x', now(), now(), now(), '{}', '{"a":"line\\nbreak\\ttab"}' from generate_series(10, 21) x;
do $$ begin for x in 10..21 loop
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000009000' || x, 'role', 'authenticated')::text, true);
  perform public.create_business(jsonb_build_object('business_name', 'Salon مريم é 😀 ' || x, 'owner_name', 'Owner', 'mode', case when x % 2 = 0 then 'gents' else 'ladies' end));
end loop; end $$;
insert into public.health_log (kind, ok, detail) select 'email', true, E'made up \\t \\n "x" \\\\ ' || i || repeat(' some text', 20) from generate_series(1, 45000) i;
select vault.create_secret('http://supabase_kong_salon-app:8000', 'project_url') where not exists (select 1 from vault.secrets where name = 'project_url');""")
if sql("select count(*) from vault.secrets where name = 'anon_key'") == '0':
    sql(f"select vault.create_secret('{os.environ['ANON_KEY']}', 'anon_key')")
logo = bytes(range(256)) * 9
r = urllib.request.Request('http://127.0.0.1:54321/storage/v1/object/logos/proof/a%20b.png', data=logo, headers={'Authorization': 'Bearer ' + os.environ['SERVICE_KEY'], 'apikey': os.environ['SERVICE_KEY'], 'Content-Type': 'image/png'})
urllib.request.urlopen(r).read()

check('off before the password is made', sql('select night.begin()') == 'off')
sql('select night.new_password()')
sql("alter role saloqo_night password 'made-up-night-password'")
size = int(sql('select pg_database_size(current_database())'))
print('database: %.0f MB' % (size / 1048576))

p = subprocess.run(['docker', 'exec', '-e', 'PGPASSWORD=made-up-night-password', 'supabase_db_salon-app', 'psql', '-U', 'saloqo_night', '-h', '127.0.0.1', '-d', 'postgres', '-X', '-At', '-c', 'select night.next(gen_random_uuid(), gen_random_uuid()) is null'], capture_output=True, text=True)
check('the job can sign in and ask', p.stdout.strip() == 't', p.stderr.strip()[:300])

# ── A good copy ──
one, secs = copy()
check('a good copy', one['state'] == 'good', f"{secs} s, {one['tables']} tables, {one['rows']} rows, {one['parts']} parts, {(one['bytes'] or 0) / 1048576:.1f} MB, {one['why'] or ''}")
check('more than two parts', (one['parts'] or 0) > 2)
check('the watcher outside was told', one['outside'] == 'told' and http('/_seen')['pings'] == ['good'])
check('the parts are gone from the database', left() == '0 rows, 0 bytes', left())
files = sorted(glob.glob(f"{store}/{one['tag']}/*"))
check('the files say nothing', all(b'Salon' not in open(f, 'rb').read() and b'test.local' not in open(f, 'rb').read() for f in files), ', '.join(os.path.basename(f) for f in files))
safe = store + '-safe'
shutil.copytree(f"{store}/{one['tag']}", safe)

# ── A stranger ──
def call(body):
    r = urllib.request.Request('http://127.0.0.1:54321/functions/v1/night-copy', data=json.dumps(body).encode(), headers={'Authorization': 'Bearer ' + os.environ['ANON_KEY'], 'Content-Type': 'application/json'})
    return json.loads(urllib.request.urlopen(r).read())
check('a call with a wrong pass gets nothing', call({'copy': one['id'], 'pass': '00000000-0000-4000-8000-000000000000'}) == {'did': None} and call({}) == {'did': None})
for path in ('rest/v1/parts?select=*', 'rest/v1/copies?select=*'):
    for who in ('ANON_KEY', 'SERVICE_KEY'):
        r = urllib.request.Request('http://127.0.0.1:54321/' + path, headers={'apikey': os.environ[who], 'Authorization': 'Bearer ' + os.environ[who], 'Accept-Profile': 'night'})
        try:
            urllib.request.urlopen(r)
            check('the public address is closed', False, path)
        except urllib.error.HTTPError as e:
            check('the public address is closed', e.code in (401, 403, 404, 406), f'{who} {e.code}')

# ── Bad nights ──
for name, mode, why in (('a damaged file', {'spoil': 1}, 'a saved part is not the same'), ('a missing part', {'lose': 1}, 'a part is missing in the store'),
                        ('the store does not answer', {'down': 1}, 'the store answered 503 (open)'), ('the store is open to the public', {'open': 1}, 'the store is not private')):
    c, secs = copy(mode)
    check(f'{name}: not good', c['state'] == 'failed' and c['why'] == why and c['outside'] == 'told', f"{secs} s, {c['why']}")
    check('  nothing left in the database', left() == '0 rows, 0 bytes', left())
check('the watcher heard of each', http('/_seen')['pings'] == ['good'] + ['fail'] * 4, http('/_seen')['pings'])

# ── Day 29, and what failed tries had saved ──
sql(f"update night.copies set day = day - 29, started_at = started_at - interval '29 days' where id = '{one['id']}'")
two, secs = copy()
seen = http('/_seen')['copies']
check('a new good copy; the 29 days old one and the failed ones are gone', two['state'] == 'good' and [c['tag'] for c in seen] == [two['tag']], seen)
check('the database did not grow', int(sql('select pg_database_size(current_database())')) - size < 3 * 1048576, sql('select pg_database_size(current_database())'))

# ── Built up again ──
subprocess.run(['npx', 'supabase', 'db', 'reset', '--no-seed'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
env = {**os.environ, 'NIGHT_DB': ADMIN}


def restore(folder, key='key.pem'):
    p = subprocess.run([sys.executable, '-I', f'{HERE}/restore.py', folder, f'{keys}/{key}'], env=env, capture_output=True, text=True)
    return p.returncode, (p.stdout + p.stderr).strip()


def relock(folder, n, plain):
    data = subprocess.run(['openssl', 'cms', '-encrypt', '-binary', '-outform', 'DER', '-aes-256-gcm', '-recip', f'{keys}/lock.pem', '-keyopt', 'rsa_padding_mode:oaep', '-keyopt', 'rsa_oaep_md:sha256'], input=gzip.compress(plain), capture_output=True, check=True).stdout
    open(f'{folder}/n{n:04d}.locked', 'wb').write(data)
    return data


def plain(folder, n):
    return gzip.decompress(subprocess.run(['openssl', 'cms', '-decrypt', '-binary', '-inform', 'DER', '-in', f'{folder}/n{n:04d}.locked', '-inkey', f'{keys}/key.pem'], capture_output=True, check=True).stdout)


def broken(name):
    f = store + '-' + name
    shutil.copytree(safe, f)
    return f


code, said = restore(safe)
print(said)
check('everything is back: every table with the same rows and the same content', code == 0 and said.endswith('ALL GOOD'))
f = broken('file')
b = bytearray(open(f + '/n0001.locked', 'rb').read()); b[len(b) // 2] ^= 1; open(f + '/n0001.locked', 'wb').write(b)
code, said = restore(f); check('a damaged file is noticed', code != 0 and 'NOT OK' in said, said.splitlines()[-1])
f = broken('gone'); os.remove(f + '/n0002.locked')
code, said = restore(f); check('a missing part is noticed', code != 0 and 'NOT OK' in said, said.splitlines()[-1])
# One row less, with the list changed to fit: only the count and the fingerprint of the table can tell.
f = broken('row')
seal, lines = json.loads(plain(f, 0)), plain(f, 1).split(b'\n')
i = next(i for i, l in enumerate(lines) if l.startswith(b'public.'))
body = b'\n'.join(lines[:i] + lines[i + 1:])
data = relock(f, 1, body)
seal['parts'][0].update(rows=len(lines) - 1, print=hashlib.sha256(body).hexdigest(), locked=hashlib.sha256(data).hexdigest(), size=len(data))
relock(f, 0, json.dumps(seal).encode())
code, said = restore(f); check('one missing row is noticed', code != 0 and 'different:' in said, ' / '.join(said.splitlines()[-2:]))
code, said = restore(safe, 'other.pem'); check('another key opens nothing', code != 0 and 'could not be unlocked' in said, said)
print('PROBLEMS', bad)
sys.exit(bad > 0)
