import { refusedRequest } from './refused';

const body = (mode?: unknown) => JSON.stringify({ eventType: 'checkout.completed', object: { id: 'ch_1', mode } });

describe('a card request that is turned away', () => {
  it('without a signature: not from Creem; who called and what it said', () => {
    expect(refusedRequest('', 'curl/8.7.1', body('prod'))).toEqual({
      refused: 'no_signature',
      detail: 'Refused: no signature',
      source: 'curl/8.7.1 · says live',
    });
    expect(refusedRequest('', 'curl/8.7.1', body('test')).source).toBe('curl/8.7.1 · says test');
  });

  it('with a wrong signature: a problem, and the signature is not kept', () => {
    const r = refusedRequest('abc123', 'Creem-Webhook/1.0', body('live'));
    expect(r).toEqual({ refused: 'wrong_signature', detail: 'Refused: the signature did not match', source: 'Creem-Webhook/1.0 · says live' });
    expect(JSON.stringify(r)).not.toContain('abc123');
  });

  it('nothing of what was sent is kept: no email, name, amount or number, wherever it stands', () => {
    const sent = { id: 'ch_9', mode: 'prod', order: { id: 'ord_9', amount: 12345, currency: 'AED' }, customer: { email: 'someone@example.test', name: 'Some One' } };
    const line = { detail: 'Refused: the signature did not match', source: 'Creem-Webhook/1.0 · says live' };
    expect(refusedRequest('abc123', 'Creem-Webhook/1.0', JSON.stringify({ eventType: 'checkout.completed', object: sent }))).toEqual({ refused: 'wrong_signature', ...line });
    for (const mode of ['someone@example.test', 12345, sent])
      expect(refusedRequest('abc123', 'Creem-Webhook/1.0', JSON.stringify({ object: { mode } })).source).toBe('Creem-Webhook/1.0 · says neither test nor live');
  });

  it('anything at all may be sent: it is still only written down', () => {
    for (const raw of ['', 'not json', 'null', '[]', '5', '{"object":null}', body(), body({ a: 1 })])
      expect(refusedRequest('', null, raw).source).toBe('no name given · says neither test nor live');
    expect(refusedRequest('', 'x'.repeat(5000), '').source.length).toBeLessThan(200);
  });
});
