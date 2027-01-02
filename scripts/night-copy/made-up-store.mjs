// A made-up private store for the proof on a test machine: answers like the parts of GitHub that the nightly copy uses,
// and like the watcher outside. Saved files lie in the folder given. POST /_mode changes how it behaves.
//   node made-up-store.mjs <port> <folder>
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [port, folder] = [Number(process.argv[2]), process.argv[3]];
const copies = new Map();
const tags = new Set();
const pings = [];
let next = 1;
let mode = {};

createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    const url = new URL(req.url, 'http://x');
    const say = (status, value) => {
      res.writeHead(status, { 'Content-Type': Buffer.isBuffer(value) ? 'application/octet-stream' : 'application/json' });
      res.end(value === undefined || status === 204 ? undefined : Buffer.isBuffer(value) ? value : JSON.stringify(value));
    };
    if (url.pathname === '/_mode') return say(200, (mode = JSON.parse(body.toString() || '{}')));
    if (url.pathname === '/_seen') return say(200, { pings, copies: [...copies.values()].map((c) => ({ tag: c.tag, files: c.files.length })) });
    if (url.pathname.startsWith('/watcher')) return say(200, pings.push(url.pathname.endsWith('/fail') ? 'fail' : 'good'));
    if (mode.down) return say(503, {});
    if (req.headers.authorization !== 'Bearer local-store-key') return say(401, {});
    const path = url.pathname.replace('/repos/made/up', '');
    let m;
    if (path === '') return say(200, { private: !mode.open });
    if ((m = /^\/releases\/tags\/(.+)$/.exec(path))) {
      const hit = [...copies].find(([, c]) => c.tag === m[1]);
      return hit ? say(200, { id: hit[0] }) : say(404, {});
    }
    if (path === '/releases') {
      const tag = JSON.parse(body.toString()).tag_name;
      copies.set(next, { tag, files: [] });
      tags.add(tag);
      mkdirSync(join(folder, tag), { recursive: true });
      return say(201, { id: next++ });
    }
    if ((m = /^\/releases\/assets\/(\d+)$/.exec(path))) {
      for (const c of copies.values()) {
        const f = c.files.find((x) => x.id === Number(m[1]));
        if (!f) continue;
        if (req.method !== 'DELETE') return say(200, f.data);
        c.files = c.files.filter((x) => x !== f);
        rmSync(join(folder, c.tag, f.name), { force: true });
        return say(204);
      }
      return say(404, {});
    }
    if ((m = /^\/releases\/(\d+)\/assets$/.exec(path))) {
      const c = copies.get(Number(m[1]));
      if (!c) return say(404, {});
      if (req.method === 'GET') {
        const page = Number(url.searchParams.get('page'));
        const files = mode.lose ? c.files.slice(1) : c.files;
        return say(200, files.slice((page - 1) * 100, page * 100).map((f) => ({ id: f.id, name: f.name, size: f.data.length, digest: `sha256:${createHash('sha256').update(mode.swap ? 'other' : f.data).digest('hex')}` })));
      }
      if (mode.spoil) body[body.length - 5] ^= 1;
      const f = { id: next++, name: url.searchParams.get('name'), data: body };
      c.files.push(f);
      writeFileSync(join(folder, c.tag, f.name), body);
      return say(201, { id: f.id, size: body.length });
    }
    if ((m = /^\/releases\/(\d+)$/.exec(path))) {
      const c = copies.get(Number(m[1]));
      if (!c) return say(404, {});
      if (req.method === 'DELETE') {
        copies.delete(Number(m[1]));
        rmSync(join(folder, c.tag), { recursive: true, force: true });
      }
      return say(req.method === 'DELETE' ? 204 : 200, {});
    }
    if ((m = /^\/git\/refs\/tags\/(.+)$/.exec(path))) return say(tags.delete(m[1]) ? 204 : 422, {});
    return say(500, {});
  });
}).listen(port, '0.0.0.0', () => console.log(`made-up store on ${port}`));
