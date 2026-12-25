import { initI18n } from '@/lib/i18n';

import { rebookMessage, type DueParent } from './rebookApi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const pet = (name: string, branch_name = 'Marina Pets') => ({ id: name, name, kind: 'dog' as const, last_on: '2026-11-01', due_on: '2026-12-13', branch_id: branch_name, branch_name });
const row = (pets: DueParent['pets']): DueParent => ({ customer_id: 'c', customer_name: 'Omar', language: null, phone: '+971500000000', phone_hidden: false, pets });

beforeAll(() => initI18n('en'));

it('one message for all the pets of a customer, with how to say no to the next one', () => {
  const text = rebookMessage(row([pet('Rex'), pet('Luna')]), 'Paws Demo', null);
  expect(text).toContain('Omar');
  expect(text).toContain('Rex, Luna');
  expect(text).toContain('Marina Pets');
  expect(text.trim().endsWith("Tell us if you'd rather not get reminders.")).toBe(true);
});

it('pets of two branches: only the salon is named', () => {
  const text = rebookMessage(row([pet('Rex'), pet('Luna', 'Creek Pets')]), 'Paws Demo', null);
  expect(text).toContain('Paws Demo');
  expect(text).not.toMatch(/Marina|Creek/);
});
