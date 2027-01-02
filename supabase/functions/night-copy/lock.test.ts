/** @jest-environment node */
// What the nightly copy locks is opened here with the real openssl, with a key pair made for this test only.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { certificate, gzip, lock, sha256 } from './lock';

let dir: string;
const pair = (name: string, subject: string) =>
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', subject, '-keyout', join(dir, `${name}.key`), '-out', join(dir, `${name}.crt`)], { stdio: 'pipe' });
const open = (file: string, name = 'owner') =>
  execFileSync('openssl', ['cms', '-decrypt', '-binary', '-inform', 'DER', '-in', file, '-inkey', join(dir, `${name}.key`)], { stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 });
const bytes = (b: Buffer) => new Uint8Array(b) as Uint8Array<ArrayBuffer>;
const owner = () => readFileSync(join(dir, 'owner.crt'), 'utf8');

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'lock-'));
  pair('owner', '/CN=Made Up Owner');
  pair('other', '/CN=Somebody Else');
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('the lock of the nightly copy', () => {
  it.each([0, 1, 100, 127, 128, 255, 256, 65_535, 65_536, 5_000_000])('opens with the owner’s key: %i bytes', async (n) => {
    const plain = bytes(randomBytes(n));
    const file = join(dir, `a${n}.locked`);
    writeFileSync(file, await lock(plain, owner()));
    expect(open(file).equals(Buffer.from(plain))).toBe(true);
  });

  it('packs the text, and it comes back letter for letter', async () => {
    const text = 'public.customers\t{"name":"مريم","note":"é ñ 😀"}\n'.repeat(5000);
    const packed = await gzip(new TextEncoder().encode(text));
    const file = join(dir, 'b.locked');
    const locked = await lock(packed, owner());
    writeFileSync(file, locked);
    expect(gunzipSync(open(file)).toString('utf8')).toBe(text);
    expect(Buffer.from(locked).includes(Buffer.from('customers'))).toBe(false);
  });

  it('does not open with another key, nor after one letter changed', async () => {
    const locked = await lock(bytes(Buffer.from('a line of data')), owner());
    const file = join(dir, 'c.locked');
    writeFileSync(file, locked);
    expect(() => open(file, 'other')).toThrow();
    locked[locked.length - 20]! ^= 1;
    writeFileSync(file, locked);
    expect(() => open(file)).toThrow();
  });

  it('is never the same twice', async () => {
    const plain = bytes(Buffer.from('the same'));
    expect(await sha256(await lock(plain, owner()))).not.toBe(await sha256(await lock(plain, owner())));
  });

  it('reads the certificate, and stops at anything else', async () => {
    expect(certificate(owner()).key.length).toBeGreaterThan(200);
    expect(() => certificate('not a lock')).toThrow('no certificate');
  });

  it('takes the same fingerprint as everybody', async () => {
    expect(await sha256(bytes(Buffer.from('x')))).toBe(createHash('sha256').update('x').digest('hex'));
  });
});
