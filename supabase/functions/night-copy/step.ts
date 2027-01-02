// One step of the nightly locked copy: what the database asks for, done once. No imports that only the server has, so
// the app's tests can check it too (step.test.ts).
import { gzip, lock, sha256 } from './lock.ts';
import type { Store } from './store.ts';

export type Ask =
  | { do: 'open'; tag: string }
  | { do: 'rows' | 'pictures' | 'seal'; store: number; n: number; body: string; print?: string }
  | { do: 'check'; store: number; files: [asset: number, size: number, print: string][] }
  | { do: 'ping'; good: boolean }
  | { do: 'remove'; id: string; store: number; tag: string };

export interface Tools {
  store: Store;
  /** The owner's public lock. */
  owner: string;
  /** A logo from its public address. */
  picture: (bucket: string, name: string) => Promise<Uint8Array>;
  /** Tells the watcher outside: good or not. No data goes with it. */
  tell: (good: boolean) => Promise<boolean>;
}

const base64 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return btoa(s);
};

/** The name says nothing: a number only. 0 is the list of all parts. */
export const fileName = (n: number) => `n${String(n).padStart(4, '0')}.locked`;

export async function step(ask: Ask, tools: Tools): Promise<Record<string, unknown>> {
  if (ask.do === 'open') return { do: 'open', store: await tools.store.open(ask.tag) };
  if (ask.do === 'ping') return { do: 'ping', told: await tools.tell(ask.good) };
  if (ask.do === 'remove') {
    await tools.store.remove(ask.store, ask.tag);
    return { do: 'remove', id: ask.id };
  }
  if (ask.do === 'check') {
    // Every part was read back when it was saved. Here once more all together, with the fingerprint the store itself gives.
    const there = new Map((await tools.store.list(ask.store)).map((f) => [f.asset, f]));
    if (there.size !== ask.files.length || ask.files.some(([asset, size]) => there.get(asset)?.size !== size)) throw new Error('a part is missing in the store');
    if (ask.files.some(([asset, , print]) => (there.get(asset)!.print ?? print) !== print)) throw new Error('a saved part is not the same');
    return { do: 'check' };
  }
  let plain = new TextEncoder().encode(ask.body);
  if (ask.do !== 'seal' && (await sha256(plain)) !== ask.print) throw new Error('a part changed on the way');
  if (ask.do === 'pictures') {
    const list = JSON.parse(ask.body) as { bucket: string; name: string; type: string | null; bytes: number }[];
    const files = [];
    for (const p of list) {
      const data = await tools.picture(p.bucket, p.name);
      if (data.length !== p.bytes) throw new Error('a logo has another size');
      files.push({ ...p, data: base64(data) });
    }
    plain = new TextEncoder().encode(JSON.stringify(files));
  }
  const locked = await lock(await gzip(plain), tools.owner);
  const print = await sha256(locked);
  const saved = await tools.store.save(ask.store, fileName(ask.n), locked);
  // Read back and compared, before it counts.
  const back = await tools.store.read(saved.asset);
  if (saved.size !== locked.length || (await sha256(back)) !== print) throw new Error('a saved part is not the same');
  return { do: ask.do, n: ask.n, asset: saved.asset, size: locked.length, locked: print };
}
