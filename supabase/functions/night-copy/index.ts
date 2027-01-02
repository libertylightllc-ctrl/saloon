// The nightly locked copy (owner, 2 Jan 2027; migration 257). The database puts all tables aside in one moment and wakes
// this function once for each step; it locks one part with the owner's public lock, saves it in the private store, reads
// it back and says what became of it. It signs in as saloqo_night, which may only ask for the next step of a copy whose
// pass it was given. Without a right pass it does nothing, so a stranger's call is empty.
// Server secrets (the owner sets them): NIGHT_PASSWORD, NIGHT_STORE (the store's name), NIGHT_STORE_KEY, NIGHT_LOCK (the
// public lock) and NIGHT_WATCHER (the address of the watcher outside). Nothing of the data, the store's name or a key is
// ever logged.
import postgres from 'npm:postgres@3.4.7';

import { LOCAL, localOnly } from '../_shared/env.ts';
import { cors, json } from '../_shared/staff.ts';
import { step, type Ask, type Tools } from './step.ts';
import { githubStore } from './store.ts';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Where the database is, with the job's sign-in in place of the master one (which is not used). */
function place(password: string) {
  const url = new URL(Deno.env.get('SUPABASE_DB_URL')!);
  return {
    // The test computer's own name for it has an underscore, which the lookup here does not take; its second name works.
    host: LOCAL ? 'db.supabase.internal' : url.hostname,
    port: Number(url.port) || 5432,
    database: url.pathname.slice(1) || 'postgres',
    username: decodeURIComponent(url.username).replace(/^[^.]+/, 'saloqo_night'),
    password,
    ssl: LOCAL ? (false as const) : ('require' as const),
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const [password, name, key, owner] = ['NIGHT_PASSWORD', 'NIGHT_STORE', 'NIGHT_STORE_KEY', 'NIGHT_LOCK'].map((n) => Deno.env.get(n));
  const body = (await req.json().catch(() => ({}))) as { copy?: string; pass?: string };
  if (!password || !UUID.test(body.copy ?? '') || !UUID.test(body.pass ?? '')) return json({ did: null });

  const sql = postgres({ ...place(password), max: 1, prepare: false, connect_timeout: 10, idle_timeout: 5, onnotice: () => {} });
  try {
    const [row] = await sql`select night.next(${body.copy!}::uuid, ${body.pass!}::uuid) as ask`;
    const ask = row?.ask as Ask | null;
    if (!ask) return json({ did: null });
    try {
      if (!name || !key || !owner) throw new Error('a setting of the job is missing');
      const other = localOnly('STORE_ENDPOINT');
      const tools: Tools = {
        store: githubStore(name, key, fetch, other, other),
        owner,
        picture: async (bucket, file) => {
          const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/${bucket}/${file.split('/').map(encodeURIComponent).join('/')}`);
          if (!r.ok) throw new Error('a logo could not be read');
          return new Uint8Array(await r.arrayBuffer());
        },
        tell: async (good) => {
          const watcher = Deno.env.get('NIGHT_WATCHER');
          if (!watcher) return false;
          const r = await fetch(good ? watcher : `${watcher}/fail`, { method: 'POST' }).catch(() => null);
          await r?.body?.cancel();
          return r?.ok ?? false;
        },
      };
      const did = await step(ask, tools);
      await sql`select night.done(${body.copy!}::uuid, ${body.pass!}::uuid, ${JSON.stringify(did)}::text::jsonb)`;
      return json({ did: ask.do });
    } catch (e) {
      // Our own short words, or only that it went wrong: never an address, a name or a line of data.
      const why = e instanceof Error && /^(the store|a part|a saved|a logo|a deleted|a setting)/.test(e.message) ? e.message : 'the step stopped';
      console.error(`night-copy: ${ask.do}: ${why}`);
      await sql`select night.failed(${body.copy!}::uuid, ${body.pass!}::uuid, ${why})`;
      return json({ did: null });
    }
  } catch (e) {
    // Only the kind of fault (a code such as 28P01), never its text.
    console.error(`night-copy: the database did not answer (${(e as { code?: string }).code ?? (e as Error).name})${LOCAL ? ` at "${place('').host}"` : ''}`);
    return json({ did: null });
  } finally {
    await sql.end({ timeout: 2 }).catch(() => undefined);
  }
});
