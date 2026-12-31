/**
 * Which column is what. A guess from the heading only; the owner sees it with three real values and can change it.
 * The exact headings of Fresha and Booksy still need a real export to confirm, so nothing depends on them.
 */
import { BALANCE_FIELDS, balanceHeading, guessBalance, guessBalanceKind, isBalance, type BalanceField, type BalanceKind } from './balanceColumns';
import { simple } from './headings';

export type ImportKind = 'customers' | 'services' | 'bookings' | BalanceKind;
export type Field =
  | BalanceField
  | 'name' | 'firstName' | 'lastName' | 'phone' | 'dialCode' | 'email' | 'birthday' | 'notes' | 'tags' | 'offers'
  | 'service' | 'category' | 'price' | 'duration' | 'date' | 'time' | 'staff' | 'status';
/** Never imported, whatever it holds: the owner is told the column was left out. */
export type Refused = 'card' | 'password' | 'review' | 'health';
export type Guess = { field: Field } | { refused: Refused } | null;

export const FIELDS: Record<ImportKind, readonly Field[]> = {
  customers: ['name', 'firstName', 'lastName', 'phone', 'dialCode', 'email', 'birthday', 'notes', 'tags', 'offers'],
  services: ['service', 'category', 'price', 'duration'],
  bookings: ['date', 'time', 'name', 'firstName', 'lastName', 'phone', 'dialCode', 'email', 'service', 'staff', 'price', 'duration', 'status', 'notes'],
  ...BALANCE_FIELDS,
};

const REFUSED: [Refused, RegExp][] = [
  ['card', /\b(credit|debit|payment|bank|saved)? ?cards? ?(number|no|num|holder|expiry|details|on file)\b|(?<!(gift|loyalty|member|membership) )\b(cards?|cvv|cvc|iban|expiry date)$|^(cvv|cvc)|رقم البطاقة/],
  ['password', /\b(password|passcode|pin code|pwd)\b|كلمة (المرور|السر)/],
  ['review', /\b(reviews?|ratings?|stars|feedback)\b|تقييم/],
  // Saloqo keeps no health details of a person.
  ['health', /^allerg(y|ies)( details| notes)?$|^(الحساسية|حساسية)$|^एलर्जी$|^الرجی$|^alergias?$/],
];

// The whole heading, in order: the first that fits wins. English, Arabic, Hindi, Urdu, French, Spanish and Portuguese.
const WORDS: [Field, RegExp][] = [
  ['firstName', /^(client |customer )?(first|given|fore) ?names?$|^الاسم الاول$|^prenom$|^nombre de pila$/],
  ['lastName', /^(client |customer )?(last|family|sur) ?names?$|^surname$|^اسم العائلة$|^nom de famille$|^apellidos?$|^sobrenome$/],
  ['dialCode', /^(country|dial(ing)?|phone|isd) (code|prefix)$|^prefix$|^رمز الدولة$/],
  ['phone', /^(primary |client |customer |contact )?(mobile|phone|telephone|tel|cell|whatsapp|contact)( ?(phone|number|no|num|1))?$|^(رقم )?(الهاتف|الجوال|الموبايل|هاتف|جوال|موبايل)( المحمول)?$|^(मोबाइल|फ़ोन|फोन)( नंबर)?$|^(موبائل|فون)( نمبر)?$|^telefono?( movil)?$|^telefone$|^celular$|^portable$/],
  ['email', /^(client |customer |primary )?e ?mail( address| id)?$|^(البريد الالكتروني|البريد الإلكتروني|ايميل)$|^ईमेल$|^ای میل$|^correo( electronico)?$|^courriel$/],
  ['birthday', /^(client |customer )?(birthday|birth ?date|date of birth|dob|bday)$|^تاريخ (الميلاد|ميلاد)$|^जन्म ?तिथि$|^تاریخ پیدائش$|^date de naissance$|^fecha de nacimiento$|^data de nascimento$/],
  ['offers', /^(accepts?|allows?|receives?) (sms |email )?(marketing|offers)$|marketing (consent|opt ?in|notifications|permission)|^(newsletter|opt ?in|marketing|offers)$/],
  ['status', /^(appointment |booking )?status$|^(الحالة|حالة الحجز)$|^स्थिति$|^estado$|^statut$/],
  ['staff', /^(staff|team|employee|stylist|barber|provider|therapist|resource|with)( member)?( name)?$|^(الموظف|الحلاق|المصفف|اسم الموظف)$|^स्टाफ$|^(empleado|employe|profissional)$/],
  ['category', /^(service |menu )?(category|group|type)( name)?$|^(الفئة|التصنيف|القسم)$|^श्रेणी$|^categor(ia|ie)$/],
  ['duration', /^(service )?(duration|length)( mins?| minutes| min)?$|^(minutes|mins)$|^(المدة|المدة بالدقائق)$|^अवधि$|^(duracion|duree|duracao)$/],
  ['price', /^(service |retail |net |gross |total )?(price|cost|amount|sales?|value|total)( aed| gbp| inr| sar| usd| eur| from)?$|^(السعر|المبلغ|سعر)$|^(कीमत|मूल्य)$|^قیمت$|^(precio|prix|preco|valor)$/],
  ['time', /^(start |appointment |booking |scheduled )?time$|^(الوقت|وقت الحجز)$|^समय$|^وقت$|^(hora|heure)$/],
  ['date', /^(start |appointment |booking |scheduled |visit )?(date|day)( and time| time)?$|^scheduled (for|at|on)$|^(start|starts at|when)$|^(التاريخ|تاريخ الحجز)$|^(तारीख|दिनांक)$|^تاریخ$|^(fecha|data)$/],
  ['service', /^(service|treatment|item|menu item)s?( name| title)?$|^(الخدمة|اسم الخدمة|الخدمات)$|^सेवा$|^(سروس|خدمت)$|^(servicio|servico)s?$/],
  ['tags', /^(client |customer )?(tags?|labels?|groups?)$|^(الوسوم|وسوم)$|^etiquetas?$/],
  ['notes', /^(client |customer |appointment |booking |internal |staff )?(notes?|comments?|remarks?|info(rmation)?)$|^(ملاحظات|ملاحظة)$|^(नोट्स|टिप्पणी)$|^نوٹس?$|^(notas?|remarques?|observacoes)$/],
  ['name', /^(client|customer|full|contact|guest|patient)?s? ?(full )?names?$|^(client|customer)$|^(الاسم|اسم العميل|اسم الزبون|الاسم الكامل)$|^(नाम|ग्राहक का नाम)$|^نام$|^(nombre|nom|nome)( completo| complet)?$/],
];

export function guessColumn(heading: string): Guess {
  const h = simple(heading);
  if (!h) return null;
  for (const [refused, words] of REFUSED) if (words.test(h)) return { refused };
  for (const [field, words] of WORDS) if (words.test(h)) return { field };
  return null;
}
export const looksLikeHeading = (cell: string) => cell.length <= 60 && (guessColumn(cell) !== null || balanceHeading(cell));

/** A value that is a payment card number (Luhn), whatever its column is called. Phones have fewer digits or a +. */
export function looksLikeCard(value: string): boolean {
  if (!/^\d[\d -]{13,22}$/.test(value.trim())) return false;
  const digits = value.replace(/\D/g, '');
  if (digits.length < 14 || digits.length > 19 || digits.startsWith('00')) return false;
  let sum = 0;
  [...digits].reverse().forEach((d, i) => {
    const n = Number(d) * (i % 2 ? 2 : 1);
    sum += n > 9 ? n - 9 : n;
  });
  return sum % 10 === 0;
}

export interface Match {
  /** One entry a column: the field, or nothing (left out). Each field at most once. */
  fields: (Field | null)[];
  refused: { column: number; why: Refused }[];
}

export function matchColumns(kind: ImportKind, headings: readonly string[], rows: readonly (readonly string[])[]): Match {
  const taken = new Set<Field>();
  const refused: Match['refused'] = [];
  const fields = headings.map((heading, column) => {
    // A gift card's number is its code here, not a payment card; its values are still checked below.
    const own = isBalance(kind) ? guessBalance(kind, heading) : null;
    const guess = own ? { field: own } : guessColumn(heading);
    const values = rows.slice(0, 200).map((r) => r[column] ?? '').filter(Boolean);
    const cards = values.filter(looksLikeCard).length;
    if (guess && 'refused' in guess) {
      refused.push({ column, why: guess.refused });
      return null;
    }
    if (cards > 0 && cards * 2 >= values.length && !(guess && guess.field === 'phone')) {
      refused.push({ column, why: 'card' });
      return null;
    }
    let field = guess?.field ?? null;
    // In a service list "Name" is the service's name.
    if (kind === 'services' && field === 'name') field = 'service';
    if (!field || taken.has(field) || !FIELDS[kind].includes(field)) return null;
    taken.add(field);
    return field;
  });
  return { fields, refused };
}

/** What a file most likely is; the owner confirms. */
export function guessKind(headings: readonly string[], balances = false): ImportKind | null {
  const balance = balances ? guessBalanceKind(headings) : null;
  if (balance) return balance;
  const found = new Set(headings.map(guessColumn).flatMap((g) => (g && 'field' in g ? [g.field] : [])));
  const person = found.has('name') || found.has('firstName') || found.has('phone');
  if (found.has('date') && (person || found.has('service'))) return 'bookings';
  if ((found.has('price') || found.has('duration')) && !found.has('phone') && !found.has('email')) return 'services';
  return person ? 'customers' : null;
}
