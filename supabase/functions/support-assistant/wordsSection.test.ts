import { appWordsSection, wordLanguages } from './wordsSection';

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

  it('gives the words for closing the day, step by step', () => {
    expect(section).toContain('Close Day (the button on Home) = إغلاق اليوم');
    expect(section).toContain('Cash Closing = إغلاق الصندوق');
    expect(section).toContain('Submit For Approval = إرسال للاعتماد');
    expect(section).toContain('Close Day (the button on Home) = दिन बंद करें');
    expect(section).toContain('Submit For Approval = मंज़ूरी के लिए भेजें');
    expect(section).toContain('Approve Closing = क्लोज़िंग मंज़ूर करें');
  });

  it('has a word for every key in every language', () => {
    expect(section).not.toMatch(/= (undefined|null)\b/);
  });

  it('gives one conversation only the languages it needs', () => {
    expect(wordLanguages('en', 'How do I close the day?')).toEqual([]);
    expect(wordLanguages('en', 'كيف أغلق اليوم؟')).toEqual(['ar']);
    expect(wordLanguages('en', 'میں دن کیسے بند کروں؟')).toEqual(['ur']);
    expect(wordLanguages('en', 'मैं दिन कैसे बंद करूँ?')).toEqual(['hi']);
    expect(wordLanguages('es', '¿Cómo cierro el día?')).toEqual(['es']);
    expect(wordLanguages('ar', 'كيف أغلق اليوم؟')).toEqual(['ar']);
    expect(wordLanguages('fr', 'मैं दिन कैसे बंद करूँ?')).toEqual(['fr', 'hi']);
    expect(wordLanguages(undefined, 'hello')).toEqual([]);
    const hindi = appWordsSection(['hi']);
    expect(hindi).toContain('Close Day (the button on Home) = दिन बंद करें');
    expect(hindi).not.toContain('إغلاق اليوم =');
    expect(hindi).not.toContain('## Arabic');
    expect(appWordsSection([])).not.toContain('##');
  });
});
