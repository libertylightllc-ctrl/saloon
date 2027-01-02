// The private store for the nightly copies: files attached to a release of a private GitHub repository, never part of
// its history. Its name and its key are server secrets; neither is ever written to a log or an error. The address of
// the service can be another one on the local stack only (STORE_ENDPOINT).

export interface Store {
  /** Stops when the store is not private. Gives the number of the new, empty copy. */
  open(tag: string): Promise<number>;
  save(copy: number, name: string, file: Uint8Array<ArrayBuffer>): Promise<{ asset: number; size: number }>;
  read(asset: number): Promise<Uint8Array<ArrayBuffer>>;
  /** With the SHA-256 fingerprint the store made of each file. */
  list(copy: number): Promise<{ asset: number; size: number; print: string | null }[]>;
  /** Deletes a copy and looks: missing in the list and at the old addresses. */
  remove(copy: number, tag: string): Promise<void>;
}

type Get = typeof fetch;

export function githubStore(name: string, key: string, get: Get = fetch, api = 'https://api.github.com', uploads = 'https://uploads.github.com'): Store {
  const repo = `/repos/${name}`;
  const call = (url: string, init: RequestInit = {}) =>
    get(url, {
      ...init,
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'copy', ...init.headers },
    }).catch(() => {
      throw new Error('the store could not be reached');
    });
  const ok = async (what: string, r: Response) => {
    if (r.ok) return r;
    await r.body?.cancel();
    throw new Error(`the store answered ${r.status} (${what})`);
  };
  /** The attached files, all pages. */
  const files = async (copy: number) => {
    const out: { id: number; name: string; size: number; digest?: string | null }[] = [];
    for (let page = 1; ; page++) {
      const some = (await (await ok('list', await call(`${api}${repo}/releases/${copy}/assets?per_page=100&page=${page}`))).json()) as typeof out;
      out.push(...some);
      if (some.length < 100) return out;
    }
  };
  const drop = async (asset: number) => {
    const r = await call(`${api}${repo}/releases/assets/${asset}`, { method: 'DELETE' });
    await r.body?.cancel();
    if (!r.ok && r.status !== 404) throw new Error(`the store answered ${r.status} (delete a file)`);
  };
  const missing = async (path: string) => {
    const r = await call(`${api}${repo}${path}`);
    await r.body?.cancel();
    return r.status === 404;
  };

  return {
    async open(tag) {
      const about = (await (await ok('open', await call(api + repo))).json()) as { private?: boolean };
      if (about.private !== true) throw new Error('the store is not private');
      // A second try of this step: the copy made before is used.
      const before = await call(`${api}${repo}/releases/tags/${tag}`);
      if (before.ok) return ((await before.json()) as { id: number }).id;
      await before.body?.cancel();
      const made = await ok('new copy', await call(`${api}${repo}/releases`, { method: 'POST', body: JSON.stringify({ tag_name: tag, name: tag, body: 'Locked.' }) }));
      return ((await made.json()) as { id: number }).id;
    },
    async save(copy, file, content) {
      // A second try: what the first one left goes before.
      for (const f of await files(copy)) if (f.name === file) await drop(f.id);
      const r = await ok('save', await call(`${uploads}${repo}/releases/${copy}/assets?name=${file}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: content }));
      const made = (await r.json()) as { id: number; size: number };
      return { asset: made.id, size: made.size };
    },
    async read(asset) {
      const r = await ok('read', await call(`${api}${repo}/releases/assets/${asset}`, { headers: { Accept: 'application/octet-stream' } }));
      return new Uint8Array(await r.arrayBuffer());
    },
    async list(copy) {
      return (await files(copy)).map((f) => ({ asset: f.id, size: f.size, print: f.digest?.startsWith('sha256:') ? f.digest.slice(7) : null }));
    },
    async remove(copy, tag) {
      const there = (await missing(`/releases/${copy}`)) ? [] : await files(copy);
      for (const f of there) await drop(f.id);
      for (const path of [`/releases/${copy}`, `/git/refs/tags/${tag}`]) {
        const r = await call(`${api}${repo}${path}`, { method: 'DELETE' });
        await r.body?.cancel();
        // 404 and 422: already gone.
        if (!r.ok && r.status !== 404 && r.status !== 422) throw new Error(`the store answered ${r.status} (delete a copy)`);
      }
      const gone = [await missing(`/releases/${copy}`), await missing(`/releases/tags/${tag}`), ...(await Promise.all(there.slice(0, 5).map((f) => missing(`/releases/assets/${f.id}`))))];
      if (gone.includes(false)) throw new Error('a deleted copy is still there');
    },
  };
}
