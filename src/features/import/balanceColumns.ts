/**
 * Opening balances (Release 5B): the columns of a stock list, a gift card list and a list of packages with visits left.
 * Whole headings only, in the seven languages; the owner sees each column with three real values and can change it.
 */
import type { Field, ImportKind } from './columns';
import { simple } from './headings';

export type BalanceKind = 'stock' | 'gift_cards' | 'packages';
export const BALANCE_KINDS: readonly BalanceKind[] = ['stock', 'gift_cards', 'packages'];
export const isBalance = (kind: ImportKind | null | undefined): kind is BalanceKind => BALANCE_KINDS.includes(kind as BalanceKind);

export type BalanceField =
  | 'product' | 'qty' | 'cost' | 'sellPrice' | 'reorder' | 'unit' | 'use'
  | 'balance' | 'code' | 'ends' | 'packageName' | 'visits' | 'value';

const PERSON = ['name', 'firstName', 'lastName', 'phone', 'dialCode', 'email'] as const;
export const BALANCE_FIELDS: Record<BalanceKind, readonly Field[]> = {
  stock: ['product', 'qty', 'cost', 'sellPrice', 'reorder', 'unit', 'use'],
  gift_cards: ['balance', 'code', 'ends', ...PERSON],
  packages: ['service', 'visits', 'packageName', 'value', 'ends', ...PERSON],
};
/** Without these the file can't come in. A customer's name may be in one column or two. */
export const BALANCE_NEEDS: Record<BalanceKind, readonly Field[]> = {
  stock: ['product', 'qty'],
  gift_cards: ['balance'],
  packages: ['name', 'service', 'visits'],
};
/** An empty sheet to fill in: the headings that are always understood. */
export const BLANK_SHEETS: Record<BalanceKind | 'services', readonly string[]> = {
  services: ['Service', 'Category', 'Price', 'Minutes'],
  stock: ['Product', 'Quantity', 'Cost', 'Selling Price', 'Reorder Level', 'Unit'],
  gift_cards: ['Gift Card Code', 'Balance', 'Name', 'Phone', 'Last Day'],
  packages: ['Customer', 'Phone', 'Package', 'Service', 'Visits Left', 'Value Left', 'Last Day'],
};

const ENDS = [
  'last day', 'expiry', 'expiry date', 'expires', 'expires on', 'expiration', 'expiration date', 'valid until', 'valid till', 'valid to', 'end date', 'ends', 'ends on',
  'تاريخ الانتهاء', 'صالح حتى', 'اخر يوم', 'आखिरी दिन', 'समाप्ति तिथि', 'अंतिम तिथि', 'آخری دن', 'میعاد', 'تاریخ اختتام',
  'dernier jour', "date d'expiration", 'expire le', 'valable jusqu au', 'date de fin', 'ultimo dia', 'fecha de vencimiento', 'vence', 'valido hasta', 'caducidad', 'validade', 'valido ate', 'vencimento',
];
type Words = readonly [Field, readonly string[]][];
const WORDS: Record<BalanceKind, Words> = {
  stock: [
    ['product', [
      'product', 'products', 'product name', 'item', 'items', 'item name', 'stock item', 'name', 'title', 'description', 'product title',
      'المنتج', 'المنتجات', 'اسم المنتج', 'الصنف', 'اسم الصنف', 'الاسم', 'उत्पाद', 'उत्पाद का नाम', 'सामान', 'नाम', 'پروڈکٹ', 'پروڈکٹ کا نام', 'چیز', 'نام',
      'produit', 'nom du produit', 'article', 'nom', 'producto', 'nombre del producto', 'nombre', 'produto', 'nome do produto', 'nome',
    ]],
    ['unit', ['unit', 'unit of measure', 'uom', 'measure', 'الوحدة', 'इकाई', 'یونٹ', 'unite', 'unidad', 'unidade']],
    ['qty', [
      'qty', 'quantity', 'stock', 'stock level', 'current stock', 'stock quantity', 'stock on hand', 'quantity on hand', 'on hand', 'in stock', 'quantity in stock', 'units', 'units in stock',
      'units left', 'how many', 'available', 'available stock', 'count', 'الكمية', 'المخزون', 'العدد', 'الكمية المتوفرة', 'मात्रा', 'स्टॉक', 'संख्या', 'مقدار', 'تعداد', 'اسٹاک',
      'quantite', 'quantite en stock', 'en stock', 'cantidad', 'existencias', 'cantidad en stock', 'quantidade', 'estoque', 'quantidade em estoque', 'em estoque',
    ]],
    ['cost', [
      'cost', 'cost price', 'unit cost', 'cost per unit', 'average cost', 'supply price', 'supply cost', 'purchase price', 'buying price', 'wholesale price',
      'التكلفة', 'سعر التكلفة', 'سعر الشراء', 'लागत', 'लागत मूल्य', 'खरीद मूल्य', 'لاگت', 'قیمت خرید', 'cout', 'cout unitaire', "prix d'achat", 'prix de revient',
      'costo', 'coste', 'costo unitario', 'precio de compra', 'precio de costo', 'custo', 'custo unitario', 'preco de compra', 'preco de custo',
    ]],
    ['sellPrice', [
      'price', 'selling price', 'sell price', 'retail price', 'sale price', 'sales price', 'unit price', 'retail', 'rrp', 'سعر البيع', 'السعر', 'बिक्री मूल्य', 'कीमत', 'मूल्य', 'قیمت فروخت', 'قیمت',
      'prix', 'prix de vente', 'precio', 'precio de venta', 'preco', 'preco de venda',
    ]],
    ['reorder', [
      'reorder level', 'reorder point', 're order level', 'reorder', 'low stock level', 'low stock', 'low stock alert', 'minimum', 'minimum stock', 'min stock', 'min', 'alert at',
      'حد اعادة الطلب', 'الحد الادنى', 'न्यूनतम स्टॉक', 'کم از کم اسٹاک', 'stock minimum', "seuil d'alerte", 'stock minimo', 'nivel de reposicion', 'estoque minimo',
    ]],
    ['use', ['type', 'product type', 'use', 'used for', 'kind', 'النوع', 'प्रकार', 'قسم', 'usage', 'tipo', 'uso']],
  ],
  gift_cards: [
    ['balance', [
      'balance', 'current balance', 'remaining balance', 'balance left', 'remaining', 'remaining value', 'amount left', 'money left', 'left', 'outstanding', 'outstanding balance', 'gift card balance', 'voucher balance', 'value left',
      'الرصيد', 'الرصيد المتبقي', 'المتبقي', 'बैलेंस', 'शेष राशि', 'बाकी', 'बाकी रकम', 'بیلنس', 'باقی رقم', 'باقی', 'solde', 'solde restant', 'reste', 'montant restant', 'saldo', 'saldo restante', 'restante',
    ]],
    ['code', [
      'code', 'gift card', 'gift card code', 'gift card number', 'gift card no', 'gift card id', 'card number', 'card no', 'card code', 'voucher', 'voucher code', 'voucher number', 'serial', 'serial number', 'number',
      'الرمز', 'الكود', 'رمز البطاقة', 'رقم البطاقة', 'رقم القسيمة', 'कोड', 'गिफ्ट कार्ड कोड', 'कार्ड नंबर', 'کوڈ', 'گفٹ کارڈ کوڈ', 'کارڈ نمبر',
      'code de la carte', 'numero de carte', 'carte cadeau', 'codigo', 'codigo de la tarjeta', 'numero de tarjeta', 'tarjeta de regalo', 'codigo do cartao', 'numero do cartao', 'cartao presente',
    ]],
    ['ends', ENDS],
    ['name', ['holder', 'card holder', 'owner', 'recipient', 'purchased by', 'bought by', 'purchaser', 'buyer', 'صاحب البطاقة', 'المشتري', 'खरीदार', 'خریدار', 'titulaire', 'acheteur', 'titular', 'comprador']],
  ],
  packages: [
    ['visits', [
      'visits left', 'sessions left', 'remaining sessions', 'remaining visits', 'sessions remaining', 'visits remaining', 'uses left', 'remaining uses', 'remaining', 'left', 'balance', 'sessions', 'visits', 'quantity left', 'qty left', 'quantity',
      'الزيارات المتبقية', 'الجلسات المتبقية', 'المتبقي', 'बाकी विज़िट', 'बाकी सत्र', 'शेष सत्र', 'باقی وزٹس', 'باقی سیشن', 'باقی',
      'visites restantes', 'seances restantes', 'visitas restantes', 'sesiones restantes', 'sessoes restantes',
    ]],
    ['value', [
      'value left', 'remaining value', 'value', 'amount left', 'remaining amount', 'money left', 'outstanding value', 'القيمة المتبقية', 'القيمة', 'बाकी मूल्य', 'باقی مالیت',
      'valeur restante', 'valeur', 'valor restante', 'valor',
    ]],
    ['packageName', [
      'package', 'package name', 'course', 'course name', 'bundle', 'plan', 'الباقة', 'اسم الباقة', 'पैकेज', 'पैकेज का नाम', 'پیکیج', 'پیکج', 'forfait', 'nom du forfait', 'paquete', 'nombre del paquete', 'pacote', 'nome do pacote',
    ]],
    ['ends', ENDS],
  ],
};
/** "Cost (AED)" is "cost". */
const plain = (heading: string) => simple(heading).replace(/ (aed|sar|qar|kwd|bhd|omr|inr|gbp|eur|usd|pkr)$/, '');
const LISTS = Object.fromEntries(
  Object.entries(WORDS).map(([kind, words]) => [kind, new Map([...words].reverse().flatMap(([field, all]) => all.map((w) => [simple(w), field] as const)))]),
) as Record<BalanceKind, Map<string, Field>>;

export const guessBalance = (kind: BalanceKind, heading: string): Field | null => LISTS[kind].get(plain(heading)) ?? null;
export const balanceHeading = (cell: string) => BALANCE_KINDS.some((k) => guessBalance(k, cell) !== null);

/** Only a clear sign: a customer list may well have a "Balance" or a "Visits" column. */
export function guessBalanceKind(headings: readonly string[]): BalanceKind | null {
  const all = headings.map(plain);
  const has = (kind: BalanceKind, field: Field, but: readonly string[] = []) => all.some((h) => LISTS[kind].get(h) === field && !but.includes(h));
  if (has('packages', 'visits', ['remaining', 'left', 'balance', 'sessions', 'visits', 'quantity', 'المتبقي', 'باقی'])) return 'packages';
  if (has('gift_cards', 'balance') && has('gift_cards', 'code', ['number', 'code', 'card number', 'card no'])) return 'gift_cards';
  return has('stock', 'product') && has('stock', 'qty', ['available', 'count']) ? 'stock' : null;
}
