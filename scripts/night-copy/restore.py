"""Opens a nightly locked copy with the owner's key and builds it up again in an EMPTY test database, then compares
every table. Shows numbers only, never data, and writes nothing unlocked to the disk.

  restore.py <folder with the .locked files> <the owner's private key>

The empty database is made from this project's own database files first. NIGHT_DB: the command that runs SQL there as its
strongest user. OPENSSL: the openssl to use."""
import base64, glob, gzip, hashlib, json, os, re, secrets, shlex, subprocess, sys

folder, key = sys.argv[1:3]
DB = shlex.split(os.environ['NIGHT_DB'])
OPENSSL = os.environ.get('OPENSSL', 'openssl')
HERE = os.path.dirname(os.path.abspath(__file__))
SCHEMAS = "('public','auth','storage','supabase_migrations')"


def no(why):
    sys.exit('NOT OK: ' + why)


def run(sql):
    p = subprocess.run([*DB, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate'], input=sql.encode(), capture_output=True)
    if p.returncode:
        c = re.findall(rb'ERROR:\s+([0-9A-Z]{5})', p.stderr)
        no('the test database refused it (code %s). Nothing was kept.' % (c[0].decode() if c else p.returncode))
    return p.stdout.decode()


def unlock(n, size=None, print_=None):
    path = os.path.join(folder, 'n%04d.locked' % n)
    if not os.path.exists(path):
        no('part %d is missing.' % n)
    data = open(path, 'rb').read()
    if print_ and (len(data) != size or hashlib.sha256(data).hexdigest() != print_):
        no('part %d is not the one that was saved.' % n)
    p = subprocess.run([OPENSSL, 'cms', '-decrypt', '-binary', '-inform', 'DER', '-inkey', key], input=data, capture_output=True)
    if p.returncode:
        no('part %d could not be unlocked with this key.' % n)
    try:
        return gzip.decompress(p.stdout)
    except Exception:
        no('part %d is damaged.' % n)


seal = json.loads(unlock(0))
print('Unlocked the list. Copy %s, %d parts.' % (seal['copy'], len(seal['parts'])), flush=True)
rows, logos = {t['t']: [] for t in seal['tables']}, []
for part in seal['parts']:
    body = unlock(part['n'], part['size'], part['locked'])
    if part['kind'] == 'pictures':
        logos += json.loads(body)
        continue
    if hashlib.sha256(body).hexdigest() != part['print']:
        no('part %d has another content.' % part['n'])
    lines = body.decode().split('\n')
    if len(lines) != part['rows']:
        no('part %d has another number of rows.' % part['n'])
    for line in lines:
        t, _, x = line.partition('\t')
        rows[t].append(x)

# Our own database files: each one of the copy is here, letter for letter but for comments and spaces.
def file_print(path):
    s = open(path, encoding='utf-8').read()
    s = re.sub(r'--[^\n]*', '', re.sub(r'/\*.*?\*/', '', s, flags=re.S))
    return hashlib.sha256(re.sub(r'[ \t\n\r;]', '', s).encode()).hexdigest()


code = {os.path.basename(f).split('_')[0]: f for f in glob.glob(os.path.join(HERE, '../../supabase/migrations/*.sql'))}
MIG = 'supabase_migrations.schema_migrations'
files = [json.loads(x) for x in rows.pop(MIG)]
other = [f['version'] for f in files if f['version'] not in code or file_print(code[f['version']]) != f['print']]
later = sorted(set(code) - {f['version'] for f in files})
print('Database files: %d, the same in the code store: %d%s' % (len(files), len(files) - len(other), '. Newer in the code: %d' % len(later) if later else ''))

columns = json.loads(run("select json_object_agg(t,c) from (select format('%I.%I',n.nspname,c.relname) t,json_agg(quote_ident(a.attname) order by a.attnum) filter(where a.attgenerated='') c "
    "from pg_class c join pg_namespace n on n.oid=c.relnamespace join pg_attribute a on a.attrelid=c.oid and a.attnum>0 and not a.attisdropped "
    "where c.relkind in('r','p') and n.nspname in " + SCHEMAS + " group by 1) x"))
columns.pop(MIG, None)
tables = [t for t in seal['tables'] if t['t'] != MIG]
missing = [t['t'] for t in tables if t['t'] not in columns]
if missing:
    no('the test database has no table ' + ', '.join(missing))
print('Loading into the test database...', flush=True)
o = ["begin isolation level repeatable read; set local client_min_messages=error; set local session_replication_role=replica; set local timezone='UTC';", 'truncate ' + ','.join(columns) + ';']
for t in tables:
    if not rows[t['t']]:
        continue
    c, tag = ','.join(columns[t['t']]), '$z' + secrets.token_hex(8) + '$'
    o.append(f"insert into {t['t']}({c}) overriding system value select {c} from json_populate_recordset(null::{t['t']},{tag}[{','.join(rows[t['t']])}]{tag});")
for s, v in seal['sequences'] or []:
    if v is not None:
        o.append(f"select setval('{s}',{v}) is null;")
o.append("select 'R|'||x.t||'|'||x.n||'|'||x.h from (" + ' union all '.join(
    f"select '{t['t']}' t,(select count(*) from {t['t']}) n,(select md5(coalesce(string_agg(md5(to_jsonb(r)::text),'' order by md5(to_jsonb(r)::text)),'')) from {t['t']} r) h" for t in tables) + ') x; commit;')
loaded = {l.split('|')[1]: l.split('|')[2:] for l in run('\n'.join(o)).splitlines() if l.startswith('R|')}
same = [t['t'] for t in tables if t['n'] == len(rows[t['t']]) == int(loaded[t['t']][0])]
content = [t['t'] for t in tables if loaded[t['t']][1] == t['print']]
good = sum(len(base64.b64decode(f['data'])) == f['bytes'] for f in logos)
print('Tables: %d   Rows on the live database: %d   Rows in the copy: %d   Rows loaded: %d' % (len(tables), sum(t['n'] for t in tables), sum(len(rows[t['t']]) for t in tables), sum(int(v[0]) for v in loaded.values())))
print('Tables with the same number of rows: %d of %d   With exactly the same content: %d of %d   Logos good: %d of %d' % (len(same), len(tables), len(content), len(tables), good, len(logos)))
if len(same) == len(content) == len(tables) and good == len(logos) and not other:
    print('ALL GOOD')
else:
    for t in tables:
        if t['t'] not in same or t['t'] not in content:
            print('different: ' + t['t'])
    no('there is a difference.')
