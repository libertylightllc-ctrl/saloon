/**
 * Which database functions each help article's screens call, and which migrations changed a function after the articles
 * were last re-read (owner, 21 Dec 2026: an article must not describe behaviour that a newer migration changed). Used by
 * changes.test.ts only: it reads the source files, so it runs in Node, never in the app.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { pathOfFile } from './routes';

const RPC = /\brpc(?:<[^>]*>)?\(\s*['"]([a-z0-9_]+)['"]/g;
const FEATURE = /from '@\/features\/([a-zA-Z0-9_-]+)(\/[^']*)?'/g;

function files(dir: string, test: (f: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? files(full, test) : test(full) ? [full] : [];
  });
}

const code = (f: string) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f);
const matches = (re: RegExp, text: string) => [...text.matchAll(re)].map((m) => m[1]!);

/** Screen path ("/sales/[id]") → the app/ file that draws it. */
export function screenFiles(root: string): Map<string, string> {
  return new Map(
    files(join(root, 'app'), (f) => f.endsWith('.tsx') && !/\/[_+][^/]*$/.test(f)).map((f) => [
      pathOfFile(f.slice(root.length + 1)),
      f,
    ]),
  );
}

/** The database functions a screen can call: those in the feature folders its file imports, and in the api files
 *  those folders import from other features. */
export function screenFunctions(root: string, file: string): Set<string> {
  const read = (f: string) => readFileSync(f, 'utf8');
  const mods = new Set(matches(FEATURE, read(file)));
  const out = new Set<string>();
  const apis = new Set<string>();
  for (const mod of mods) {
    for (const f of files(join(root, 'src/features', mod), code)) {
      const text = read(f);
      matches(RPC, text).forEach((r) => out.add(r));
      for (const m of text.matchAll(FEATURE))
        if (m[2]?.startsWith('/api')) apis.add(`${m[1]}${m[2]}`);
    }
  }
  for (const api of apis) {
    const f = ['.ts', '.tsx'].map((x) => join(root, 'src/features', api + x)).find(existsSync);
    if (f) matches(RPC, read(f)).forEach((r) => out.add(r));
  }
  return out;
}

/** Migrations numbered above `after` (the last 3 digits of the file name) and the functions each creates or replaces. */
export function changedFunctions(root: string, after: number): { migration: number; fn: string }[] {
  return readdirSync(join(root, 'supabase/migrations'))
    .filter((f) => /^\d+_.*\.sql$/.test(f) && Number(f.slice(11, 14)) > after)
    .flatMap((f) =>
      matches(
        /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?"?([a-z0-9_]+)"?\s*\(/gi,
        readFileSync(join(root, 'supabase/migrations', f), 'utf8'),
      ).map((fn) => ({ migration: Number(f.slice(11, 14)), fn: fn.toLowerCase() })),
    );
}
