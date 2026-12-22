/** Test questions in Hindi, as salon owners and staff type them (spelling slips included), and the article each must find. */
import type { HelpQuestion } from '../model';

export const HI_QUESTIONS: readonly HelpQuestion[] = [
  // The owner's own test questions (brief of 20 Dec 2026), in Hindi.
  { q: 'मैं ग्राहक को पैकेज कैसे बेचूँ?', id: 'sell-package' },
  { q: 'गूगल रिव्यू के लिए QR कोड कैसे स्कैन करें', id: 'google-review' },
  { q: 'गूगल रिव्यू कैसे सेट करें', id: 'google-review' },
  { q: 'नया बार्बर कैसे जोड़ूं', id: 'add-staff' },
  { q: 'स्टाइलिस्ट को लॉगिन कैसे दें', id: 'staff-login' },
  { q: 'स्टाफ पासवर्ड भूल गया', id: 'staff-password' },
  { q: 'हेयरकट सर्विस रेट के साथ जोड़नी है', id: 'add-service' },
  { q: 'सर्विस का दाम बदलना है', id: 'change-price' },
  { q: 'कल के लिए ग्राहक की बुकिंग करनी है', id: 'new-booking' },
  { q: 'ग्राहक बिना अपॉइंटमेंट आया है', id: 'walk-in' },
  { q: 'ग्राहक नहीं आया नो शो कैसे करें', id: 'queue' },
  { q: 'इंस्टाग्राम के लिए ऑनलाइन बुकिंग लिंक', id: 'booking-page' },
  { q: 'ग्राहक आधा कैश आधा कार्ड से दे रहा है', id: 'split-payment' },
  { q: 'बिल पर डिस्काउंट कैसे दें', id: 'discount' },
  { q: 'ग्राहक को पैसे वापस करने हैं', id: 'refund' },
  { q: 'रसीद व्हाट्सऐप पर भेजनी है', id: 'receipt' },
  { q: 'दिन के अंत में कैश गिनना और दिन बंद करना', id: 'cash-closing' },
  { q: 'बिजली का बिल खर्च में कैसे डालें', id: 'expenses' },
  { q: 'स्टाफ की तनख्वाह कैसे दें', id: 'payroll' },
  { q: 'हाजिरी कैसे लगाएं', id: 'attendance' },
  { q: 'मुझे छुट्टी चाहिए कैसे मांगू', id: 'leave-request' },
  { q: 'एक ही ग्राहक दो बार बन गया मिलाना है', id: 'merge-customers' },
  { q: 'महीने वाली मेंबरशिप बनानी है', id: 'make-membership' },
  { q: 'गिफ्ट वाउचर बेचना है', id: 'gift-cards' },
  // Hinglish, as many people type.
  { q: 'tip kaha dalte hai', id: 'tips' },
  { q: 'commision kaise calculate hota hai', id: 'commission' },
  { q: 'customer holiday pe ja raha membership rokni hai', id: 'pause-membership' },
  { q: 'loyalty stamp aur points kaise chalu kare', id: 'loyalty' },
  { q: 'stock ginti kaise kare', id: 'stock-count' },
  { q: 'opening stock pehli baar kaise dale', id: 'opening-stock' },
  { q: 'app ki language hindi me kaise kare', id: 'language' },
  { q: 'monthly sales report kaha dekhe', id: 'reports' },
  { q: 'trade licence expiry ka reminder', id: 'compliance' },
  { q: 'plan kitne ka hai payment kaise kare', id: 'plan-billing' },
  { q: 'supplier se maal aaya delivery kaise le', id: 'deliveries' },
<<<<<<< special-hours
  // Special Hours (22 Dec 2026).
  { q: 'दिवाली पर सैलून बंद करना है', id: 'special-hours' },
  { q: 'रमज़ान का समय कैसे सेट करें', id: 'special-hours' },
  { q: 'जुमा नमाज़ का ब्रेक', id: 'breaks' },
  { q: 'रोज़ लंच ब्रेक', id: 'breaks' },
  { q: 'आधी रात के बाद की बिक्री किस दिन में', id: 'day-end' },
=======
  { q: 'starter plan me kya hai', id: 'starter-includes' },
  { q: 'प्लान की कीमत कितनी है', id: 'plans-prices' },
  { q: 'क्या एक महीने का भुगतान कर सकते हैं', id: 'billing-periods' },
  { q: 'प्लान अपग्रेड करना है', id: 'upgrade-plan' },
  { q: 'मेरे देश में कीमत अलग क्यों है', id: 'price-country' },
  { q: 'स्टाफ का कमीशन देना है', id: 'pay-commission' },
  { q: 'शैम्पू प्रोडक्ट जोड़ना है', id: 'product-list' },
>>>>>>> pricing-plans
];
