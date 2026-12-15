# Saloqo fixed word list (all 7 languages)

Agreed by Arafath on 14 Dec 2026. In Batch 1 (branch `rtl-words`), 918 texts were changed to match this list. Use these exact words in new texts everywhere: app, website, emails, help assistant and notifications.

## Rules
- **Arabic:** never use تسجيل الدخول / تسجيل الخروج for clocking in or out. Those words mean sign in and sign out.
- **Arabic:** use تسجيل الوصول for a customer's check-in.
- **Hindi and Urdu:** never use छुट्टी / چھٹی for clock out. That word means Day Off.
- **Hindi and Urdu:** use एडवांस / ایڈوانس only for a salary advance, never for a booking deposit.
- **Portuguese:** use Brazilian Portuguese everywhere, including the Console (Equipe, Salvar, Excluir).
- **Arabic and Urdu menu paths:** use the ← arrow.
- **Keep on purpose:** bank deposits, "in advance", Day Off and tool servicing keep their own words.

## Words

| English | Arabic | Hindi | Urdu | Spanish | French | Portuguese |
|---|---|---|---|---|---|---|
| Walk-in | بدون موعد (button: زبون بدون موعد) | वॉक-इन | واک اِن | Sin cita | Sans RDV | Sem agendamento |
| Cash Closing | إغلاق الصندوق | कैश क्लोज़िंग | کیش کلوزنگ | Cierre de caja | Clôture de caisse | Fechamento de caixa |
| Close Day (button) | إغلاق اليوم | दिन बंद करें | دن بند کریں | Cerrar el día | Clôturer la journée | Fechar o dia |
| Clock In | تسجيل الحضور | हाज़िरी लगाएँ | حاضری لگائیں | Registrar entrada | Pointer l’arrivée | Registrar entrada |
| Clock Out | تسجيل الانصراف | ड्यूटी ख़त्म करें | ڈیوٹی ختم کریں | Registrar salida | Pointer le départ | Registrar saída |
| Deposit (booking) | العربون | डिपॉज़िट | ڈپازٹ | Anticipo | Acompte | Sinal |
| Advance (salary) | سلفة | एडवांस | ایڈوانس | Adelanto | Avance | Adiantamento |
| No-show | لم يحضر | नहीं आए | نہیں آئے | No se presentó | Absent | Não compareceu |
| Visits Today | زيارات اليوم | आज की विज़िट | آج کے وزٹ | — | — | — |
| Needs Attention | يحتاج متابعة | — | — | — | — | — |
| Approve | اعتماد | मंज़ूर करें | منظور کریں | Aprobar | Valider | Aprovar |
| Expenses | المصروفات | ख़र्च | اخراجات | Gastos | Dépenses | Despesas |
| Petty Cash | المصروفات النثرية | पेटी कैश | پیٹی کیش | Caja chica | Petite caisse | Caixa pequeno |
| Settings | الإعدادات | सेटिंग्स | ترتیبات | Ajustes | Paramètres | Configurações |
| Accounting | المحاسبة | हिसाब-किताब | حساب کتاب | Contabilidad | Comptabilité | Contabilidade |
| Inventory & Tools | المخزون والأدوات | स्टॉक और औज़ार | اسٹاک اور اوزار | Inventario y herramientas | Stock et outils | Estoque e ferramentas |
| Services | الخدمات | सेवाएँ | سروسز | Servicios | Services | Serviços |
| Staff | الموظفون | स्टाफ़ | عملہ | Personal | Équipe | Equipe |
| Queue | الطابور | कतार | قطار | Fila | File d’attente | Fila |
| Manager | مدير | मैनेजर | مینیجر | Gerente | Gérant | Gerente |
| Owner | المالك | मालिक | مالک | Dueño | Propriétaire | Proprietário |
| More (tab) | المزيد | और | مزید | Más | Plus | Mais |

"—" means the current translation is kept.

## What's live (14 Dec 2026)
- **Batch 1 (word list, right-to-left fixes, amounts no longer cut off):** live on 14 Dec.
- **Batch 2:** live on 14 Dec. It covers:
  - emails, phone notifications and starter names in the person's language;
  - "page not found" in 7 languages;
  - labels that wrap instead of ending in "…";
  - time zones shown as city names;
  - help-assistant answers for visitors.
- **Sign-in emails** (confirm email and reset password):
  - The email text is in all 7 languages.
  - The **subject** is only in Arabic, Urdu, Hindi and English, because Supabase allows at most 255 characters in a subject. Spanish, French and Portuguese users get the English subject.
  - Both templates were pasted into Supabase on 14 Dec and checked character by character against the repo.

## Salon type names (agreed 13 Dec)
Men's Salon & Barbershop · Women's Beauty Parlour · Unisex Salon · Beauty & Wellness Studio. Use the same names in all 7 languages.

## English capitals (agreed 13 Dec)
- **Capitals on every word:** titles, headings, labels, buttons, menus, tabs, plan names, question headings and FAQ questions.
- **Normal (first letter only):** full sentences, hints inside boxes, typing instructions and pop-up confirmations.
- **Unchanged:** brand names and short forms (Saloqo, WhatsApp, USD, AED, WPS, PDF, VAT).
