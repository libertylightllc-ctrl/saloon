/**
 * The company under every email (still-open brief of 29 Nov 2026, Part 1.2): its name and address, the Arabic ones in
 * an Arabic email, nothing while no name is set; replies to the support email when one is set. A made-up company.
 */
import { companyFooter, replyAddress, withCompany } from './companyFooter';

const company = {
  company_name: 'Cedar Labs FZ-LLC',
  company_name_ar: 'سيدار لابز ش.م.ح',
  company_address: 'Office 1, Building A, Example Free Zone, Dubai',
  company_address_ar: 'مكتب 1، مبنى A، منطقة حرة تجريبية، دبي',
  support_email: 'help@cedarlabs.example',
};

it('puts the name and address under the email, after a blank line', () => {
  expect(withCompany('Hello.', company)).toBe('Hello.\n\n—\nCedar Labs FZ-LLC\nOffice 1, Building A, Example Free Zone, Dubai');
});

it('uses the Arabic name and address in an Arabic email, the English ones when they are empty', () => {
  expect(companyFooter(company, 'ar')).toBe('—\nسيدار لابز ش.م.ح\nمكتب 1، مبنى A، منطقة حرة تجريبية، دبي');
  expect(companyFooter({ ...company, company_name_ar: ' ', company_address_ar: '' }, 'ar')).toBe(
    '—\nCedar Labs FZ-LLC\nOffice 1, Building A, Example Free Zone, Dubai',
  );
  expect(companyFooter(company, 'fr')).toBe('—\nCedar Labs FZ-LLC\nOffice 1, Building A, Example Free Zone, Dubai');
});

it('leaves the address out when it is empty, and adds nothing without a name', () => {
  expect(companyFooter({ ...company, company_address: '' })).toBe('—\nCedar Labs FZ-LLC');
  expect(withCompany('Hello.', { ...company, company_name: '', company_name_ar: '' })).toBe('Hello.');
  expect(withCompany('Hello.', null)).toBe('Hello.');
});

it('sends replies to the support email, else the usual address', () => {
  expect(replyAddress(company, 'hello@saloqo.com')).toBe('help@cedarlabs.example');
  expect(replyAddress({ ...company, support_email: '' }, 'hello@saloqo.com')).toBe('hello@saloqo.com');
  expect(replyAddress(null, 'hello@saloqo.com')).toBe('hello@saloqo.com');
});
