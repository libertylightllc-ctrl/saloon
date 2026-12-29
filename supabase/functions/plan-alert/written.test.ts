import { writtenMessage, writtenOutcome } from './written';

const mail = { id: '1', to_email: 'mona@example.com', subject: 'Palm Salon', body: 'Hello Mona,\n\nTeam Saloqo', language: 'en' };

test('the words go as they were written', () => {
  expect(writtenMessage(mail)).toEqual({ subject: 'Palm Salon', text: 'Hello Mona,\n\nTeam Saloqo' });
});

test('taken, refused for good, or tried again', () => {
  expect(writtenOutcome(200)).toEqual({ outcome: 'handed', reason: null });
  for (const s of [400, 403, 422]) expect(writtenOutcome(s)).toEqual({ outcome: 'refused', reason: `answer_${s}` });
  // The day's free emails are used up (429), the service is down, or no answer.
  for (const s of [429, 409, 500, 503]) expect(writtenOutcome(s).outcome).toBe('again');
  expect(writtenOutcome(0)).toEqual({ outcome: 'again', reason: 'not_reached' });
});
