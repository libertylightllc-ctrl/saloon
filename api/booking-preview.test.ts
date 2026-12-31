/**
 * @jest-environment node
 */
import { GET } from './booking-preview';

const spa = '<!DOCTYPE html><html><head><title>Saloqo</title></head><body><div id="root"></div></body></html>';

// The database as visitors see it: River Road's current link, and the link it used before (owner's fix list, 1 Nov).
function database(pages: Record<string, unknown>, moved: Record<string, string>) {
  return jest.fn(async (url: string, init?: { body?: string }) => {
    if (url.endsWith('/spa.html')) return new Response(spa);
    const slug = JSON.parse(init?.body ?? '{}').p_slug as string;
    if (url.endsWith('/rpc/public_booking_page')) return Response.json(pages[slug] ?? null);
    if (url.endsWith('/rpc/public_booking_link')) return Response.json(moved[slug] ?? null);
    return new Response(null, { status: 404 });
  });
}

describe('a booking link opened by a browser, Google or WhatsApp (owner’s fix list D3)', () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://db.example.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon';
  });
  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('an old link is sent on to the current one for good (301)', async () => {
    jest.spyOn(global, 'fetch').mockImplementation(database({}, { 'rvier-road-beauty-parlour': 'river-road-beauty-parlourd' }) as never);
    const response = await GET(
      new Request('https://www.saloqo.com/api/booking-preview?slug=rvier-road-beauty-parlour', { headers: { 'user-agent': 'WhatsApp/2.23' } }),
    );
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('/b/river-road-beauty-parlourd');
  });

  it('the current link gets the page with the salon in it, listed under its own address', async () => {
    const red = { salon: { business_name: 'River Road', branch_name: 'Main', address: 'Al Wasl Road, Dubai', logo_path: null }, services: [{ name: 'Haircut' }] };
    jest.spyOn(global, 'fetch').mockImplementation(database({ 'river-road-beauty-parlourd': red }, {}) as never);
    const current = await GET(new Request('https://www.saloqo.com/api/booking-preview?slug=river-road-beauty-parlourd'));
    expect(current.status).toBe(200);
    const html = await current.text();
    expect(html).toContain('<title>Book at River Road, Dubai – Saloqo</title>');
    expect(html).toContain('<meta name="description" content="Book Haircut at River Road online. Free booking by Saloqo.">');
    expect(html).toContain('<link rel="canonical" href="https://www.saloqo.com/b/river-road-beauty-parlourd">');
    expect(html).not.toContain('noindex');
  });

  it('a link no salon has is a real "not found", not listed, with no address of its own (website fixes of 12 Dec, A1)', async () => {
    jest.spyOn(global, 'fetch').mockImplementation(database({}, {}) as never);
    for (const slug of ['zz-no-such-salon-98765', 'test', 'x', 'NOT VALID!']) {
      const response = await GET(new Request(`https://www.saloqo.com/api/booking-preview?slug=${encodeURIComponent(slug)}`));
      expect(response.status).toBe(404);
      expect(response.headers.get('location')).toBeNull();
      const html = await response.text();
      expect(html).toContain('<meta name="robots" content="noindex">');
      expect(html).not.toContain('rel="canonical"');
      expect(html).toContain('<div id="root"></div>');
      // Titled like any other missing page (/nope-123), not as Saloqo's home page (owner, 12 Dec).
      expect(html).toContain('<title>Page not found – Saloqo</title>');
      expect(html).toContain('<meta property="og:title" content="Page not found – Saloqo">');
      expect(html).toContain("<meta name=\"description\" content=\"We can&#39;t find a booking page at this link. Check the link, or ask the salon for its booking link.\">");
      expect(html).not.toContain('Saloqo: salon and barbershop app');
    }
  });

  it('a salon with nothing to book opens as usual but is not listed (A3)', async () => {
    const empty = { salon: { business_name: 'New Salon', branch_name: 'Main', address: null, logo_path: null }, services: [] };
    jest.spyOn(global, 'fetch').mockImplementation(database({ 'new-salon': empty }, {}) as never);
    const response = await GET(new Request('https://www.saloqo.com/api/booking-preview?slug=new-salon'));
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('<title>Book at New Salon, Main – Saloqo</title>');
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).not.toContain('rel="canonical"');
  });

  it('when the database cannot be asked: "try again soon" (503), never "not found"', async () => {
    jest.spyOn(global, 'fetch').mockImplementation((async (url: string) =>
      url.endsWith('/spa.html') ? new Response(spa) : new Response('down', { status: 500 })) as never);
    const response = await GET(new Request('https://www.saloqo.com/api/booking-preview?slug=river-road-beauty-parlourd'));
    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('120');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toContain('<meta name="robots" content="noindex">');
  });
});
