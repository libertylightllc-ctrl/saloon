/**
 * Made-up files for the tests. Every person is invented. The numbers belong to nobody: UK ones are from the range Ofcom
 * keeps for films (07700 900xxx), the others have a pattern no network gives out. The headings of the Fresha and Booksy
 * files are what their help pages suggest, not copied from a real export.
 */
export const utf8 = (text: string) => new TextEncoder().encode(text);

export const FRESHA = `Client,First Name,Last Name,Mobile Number,Email,Date of Birth,Client Notes,Accepts marketing,Card number
Aisha Sample,Aisha,Sample,+971 50 000 0001,aisha@example.com,1990-04-23,"Likes the window seat, tea",Yes,
Omar Sample,Omar,Sample,0500000002,OMAR@example.com,,"Said ""short on the sides""",No,4111 1111 1111 1111
`;
export const BOOKSY = `Name;Phone;E-mail;Birthday;Tags;Reviews
Lina Sample;500000003;lina@example.com;23/04/1985;VIP, Bride;5
Yousef Sample;9.71E+11;;;;4
`;
export const ARABIC = [
  ['قائمة العملاء'], [],
  ['الاسم', 'رقم الجوال', 'تاريخ الميلاد', 'ملاحظات'],
  ['نورة مثال', '٠٥٠٠٠٠٠٠٠٤', '٢٣/٠٤/١٩٩٠', 'تفضل الصباح'],
  ['سالم مثال', 971500000005, new Date(Date.UTC(1988, 0, 31)), null],
];
export const INDIA = `नाम,मोबाइल नंबर\nAsha Example,00000 00001\nRavi Example,+91 90000 00002\nMeera Example,09000000003\n`;
export const UK = `Full name,Phone,Notes\nJo Example,+44 7700 900001,\nSam Example,07700 900002,"Two\nlines"\nAlex Example,0044 7700 900003,\n`;
export const VCF = `BEGIN:VCARD\r\nVERSION:3.0\r\nN:Sample;Huda;;;\r\nFN:Huda Sample\r\nTEL;TYPE=HOME:+971 4 000 0006\r\nitem1.TEL;TYPE=CELL:+971 50 000 0006\r\nEMAIL:huda@example.com\r\nBDAY:--0423\r\nNOTE:Long note that\r\n  goes on\\, here\r\nEND:VCARD\r
BEGIN:VCARD\r\nVERSION:2.1\r\nN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:;=D9=86=D9=88=\r\n=D8=B1;;;\r\nTEL;CELL:0500000007\r\nEND:VCARD\r\n`;
