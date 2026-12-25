/** Every place that lists the salon types names Pet Grooming too, in every language (owner, 25 Dec 2026). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

it.each(['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'])('%s: the pilot form, the console and the question on the home page', (lang) => {
  const words = JSON.parse(read(`src/locales/${lang}.json`));
  const pets: string = words.auth.salonType.pets;
  expect(words.console.pilot.types.pets).toBe(pets);
  expect(words.auth.landing.faq.types.a.toLowerCase()).toContain(pets.toLowerCase());
});

it('the pilot form offers it, and the database and the email take it', () => {
  expect(read('scripts/site/pilot.mjs')).toMatch(/const TYPES = \[[^\]]*'pets'/);
  expect(read('supabase/migrations/20261227000208_pilot_pets.sql')).toContain("'pets'");
  expect(read('supabase/functions/plan-alert/pilot.ts')).toContain("pets: 'Pet Grooming Salon'");
});
