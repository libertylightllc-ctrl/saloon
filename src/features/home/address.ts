/**
 * An address in the form its country writes it (Release 4): the fields to fill in, which of them are needed, and how it
 * reads on one line. Each country has its own list; any other country gets a short one that fits most places. The names
 * are kept with the address (customer_addresses.lines), so an address always reads the way it was typed.
 */
export type AddressField =
  | 'flat'
  | 'building'
  | 'number'
  | 'street'
  | 'landmark'
  | 'area'
  | 'district'
  | 'city'
  | 'state'
  | 'postcode';
/** The words for a field: the same field has another name in some countries (Emirate, Zip Code, CEP). */
export type AddressLabel =
  | AddressField
  | 'villa'
  | 'emirate'
  | 'town'
  | 'province'
  | 'zip'
  | 'pinCode'
  | 'cep'
  | 'complement'
  | 'floorDoor';

export interface FormatField {
  name: AddressField;
  label: AddressLabel;
  required?: boolean;
  /** Half a row, beside the next one. */
  half?: boolean;
  digits?: boolean;
}

const f = (name: AddressField, extra: Partial<Omit<FormatField, 'name'>> = {}): FormatField => ({
  name,
  label: name,
  ...extra,
});

const FORMATS: Record<string, FormatField[]> = {
  AE: [
    f('building', { label: 'villa', required: true }),
    f('flat', { half: true }),
    f('street', { half: true }),
    f('area', { required: true }),
    f('city', { label: 'emirate', required: true }),
  ],
  SA: [
    f('building', { required: true }),
    f('flat', { half: true }),
    f('street', { half: true, required: true }),
    f('district', { required: true }),
    f('city', { half: true, required: true }),
    f('postcode', { half: true, digits: true }),
  ],
  IN: [
    f('flat', { required: true }),
    f('building'),
    f('street', { required: true }),
    f('landmark'),
    f('area'),
    f('city', { half: true, required: true }),
    f('postcode', { label: 'pinCode', half: true, required: true, digits: true }),
    f('state'),
  ],
  GB: [
    f('street', { required: true }),
    f('flat'),
    f('city', { label: 'town', half: true, required: true }),
    f('postcode', { half: true, required: true }),
  ],
  US: [
    f('street', { required: true }),
    f('flat'),
    f('city', { required: true }),
    f('state', { half: true, required: true }),
    f('postcode', { label: 'zip', half: true, required: true, digits: true }),
  ],
  BR: [
    f('street', { required: true }),
    f('number', { half: true, required: true }),
    f('flat', { label: 'complement', half: true }),
    f('district', { required: true }),
    f('city', { half: true, required: true }),
    f('state', { half: true, required: true }),
    f('postcode', { label: 'cep', digits: true }),
  ],
  ES: [
    f('street', { required: true }),
    f('number', { half: true, required: true }),
    f('flat', { label: 'floorDoor', half: true }),
    f('postcode', { half: true, required: true, digits: true }),
    f('city', { half: true, required: true }),
    f('state', { label: 'province' }),
  ],
  ID: [
    f('street', { required: true }),
    f('number', { half: true }),
    f('landmark', { half: true }),
    f('district', { required: true }),
    f('city', { half: true, required: true }),
    f('postcode', { half: true, digits: true }),
  ],
};
const ANYWHERE: FormatField[] = [
  f('street', { required: true }),
  f('flat'),
  f('area'),
  f('city', { half: true, required: true }),
  f('postcode', { half: true }),
];

export type AddressLines = Partial<Record<string, string>>;

export interface Address {
  country_code: string;
  lines: AddressLines;
  note?: string | null;
  label?: string | null;
}

export const addressFormat = (country: string): FormatField[] => FORMATS[country] ?? ANYWHERE;

/** The needed fields still empty. */
export const missingFields = (country: string, lines: AddressLines): AddressField[] =>
  addressFormat(country)
    .filter((x) => x.required && !lines[x.name]?.trim())
    .map((x) => x.name);

/** Only what was typed, as it is saved. A UK postcode is written in capitals. */
export function cleanLines(country: string, lines: AddressLines): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { name } of addressFormat(country)) {
    const value = lines[name]?.trim();
    if (value) out[name] = name === 'postcode' ? value.toUpperCase() : value;
  }
  return out;
}

/** An address on one line, in its country's order; an empty one (a deleted customer's) gives ''. */
export function addressText(address: Address | null | undefined): string {
  const lines = address?.lines ?? {};
  const known = address ? addressFormat(address.country_code).map((x) => x.name as string) : [];
  const names = [...known, ...Object.keys(lines).filter((k) => !known.includes(k))];
  return names
    .map((k) => lines[k]?.trim())
    .filter(Boolean)
    .join(', ');
}
