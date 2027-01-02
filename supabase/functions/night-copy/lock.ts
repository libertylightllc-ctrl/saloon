// Locks a file with the owner's public lock (a certificate), so that only the owner's private key opens it: CMS
// (RFC 5083 and 5652) with AES-256-GCM, the key wrapped with RSA-OAEP. Opened with "openssl cms -decrypt". Nothing but
// the web's own crypto, so the app's tests can check it too (lock.test.ts).

type Bytes = Uint8Array<ArrayBuffer>;

export function join(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** One DER value: its tag, its length, its content. */
function der(tag: number, ...content: Uint8Array[]): Bytes {
  const length = content.reduce((n, p) => n + p.length, 0);
  const size: number[] = [];
  for (let n = length; n > 0; n = Math.floor(n / 256)) size.unshift(n % 256);
  return join(Uint8Array.from(length < 128 ? [tag, length] : [tag, 128 + size.length, ...size]), ...content);
}

function oid(text: string): Bytes {
  const [a, b, ...rest] = text.split('.').map(Number) as [number, number, ...number[]];
  const out = [a * 40 + b];
  for (const n of rest) {
    const seven = [n % 128];
    for (let m = Math.floor(n / 128); m > 0; m = Math.floor(m / 128)) seven.unshift((m % 128) + 128);
    out.push(...seven);
  }
  return der(0x06, Uint8Array.from(out));
}

/** The DER value at this place: where it starts, where its content starts and where it ends. */
function read(b: Uint8Array, at: number): { tag: number; from: number; body: number; to: number } {
  let length = b[at + 1]!;
  let body = at + 2;
  if (length >= 128) {
    const size = length - 128;
    length = 0;
    for (let i = 0; i < size; i++) length = length * 256 + b[body++]!;
  }
  return { tag: b[at]!, from: at, body, to: body + length };
}

/** What a certificate says: its number, who made it and its public key, each as it stands there. */
export function certificate(pem: string): { serial: Bytes; issuer: Bytes; key: Bytes } {
  const text = /-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/.exec(pem)?.[1];
  if (!text) throw new Error('no certificate');
  const b = Uint8Array.from(atob(text.replace(/\s/g, '')), (c) => c.charCodeAt(0));
  const tbs = read(b, read(b, 0).body);
  const fields: { tag: number; from: number; to: number }[] = [];
  for (let at = tbs.body; at < tbs.to; ) {
    const f = read(b, at);
    fields.push(f);
    at = f.to;
  }
  // The version comes first when it is written there.
  const first = fields[0]!.tag === 0xa0 ? 1 : 0;
  const part = (i: number) => b.slice(fields[first + i]!.from, fields[first + i]!.to);
  return { serial: part(0), issuer: part(2), key: part(5) };
}

const SHA256 = der(0x30, oid('2.16.840.1.101.3.4.2.1'), der(0x05));
const OAEP = der(0x30, oid('1.2.840.113549.1.1.7'), der(0x30, der(0xa0, SHA256), der(0xa1, der(0x30, oid('1.2.840.113549.1.1.8'), SHA256))));
const number = (n: number) => der(0x02, Uint8Array.from([n]));

export async function lock(plain: Bytes, pem: string): Promise<Bytes> {
  const owner = certificate(pem);
  const wrap = await crypto.subtle.importKey('spki', owner.key, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const aes = await crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, aes, plain));
  const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, wrap, secret));
  const recipient = der(0x30, number(0), der(0x30, owner.issuer, owner.serial), OAEP, der(0x04, wrapped));
  const method = der(0x30, oid('2.16.840.1.101.3.4.1.46'), der(0x30, der(0x04, nonce), number(16)));
  const content = der(0x30, oid('1.2.840.113549.1.7.1'), method, der(0x80, sealed.subarray(0, -16)));
  return der(0x30, oid('1.2.840.113549.1.9.16.1.23'), der(0xa0, der(0x30, number(0), der(0x31, recipient), content, der(0x04, sealed.subarray(-16)))));
}

export async function sha256(b: Bytes): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export async function gzip(b: Bytes): Promise<Bytes> {
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
