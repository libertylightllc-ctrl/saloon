import { appWordsSection } from './wordsSection';

describe('the help assistant’s word list', () => {
  const section = appWordsSection();

  it('gives the owner’s words for clocking in and out, walk-ins and approvals', () => {
    expect(section).toContain('Clock In = تسجيل الحضور');
    expect(section).toContain('Clock Out = تسجيل الانصراف');
    expect(section).toContain('Clock Out = ड्यूटी ख़त्म करें');
    expect(section).toContain('Clock Out = ڈیوٹی ختم کریں');
    expect(section).toContain('Walk-in (a customer without a booking) = بدون موعد');
    expect(section).toContain('Approve = Valider');
    expect(section).toContain('Staff = Equipe');
  });

  it('has a word for every key in every language', () => {
    expect(section).not.toMatch(/= (undefined|null)\b/);
  });
});
