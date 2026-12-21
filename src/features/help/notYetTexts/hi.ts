/** Things Saloqo doesn't have yet, in Hindi, by id (see ../notYet.ts). Search words include Hinglish. */
import type { NotYetTexts } from '../notYet';

export const HI_NOT_YET: NotYetTexts = {
  sms_reminders: {
    title: 'टेक्स्ट मैसेज (SMS) रिमाइंडर',
    answer:
      'Saloqo अभी टेक्स्ट मैसेज नहीं भेजता। आज, बुकिंग में "रिमाइंडर भेजें" रिमाइंडर तैयार करके WhatsApp खोलता है, और आप उसे अपने WhatsApp से मुफ़्त भेजते हैं।',
    searchWords: ['sms', 'एसएमएस', 'sms reminder', 'मैसेज रिमाइंडर', 'sms bhejo', 'auto sms'],
  },
  whatsapp_automatic: {
    title: 'अपने-आप जाने वाले WhatsApp मैसेज',
    answer:
      'Saloqo अभी खुद से WhatsApp मैसेज नहीं भेजता। आज यह मैसेज तैयार करके WhatsApp खोलता है, और आप भेजें दबाते हैं।',
    searchWords: [
      'ऑटोमैटिक व्हाट्सएप',
      'whatsapp auto message',
      'व्हाट्सएप बॉट',
      'whatsapp business api',
      'apne aap whatsapp',
    ],
  },
  marketing_campaigns: {
    title: 'मार्केटिंग कैंपेन और बल्क मैसेज',
    answer:
      'Saloqo अभी कैंपेन या बल्क मैसेज (SMS, WhatsApp या ईमेल) नहीं भेजता। आज, ग्राहक सूची में हर ग्राहक का फ़ोन दिखता है, ताकि आप खुद मैसेज भेज सकें।',
    searchWords: [
      'कैंपेन',
      'बल्क मैसेज',
      'प्रमोशन मैसेज',
      'sabko message',
      'ईमेल मार्केटिंग',
      'offer bhejna',
    ],
  },
  card_terminal: {
    title: 'Saloqo से जुड़ी कार्ड मशीन',
    answer:
      'Saloqo अभी कार्ड मशीनों से नहीं जुड़ता। कार्ड अपनी मशीन पर लें, फिर बिक्री में [[sale.methods.card]] चुनें, ताकि Saloqo उसे दर्ज करे।',
    searchWords: [
      'कार्ड मशीन',
      'card machine',
      'पीओएस मशीन',
      'swipe machine',
      'कार्ड रीडर',
      'टैप करके पेमेंट',
    ],
  },
  online_payments: {
    title: 'बुकिंग करते समय ऑनलाइन पेमेंट या एडवांस',
    answer:
      'ग्राहक अभी बुकिंग करते समय ऑनलाइन पेमेंट नहीं कर सकते। बुकिंग मुफ़्त है; पेमेंट या एडवांस सैलून में लें।',
    searchWords: [
      'ऑनलाइन पेमेंट',
      'online payment',
      'एडवांस पेमेंट',
      'पेमेंट लिंक',
      'advance booking amount',
    ],
  },
  wallet_pass: {
    title: 'Apple Wallet या Google Wallet कार्ड',
    answer:
      'Saloqo अभी Apple Wallet या Google Wallet कार्ड नहीं बनाता। आज, ग्राहक को उसके कार्ड का लिंक भेजें; वह इसे अपने फ़ोन की होम स्क्रीन पर जोड़ सकता है।',
    searchWords: [
      'apple wallet',
      'google wallet',
      'वॉलेट कार्ड',
      'फ़ोन वॉलेट',
      'loyalty card wallet',
    ],
  },
  reserve_with_google: {
    title: 'Google के अंदर बुकिंग',
    answer:
      'Saloqo अभी Google की अपनी बुकिंग सेवा का हिस्सा नहीं है। आज, अपने बुकिंग पेज का लिंक अपनी Google बिज़नेस प्रोफ़ाइल में डालें, ताकि ग्राहक Google से एक टैप में बुक करें।',
    searchWords: [
      'reserve with google',
      'गूगल पर बुकिंग',
      'गूगल मैप्स बुकिंग',
      'google booking button',
      'google se booking',
    ],
  },
  store_apps: {
    title: 'ऐप स्टोर या Google Play पर Saloqo',
    answer:
      'Saloqo अभी ऐप स्टोर या Google Play पर नहीं है। यह किसी भी फ़ोन, टैबलेट या कंप्यूटर के ब्राउज़र में चलता है।',
    searchWords: [
      'ऐप स्टोर',
      'प्ले स्टोर',
      'ऐप डाउनलोड',
      'play store app',
      'एंड्रॉयड ऐप',
      'app download karna',
    ],
  },
  branded_app: {
    title: 'मेरे सैलून के नाम से ऐप या वेबसाइट',
    answer:
      'Saloqo अभी आपके सैलून के नाम से ऐप या वेबसाइट नहीं बनाता। आज, आपका बुकिंग पेज आपके सैलून का नाम और लोगो दिखाता है।',
    searchWords: ['अपना ऐप', 'सैलून की वेबसाइट', 'अपनी वेबसाइट', 'branded app', 'apna app banana'],
  },
  online_shop: {
    title: 'प्रोडक्ट के लिए ऑनलाइन दुकान',
    answer: 'Saloqo में अभी ऑनलाइन दुकान नहीं है। सैलून में प्रोडक्ट [[tabs.sale]] से बेचें।',
    searchWords: ['ऑनलाइन दुकान', 'ऑनलाइन स्टोर', 'ऑनलाइन बेचना', 'ई-कॉमर्स', 'online shop'],
  },
  marketplace: {
    title: 'मार्केटप्लेस, जहाँ नए ग्राहक मेरा सैलून ढूँढें',
    answer:
      'Saloqo में अभी कोई मार्केटप्लेस नहीं है, और यह कोई कमीशन नहीं लेता। आज, अपने बुकिंग पेज का लिंक Instagram, WhatsApp और अपनी Google बिज़नेस प्रोफ़ाइल पर शेयर करें।',
    searchWords: ['मार्केटप्लेस', 'नए ग्राहक', 'लिस्टिंग', 'नए कस्टमर कैसे लाएँ', 'naye customer'],
  },
  ai_receptionist: {
    title: 'कॉल या मैसेज का जवाब देने वाला AI रिसेप्शनिस्ट',
    answer:
      'Saloqo में अभी AI रिसेप्शनिस्ट नहीं है। आज, ग्राहक आपके बुकिंग पेज पर खुद बुक करते हैं, और फ्रंट डेस्क हर बुकिंग तुरंत देखता है।',
    searchWords: [
      'एआई रिसेप्शनिस्ट',
      'ai receptionist',
      'कॉल का जवाब',
      'चैटबॉट',
      'ऑटो रिप्लाई',
      'virtual receptionist',
    ],
  },
  accounting_sync: {
    title: 'QuickBooks, Xero या दूसरा अकाउंटिंग सॉफ़्टवेयर',
    answer:
      'Saloqo अभी QuickBooks, Xero या किसी दूसरे अकाउंटिंग सॉफ़्टवेयर से नहीं जुड़ता। आज, अकाउंटेंट Saloqo का अपना अकाउंटिंग इस्तेमाल करता है, और मालिक हर रिकॉर्ड स्प्रेडशीट (CSV) में डाउनलोड करके उन्हें दे सकता है।',
    searchWords: ['quickbooks', 'xero', 'tally', 'टैली', 'अकाउंटिंग सॉफ़्टवेयर', 'zoho books'],
  },
  offline_mode: {
    title: 'बिना इंटरनेट के काम करना',
    answer:
      'Saloqo को बिक्री और बुकिंग सेव करने के लिए इंटरनेट चाहिए। कनेक्शन चला जाए तो उसके लौटने का इंतज़ार करें, फिर दोबारा सेव करें।',
    searchWords: ['ऑफ़लाइन', 'बिना इंटरनेट', 'नेट नहीं है', 'इंटरनेट बंद', 'offline chalega'],
  },
  multi_currency: {
    title: 'एक सैलून में एक से ज़्यादा करेंसी',
    answer:
      'हर सैलून की एक करेंसी होती है, जो उसके देश के साथ चुनी जाती है। दूसरी करेंसी अपने रेट पर लें और रकम सैलून की करेंसी में दर्ज करें।',
    searchWords: [
      'दो करेंसी',
      'विदेशी मुद्रा',
      'डॉलर और रुपये',
      'multiple currency',
      'करेंसी बदलना',
    ],
  },
  payroll_bank_transfer: {
    title: 'Saloqo से सीधे बैंक में सैलरी भेजना',
    answer:
      'Saloqo बैंकों को पैसे नहीं भेजता। पेरोल फ़ाइल बनाता है (जहाँ लागू हो वहाँ WPS); आप उसे अपने बैंक में अपलोड करते हैं।',
    searchWords: [
      'बैंक में सैलरी',
      'सैलरी ट्रांसफ़र',
      'salary bank transfer',
      'स्टाफ़ को ऑनलाइन पेमेंट',
      'direct deposit',
    ],
  },
  dark_mode: {
    title: 'डार्क मोड',
    answer: 'Saloqo में अभी डार्क मोड नहीं है।',
    searchWords: ['डार्क मोड', 'dark mode', 'नाइट मोड', 'काली स्क्रीन', 'dark theme'],
  },
};
