// Local stand-in for the push services (the local stack's PUSH_ENDPOINT). Never deployed to the hosted project; there
// send-push talks to Expo and to the browsers' own push services.
//   - POST /push-sink: answers like Expo does, one ticket per message.
//   - POST /push-sink/web/<name>?p=<public key>&d=<private key>&a=<auth>: a browser's push service (website
//     notifications). It checks what a real one checks (the VAPID signature for this address, the encoding, a TTL)
//     and, given the test browser's own keys in the address, reads the message as the browser would.
//     /push-sink/web/gone/… answers 410 like a browser that unsubscribed; /web/error/… answers 500; /web/slow/… takes
//     3 seconds; /web/silent/… does not answer for 20 seconds; /web/from-<time in ms>/… answers 500 until that time.
import { checkVapid, decryptPayload } from '../_shared/webPush.ts';

const ORIGIN = 'http://kong:8000';

async function webPush(req: Request, url: URL): Promise<Response> {
  if (url.pathname.includes('/web/gone/')) return new Response('gone', { status: 410 });
  if (url.pathname.includes('/web/error/')) return new Response('broken', { status: 500 });
  if (url.pathname.includes('/web/slow/')) await new Promise((r) => setTimeout(r, 3_000));
  if (url.pathname.includes('/web/silent/')) await new Promise((r) => setTimeout(r, 20_000));
  const from = /\/web\/from-(\d+)\//.exec(url.pathname);
  if (from && Date.now() < Number(from[1])) return new Response('broken', { status: 500 });
  const vapid = await checkVapid(req.headers.get('Authorization') ?? '', ORIGIN).catch(() => false);
  if (!vapid) return new Response('bad VAPID', { status: 403 });
  if (req.headers.get('Content-Encoding') !== 'aes128gcm' || !req.headers.get('TTL')) {
    return new Response('bad headers', { status: 400 });
  }
  // As Apple does.
  if (req.headers.get('Topic')) return Response.json({ reason: 'BadWebPushTopic' }, { status: 400 });
  const body = new Uint8Array(await req.arrayBuffer());
  const p = url.searchParams.get('p');
  const d = url.searchParams.get('d');
  const a = url.searchParams.get('a');
  if (p && d && a) {
    try {
      const text = new TextDecoder().decode(await decryptPayload(body, { publicKey: p, privateKey: d, auth: a }));
      const message = JSON.parse(text) as { title?: unknown; url?: unknown };
      if (typeof message.title !== 'string' || typeof message.url !== 'string') throw new Error('no title or url');
    } catch (e) {
      return new Response(`cannot read: ${String(e)}`, { status: 400 });
    }
  }
  return new Response(null, { status: 201, headers: { 'apns-id': crypto.randomUUID(), Location: `${ORIGIN}/private-message-address` } });
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (url.pathname.includes('/push-sink/web/')) return webPush(req, url);
  const messages = (await req.json().catch(() => [])) as { to?: string }[];
  const data = messages.map((m) =>
    typeof m.to === 'string' && /^Expo(nent)?PushToken\[.+\]$/.test(m.to)
      ? { status: 'ok', id: crypto.randomUUID() }
      : { status: 'error', message: 'not a push token', details: { error: 'DeviceNotRegistered' } },
  );
  return new Response(JSON.stringify({ data }), { headers: { 'Content-Type': 'application/json' } });
});
