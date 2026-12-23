/**
 * The starter list a new salon gets (seed_mode_catalogue): its categories, stock items, services and rooms, by the
 * English name the database keeps, in the other six languages. Setup sends the names in the owner's language with the
 * new salon (Batch 2, item 8, approved 14 Dec 2026); after that they are the salon's own names. The website's demo
 * salons use the same words (scripts/landing-shots/demo.ts).
 */
export const STARTER_LANGS = ['ar', 'hi', 'ur', 'es', 'fr', 'pt'] as const;
export type StarterLang = (typeof STARTER_LANGS)[number];

/** English → [ar, hi, ur, es, fr, pt]. */
export type StarterNames = Record<string, readonly [string, string, string, string, string, string]>;

export const CATEGORIES: StarterNames = {
  Hair: ['شعر', 'बाल', 'بال', 'Cabello', 'Cheveux', 'Cabelo'],
  Beard: ['لحية', 'दाढ़ी', 'داڑھی', 'Barba', 'Barbe', 'Barba'],
  Colour: ['صبغة', 'रंग', 'رنگ', 'Color', 'Couleur', 'Coloração'],
  Face: ['الوجه', 'चेहरा', 'چہرہ', 'Rostro', 'Visage', 'Rosto'],
  Massage: ['مساج', 'मालिश', 'مالش', 'Masaje', 'Massage', 'Massagem'],
  Nails: ['أظافر', 'नाखून', 'ناخن', 'Uñas', 'Ongles', 'Unhas'],
  Treatments: ['علاجات', 'ट्रीटमेंट', 'ٹریٹمنٹ', 'Tratamientos', 'Soins', 'Tratamentos'],
  'Lashes & Brows': ['رموش وحواجب', 'पलकें और भौंहें', 'پلکیں اور بھنویں', 'Pestañas y cejas', 'Cils et sourcils', 'Cílios e sobrancelhas'],
  'Skincare & Facials': ['العناية بالبشرة', 'स्किनकेयर', 'جلد کی دیکھ بھال', 'Cuidado facial', 'Soins du visage', 'Cuidados faciais'],
  Waxing: ['الشمع', 'वैक्सिंग', 'ویکسنگ', 'Depilación', 'Épilation', 'Depilação'],
  Facial: ['فيشل', 'फेशियल', 'فیشل', 'Faciales', 'Soins visage', 'Faciais'],
  Makeup: ['مكياج', 'मेकअप', 'میک اپ', 'Maquillaje', 'Maquillage', 'Maquiagem'],
  'Waxing & Threading': ['شمع وخيط', 'वैक्सिंग और थ्रेडिंग', 'ویکسنگ اور تھریڈنگ', 'Cera e hilo', 'Cire et fil', 'Cera e linha'],
  'Spa & Massage': ['سبا ومساج', 'स्पा और मालिश', 'سپا اور مالش', 'Spa y masaje', 'Spa et massage', 'Spa e massagem'],
  Bridal: ['العروس', 'ब्राइडल', 'دلہن', 'Novias', 'Mariée', 'Noivas'],
  'Bath & Coat': ['استحمام وفرو', 'बाथ और कोट', 'باتھ اور کوٹ', 'Baño y pelaje', 'Bain et pelage', 'Banho e pelagem'],
  Grooming: ['قص وعناية', 'ग्रूमिंग', 'گرومنگ', 'Peluquería', 'Toilettage', 'Tosa'],
  'Nails & Ears': ['أظافر وآذان', 'नाखून और कान', 'ناخن اور کان', 'Uñas y oídos', 'Griffes et oreilles', 'Unhas e ouvidos'],
};

export const SERVICES: StarterNames = {
  Haircut: ['قص الشعر', 'हेयरकट', 'ہیئر کٹ', 'Corte de pelo', 'Coupe', 'Corte de cabelo'],
  Shave: ['حلاقة', 'शेव', 'شیو', 'Afeitado', 'Rasage', 'Barbear'],
  'Beard Trim': ['تهذيب اللحية', 'दाढ़ी ट्रिम', 'داڑھی ٹرم', 'Arreglo de barba', 'Taille de barbe', 'Aparar barba'],
  'Beard Color': ['صبغ اللحية', 'दाढ़ी रंग', 'داڑھی رنگ', 'Tinte de barba', 'Coloration barbe', 'Coloração de barba'],
  'Hair Color': ['صبغ الشعر', 'हेयर कलर', 'ہیئر کلر', 'Tinte de cabello', 'Coloration', 'Coloração'],
  Facial: ['تنظيف البشرة', 'फेशियल', 'فیشل', 'Limpieza facial', 'Soin du visage', 'Limpeza de pele'],
  'Head Massage': ['مساج الرأس', 'सिर की मालिश', 'سر کی مالش', 'Masaje capilar', 'Massage crânien', 'Massagem capilar'],
  "Men's Haircut": ['قص شعر رجالي', 'पुरुष हेयरकट', 'مردانہ ہیئر کٹ', 'Corte caballero', 'Coupe homme', 'Corte masculino'],
  "Women's Haircut": ['قص شعر نسائي', 'महिला हेयरकट', 'زنانہ ہیئر کٹ', 'Corte dama', 'Coupe femme', 'Corte feminino'],
  'Blow-dry': ['سشوار', 'ब्लो-ड्राई', 'بلو ڈرائی', 'Brushing', 'Brushing', 'Escova'],
  Manicure: ['مانيكير', 'मैनीक्योर', 'مینیکیور', 'Manicura', 'Manucure', 'Manicure'],
  Pedicure: ['باديكير', 'पेडीक्योर', 'پیڈیکیور', 'Pedicura', 'Pédicure', 'Pedicure'],
  'Gel Nails': ['أظافر جل', 'जेल नेल्स', 'جیل نیلز', 'Uñas de gel', 'Ongles en gel', 'Unhas de gel'],
  'Lash Lift': ['رفع الرموش', 'लैश लिफ्ट', 'لیش لفٹ', 'Lifting de pestañas', 'Rehaussement de cils', 'Lifting de cílios'],
  'Brow Shaping & Tint': ['تشكيل وصبغ الحواجب', 'भौंह शेपिंग और टिंट', 'بھنویں شیپ اور ٹنٹ', 'Diseño y tinte de cejas', 'Sourcils : forme et teinte', 'Design e tintura de sobrancelhas'],
  'Classic Facial': ['تنظيف بشرة كلاسيكي', 'क्लासिक फेशियल', 'کلاسک فیشل', 'Facial clásico', 'Soin visage classique', 'Limpeza de pele clássica'],
  'Swedish Massage': ['مساج سويدي', 'स्वीडिश मसाज', 'سویڈش مساج', 'Masaje sueco', 'Massage suédois', 'Massagem sueca'],
  'Deep Tissue Massage': ['مساج الأنسجة العميقة', 'डीप टिशू मसाज', 'ڈیپ ٹشو مساج', 'Masaje profundo', 'Massage profond', 'Massagem profunda'],
  Waxing: ['إزالة الشعر بالشمع', 'वैक्सिंग', 'ویکسنگ', 'Depilación con cera', 'Épilation à la cire', 'Depilação com cera'],
  'Hair Styling': ['تصفيف الشعر', 'हेयर स्टाइलिंग', 'ہیئر اسٹائلنگ', 'Peinado', 'Coiffage', 'Penteado'],
  'Facial & Eye': ['عناية الوجه والعين', 'फेशियल और आई', 'فیشل اور آئی', 'Facial y contorno de ojos', 'Soin visage et yeux', 'Facial e olhos'],
  Threading: ['خيط', 'थ्रेडिंग', 'تھریڈنگ', 'Depilación con hilo', 'Épilation au fil', 'Depilação com linha'],
  'Bridal Makeup': ['مكياج عروس', 'ब्राइडल मेकअप', 'دلہن میک اپ', 'Maquillaje de novia', 'Maquillage de mariée', 'Maquiagem de noiva'],
  'Moroccan Bath': ['حمام مغربي', 'मोरक्कन बाथ', 'مراکشی حمام', 'Baño marroquí', 'Hammam marocain', 'Banho marroquino'],
  Bath: ['استحمام', 'बाथ', 'باتھ', 'Baño', 'Bain', 'Banho'],
  'Full Groom': ['عناية كاملة', 'फ़ुल ग्रूम', 'فل گروم', 'Peluquería completa', 'Toilettage complet', 'Banho e tosa completo'],
  'Nail Trim': ['تقليم الأظافر', 'नेल ट्रिम', 'نیل ٹرم', 'Corte de uñas', 'Coupe de griffes', 'Corte de unhas'],
  'Ear Cleaning': ['تنظيف الأذنين', 'कान की सफ़ाई', 'کان کی صفائی', 'Limpieza de oídos', 'Nettoyage des oreilles', 'Limpeza de ouvidos'],
  'De-shedding': ['إزالة الشعر المتساقط', 'डी-शेडिंग', 'ڈی شیڈنگ', 'Deslanado', 'Démêlage et mue', 'Remoção de subpelo'],
};

export const ITEMS: StarterNames = {
  'Neck strips': ['أشرطة الرقبة', 'नेक स्ट्रिप्स', 'نیک اسٹرپس', 'Tiras de cuello', 'Bandes de cou', 'Tiras de pescoço'],
  Tissues: ['مناديل', 'टिश्यू', 'ٹشو', 'Pañuelos', 'Mouchoirs', 'Lenços'],
  'Beard Color': ['صبغة لحية', 'दाढ़ी डाई', 'داڑھی ڈائی', 'Tinte para barba', 'Teinture barbe', 'Tinta para barba'],
  'Developer 20 Vol': ['أوكسجين 20', 'डेवलपर 20 वॉल्यूम', 'ڈیولپر 20 والیوم', 'Oxidante 20 vol', 'Oxydant 20 vol', 'Oxidante 20 vol'],
  'Hair Color': ['صبغة شعر', 'हेयर डाई', 'ہیئر ڈائی', 'Tinte', 'Coloration', 'Tinta'],
  'Hair Oil': ['زيت الشعر', 'हेयर ऑयल', 'ہیئر آئل', 'Aceite capilar', 'Huile capillaire', 'Óleo capilar'],
  Blades: ['شفرات', 'ब्लेड', 'بلیڈ', 'Cuchillas', 'Lames', 'Lâminas'],
  'Shaving Foam': ['رغوة الحلاقة', 'शेविंग फोम', 'شیونگ فوم', 'Espuma de afeitar', 'Mousse à raser', 'Espuma de barbear'],
  Gloves: ['قفازات', 'दस्ताने', 'دستانے', 'Guantes', 'Gants', 'Luvas'],
  'Styling cream': ['كريم تصفيف', 'स्टाइलिंग क्रीम', 'اسٹائلنگ کریم', 'Crema de peinado', 'Crème coiffante', 'Creme de pentear'],
  'Heat spray': ['بخاخ حماية حرارية', 'हीट स्प्रे', 'ہیٹ اسپرے', 'Protector térmico', 'Spray thermique', 'Protetor térmico'],
  'Nail polish': ['طلاء أظافر', 'नेल पॉलिश', 'نیل پالش', 'Esmalte', 'Vernis', 'Esmalte'],
  'Gel polish': ['طلاء جل', 'जेल पॉलिश', 'جیل پالش', 'Esmalte de gel', 'Vernis gel', 'Esmalte em gel'],
  'Face masks': ['أقنعة الوجه', 'फेस मास्क', 'فیس ماسک', 'Mascarillas', 'Masques', 'Máscaras faciais'],
  Thread: ['خيط', 'धागा', 'دھاگا', 'Hilo', 'Fil', 'Linha'],
  Wax: ['شمع', 'वैक्स', 'ویکس', 'Cera', 'Cire', 'Cera'],
  'Black soap': ['صابون أسود', 'ब्लैक सोप', 'کالا صابن', 'Jabón negro', 'Savon noir', 'Sabão preto'],
  'Massage oil': ['زيت مساج', 'मसाज ऑयल', 'مساج آئل', 'Aceite de masaje', 'Huile de massage', 'Óleo de massagem'],
  'Lash lift kit': ['طقم رفع الرموش', 'लैश लिफ़्ट किट', 'لیش لفٹ کٹ', 'Kit de lifting de pestañas', 'Kit de rehaussement de cils', 'Kit de lash lifting'],
  'Brow tint': ['صبغة الحواجب', 'आइब्रो टिंट', 'آئی برو ٹنٹ', 'Tinte de cejas', 'Teinture des sourcils', 'Tintura para sobrancelhas'],
  Cleanser: ['غسول البشرة', 'फ़ेस क्लींज़र', 'فیس کلینزر', 'Limpiador facial', 'Nettoyant visage', 'Sabonete facial'],
  'Pet Shampoo': ['شامبو حيوانات أليفة', 'पेट शैम्पू', 'پیٹ شیمپو', 'Champú para mascotas', 'Shampoing pour animaux', 'Xampu para pets'],
  'Pet Conditioner': ['بلسم حيوانات أليفة', 'पेट कंडीशनर', 'پیٹ کنڈیشنر', 'Acondicionador para mascotas', 'Après-shampoing pour animaux', 'Condicionador para pets'],
  'Ear Cleaner': ['منظف الأذنين', 'ईयर क्लीनर', 'ایئر کلینر', 'Limpiador de oídos', 'Nettoyant pour oreilles', 'Limpador de ouvidos'],
  'Cotton Pads': ['أقراص قطن', 'कॉटन पैड', 'کاٹن پیڈ', 'Discos de algodón', 'Disques de coton', 'Discos de algodão'],
  'Styptic Powder': ['مسحوق وقف النزيف', 'स्टिप्टिक पाउडर', 'اسٹیپٹک پاؤڈر', 'Polvo hemostático', 'Poudre hémostatique', 'Pó hemostático'],
};

export const ROOMS: StarterNames = {
  'Spa room 1': ['غرفة السبا 1', 'स्पा रूम 1', 'اسپا روم 1', 'Sala de spa 1', 'Cabine spa 1', 'Sala de spa 1'],
  'Spa room 2': ['غرفة السبا 2', 'स्पा रूम 2', 'اسپا روم 2', 'Sala de spa 2', 'Cabine spa 2', 'Sala de spa 2'],
  'Treatment room 1': ['غرفة العلاج 1', 'ट्रीटमेंट रूम 1', 'ٹریٹمنٹ روم 1', 'Cabina 1', 'Cabine 1', 'Sala 1'],
  'Treatment room 2': ['غرفة العلاج 2', 'ट्रीटमेंट रूम 2', 'ٹریٹمنٹ روم 2', 'Cabina 2', 'Cabine 2', 'Sala 2'],
};

export interface StarterNamesPayload {
  category: Record<string, string>;
  item: Record<string, string>;
  service: Record<string, string>;
  room: Record<string, string>;
}

/** What setup sends with a new salon: its starter names in `lang`, by English name; nothing for English. */
export function starterNamesFor(lang: string): StarterNamesPayload | undefined {
  const at = STARTER_LANGS.indexOf(lang as StarterLang);
  if (at < 0) return undefined;
  const pick = (table: StarterNames) => Object.fromEntries(Object.entries(table).map(([english, names]) => [english, names[at]!]));
  return { category: pick(CATEGORIES), item: pick(ITEMS), service: pick(SERVICES), room: pick(ROOMS) };
}
