import { visitWork } from './api';

const line = (name_snapshot: string, who?: string, kind = 'service') => ({ kind, name_snapshot, employees: who ? { full_name: who } : null });

it('names the services and who did them, each once; products only when nothing else was sold', () => {
  expect(visitWork([line('Haircut', 'Adam'), line('Shave', 'Adam'), line('Haircut', 'Omar'), line('Hair Wax', undefined, 'product')])).toBe('Haircut, Shave · Adam, Omar');
  expect(visitWork([line('Hair Wax', undefined, 'product')])).toBe('Hair Wax');
  expect(visitWork([])).toBe('');
});
