/** @jest-environment node */
// The steps of the nightly copy against a made-up store: saved, read back, compared; and every way it can go wrong.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { fileName, step, type Ask, type Tools } from './step';
import { githubStore } from './store';

type File = { id: number; name: string; data: Buffer };
/** The parts of GitHub the job uses, in memory. */
function madeUpStore() {
  const s = {
    isPrivate: true,
    copies: new Map<number, { tag: string; files: File[] }>(),
    tags: new Set<string>(),
    seen: [] as string[],
    spoil: false,
    keeps: false,
    down: false,
    next: 1,
  };
  const answer = (status: number, body?: unknown) => new Response(body instanceof Buffer ? new Uint8Array(body) : body === undefined ? null : JSON.stringify(body), { status });
  const get = (async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const method = init.method ?? 'GET';
    s.seen.push(`${method} ${url.pathname}`);
    if (s.down) throw new Error('connect ECONNREFUSED https://secret.example');
    if (new Headers(init.headers).get('Authorization') !== 'Bearer made-up-key') return answer(401, {});
    const path = url.pathname.replace('/repos/made/up', '');
    const all = [...s.copies.values()].flatMap((c) => c.files);
    let m: RegExpExecArray | null;
    if (path === '') return answer(200, { private: s.isPrivate });
    if ((m = /^\/releases\/tags\/(.+)$/.exec(path))) {
      const hit = [...s.copies].find(([, c]) => c.tag === m![1]);
      return hit ? answer(200, { id: hit[0] }) : answer(404, {});
    }
    if (path === '/releases' && method === 'POST') {
      const tag = (JSON.parse(String(init.body)) as { tag_name: string }).tag_name;
      s.copies.set(s.next, { tag, files: [] });
      s.tags.add(tag);
      return answer(201, { id: s.next++ });
    }
    if ((m = /^\/releases\/assets\/(\d+)$/.exec(path))) {
      const f = all.find((x) => x.id === Number(m![1]));
      if (!f) return answer(404, {});
      if (method !== 'DELETE') return answer(200, f.data);
      for (const c of s.copies.values()) c.files = c.files.filter((x) => x !== f);
      return answer(204);
    }
    if ((m = /^\/releases\/(\d+)\/assets$/.exec(path))) {
      const copy = s.copies.get(Number(m[1]));
      if (!copy) return answer(404, {});
      if (method === 'GET') {
        const page = Number(url.searchParams.get('page'));
        return answer(200, copy.files.slice((page - 1) * 100, page * 100).map((f) => ({ id: f.id, name: f.name, size: f.data.length, digest: `sha256:${createHash('sha256').update(f.data).digest('hex')}` })));
      }
      const data = Buffer.from(init.body as Uint8Array);
      if (s.spoil) data[10]! ^= 1;
      const f = { id: s.next++, name: url.searchParams.get('name')!, data };
      copy.files.push(f);
      return answer(201, { id: f.id, size: data.length });
    }
    if ((m = /^\/releases\/(\d+)$/.exec(path))) {
      if (!s.copies.has(Number(m[1]))) return answer(404, {});
      if (method === 'DELETE' && !s.keeps) s.copies.delete(Number(m[1]));
      return method === 'DELETE' ? answer(204) : answer(200, {});
    }
    if ((m = /^\/git\/refs\/tags\/(.+)$/.exec(path))) return answer(s.tags.delete(m[1]!) ? 204 : 422);
    return answer(500);
  }) as unknown as typeof fetch;
  return { s, get };
}

let dir: string;
let owner: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'step-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=Made Up', '-keyout', join(dir, 'k'), '-out', join(dir, 'c')], { stdio: 'pipe' });
  owner = readFileSync(join(dir, 'c'), 'utf8');
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const unlock = (data: Buffer) => {
  writeFileSync(join(dir, 'f'), data);
  return gunzipSync(execFileSync('openssl', ['cms', '-decrypt', '-binary', '-inform', 'DER', '-in', join(dir, 'f'), '-inkey', join(dir, 'k')], { stdio: 'pipe' })).toString('utf8');
};
const print = (t: string) => createHash('sha256').update(t).digest('hex');
function setUp(key = 'made-up-key') {
  const { s, get } = madeUpStore();
  const told: boolean[] = [];
  const tools: Tools = {
    store: githubStore('made/up', key, get),
    owner,
    picture: async () => new Uint8Array([1, 2, 3]),
    tell: async (good) => {
      told.push(good);
      return true;
    },
  };
  return { s, told, tools };
}
const rows = (store: number, n = 1, body = 'public.services\t{"name":"Haircut"}'): Ask => ({ do: 'rows', store, n, body, print: print(body) });

describe('the nightly copy, step by step', () => {
  it('opens a copy in the private store, and a second try finds the same one', async () => {
    const { tools } = setUp();
    const a = await step({ do: 'open', tag: '2027-01-05-abc123' }, tools);
    expect(await step({ do: 'open', tag: '2027-01-05-abc123' }, tools)).toEqual(a);
  });

  it('stops when the store is open to the public: nothing is saved', async () => {
    const { s, tools } = setUp();
    s.isPrivate = false;
    await expect(step({ do: 'open', tag: 'x' }, tools)).rejects.toThrow('the store is not private');
    expect(s.copies.size).toBe(0);
  });

  it('saves a part locked, under a name that says nothing', async () => {
    const { s, tools } = setUp();
    const { store } = (await step({ do: 'open', tag: 'x' }, tools)) as { store: number };
    const did = await step(rows(store), tools);
    const f = s.copies.get(store)!.files[0]!;
    expect(f.name).toBe('n0001.locked');
    expect(f.data.toString('latin1')).not.toContain('Haircut');
    expect(unlock(f.data)).toBe('public.services\t{"name":"Haircut"}');
    expect(did).toEqual({ do: 'rows', n: 1, asset: f.id, size: f.data.length, locked: createHash('sha256').update(f.data).digest('hex') });
  });

  it('puts the logos in with their content, and stops when one has another size', async () => {
    const { s, tools } = setUp();
    const { store } = (await step({ do: 'open', tag: 'x' }, tools)) as { store: number };
    const list = (size: number) => JSON.stringify([{ bucket: 'logos', name: 'a/b.png', type: 'image/png', bytes: size }]);
    await step({ do: 'pictures', store, n: 2, body: list(3), print: print(list(3)) }, tools);
    expect(JSON.parse(unlock(s.copies.get(store)!.files[0]!.data))).toEqual([{ bucket: 'logos', name: 'a/b.png', type: 'image/png', bytes: 3, data: 'AQID' }]);
    await expect(step({ do: 'pictures', store, n: 3, body: list(4), print: print(list(4)) }, tools)).rejects.toThrow('a logo has another size');
  });

  it('a second try of a part leaves one file, not two', async () => {
    const { s, tools } = setUp();
    const { store } = (await step({ do: 'open', tag: 'x' }, tools)) as { store: number };
    await step(rows(store), tools);
    await step(rows(store), tools);
    expect(s.copies.get(store)!.files).toHaveLength(1);
  });

  it('notices a part that changed before it was locked', async () => {
    const { s, tools } = setUp();
    const { store } = (await step({ do: 'open', tag: 'x' }, tools)) as { store: number };
    await expect(step({ do: 'rows', store, n: 1, body: 'one row less', print: print('all rows') }, tools)).rejects.toThrow('a part changed on the way');
    expect(s.copies.get(store)!.files).toHaveLength(0);
  });

  it('notices a file that was damaged in the store', async () => {
    const { s, tools } = setUp();
    const { store } = (await step({ do: 'open', tag: 'x' }, tools)) as { store: number };
    s.spoil = true;
    await expect(step(rows(store), tools)).rejects.toThrow('a saved part is not the same');
  });

  it('notices a missing part, a part of another size and one too many', async () => {
    const { s, tools } = setUp();
    const { store } = (await step({ do: 'open', tag: 'x' }, tools)) as { store: number };
    const files: [number, number, string][] = [];
    for (let n = 1; n <= 130; n++) {
      const did = (await step(rows(store, n), tools)) as { asset: number; size: number; locked: string };
      files.push([did.asset, did.size, did.locked]);
    }
    expect(await step({ do: 'check', store, files }, tools)).toEqual({ do: 'check' });
    await expect(step({ do: 'check', store, files: files.slice(1) }, tools)).rejects.toThrow('a part is missing');
    await expect(step({ do: 'check', store, files: files.map(([a, b, c], i) => [a, i ? b : b + 1, c]) }, tools)).rejects.toThrow('a part is missing');
    // The same size, another content: the store's own fingerprint tells.
    const last = s.copies.get(store)!.files.at(-1)!;
    const was = last.data;
    last.data = Buffer.from(was.map((b, i) => (i === was.length - 5 ? b ^ 1 : b)));
    await expect(step({ do: 'check', store, files }, tools)).rejects.toThrow('a saved part is not the same');
    s.copies.get(store)!.files.pop();
    await expect(step({ do: 'check', store, files }, tools)).rejects.toThrow('a part is missing');
  }, 60_000);

  it('deletes an old copy and looks that it is gone; again is no fault', async () => {
    const { s, tools } = setUp();
    const { store } = (await step({ do: 'open', tag: 'old' }, tools)) as { store: number };
    await step(rows(store), tools);
    const ask: Ask = { do: 'remove', id: 'a', store, tag: 'old' };
    expect(await step(ask, tools)).toEqual({ do: 'remove', id: 'a' });
    expect([s.copies.size, s.tags.size]).toEqual([0, 0]);
    expect(await step(ask, tools)).toEqual({ do: 'remove', id: 'a' });
  });

  it('does not call a copy deleted that is still there', async () => {
    const { s, tools } = setUp();
    const { store } = (await step({ do: 'open', tag: 'old' }, tools)) as { store: number };
    s.keeps = true;
    await expect(step({ do: 'remove', id: 'a', store, tag: 'old' }, tools)).rejects.toThrow('a deleted copy is still there');
  });

  it('tells the watcher outside good or not, and nothing else', async () => {
    const { told, tools } = setUp();
    expect(await step({ do: 'ping', good: true }, tools)).toEqual({ do: 'ping', told: true });
    await step({ do: 'ping', good: false }, tools);
    expect(told).toEqual([true, false]);
  });

  it('a wrong key or a store that is away: short words, no name, no address, no key', async () => {
    const wrong = setUp('another-key').tools;
    await expect(step({ do: 'open', tag: 'x' }, wrong)).rejects.toThrow(/^the store answered 401 \(open\)$/);
    const { s, tools } = setUp();
    s.down = true;
    await expect(step({ do: 'open', tag: 'x' }, tools)).rejects.toThrow(/^the store could not be reached$/);
  });

  it('numbers the files', () => {
    expect([fileName(0), fileName(12)]).toEqual(['n0000.locked', 'n0012.locked']);
  });
});
