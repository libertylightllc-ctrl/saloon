/** Things Saloqo doesn't have yet, in French, by id (see ../notYet.ts). */
import type { NotYetTexts } from '../notYet';

export const FR_NOT_YET: NotYetTexts = {
  sms_reminders: {
    title: 'Rappels par SMS',
    answer:
      'Saloqo n’envoie pas encore de SMS. Aujourd’hui, Envoyer un rappel sur une réservation ouvre WhatsApp avec le rappel prêt, et vous l’envoyez depuis votre propre WhatsApp, gratuitement.',
    searchWords: [
      'sms',
      'texto',
      'rappel sms',
      'sms automatique',
      'envoyer un sms',
      'message texte',
    ],
  },
  whatsapp_automatic: {
    title: 'Messages WhatsApp automatiques',
    answer:
      'Saloqo n’envoie pas encore de messages WhatsApp tout seul. Aujourd’hui, il ouvre WhatsApp avec le message prêt, et vous touchez Envoyer.',
    searchWords: [
      'whatsapp automatique',
      'api whatsapp business',
      'bot whatsapp',
      'envoi automatique whatsapp',
      'réponse automatique whatsapp',
    ],
  },
  marketing_campaigns: {
    title: 'Campagnes marketing et envois en masse',
    answer:
      'Saloqo n’envoie pas encore de campagnes ni de messages en masse (SMS, WhatsApp ou e-mail). Aujourd’hui, la liste des clients montre le téléphone de chaque client pour vos propres messages.',
    searchWords: [
      'campagne',
      'envoi en masse',
      'message groupé',
      'promotion',
      'newsletter',
      'emailing',
      'mailchimp',
    ],
  },
  card_terminal: {
    title: 'Un terminal de paiement relié à Saloqo',
    answer:
      'Saloqo ne se connecte pas encore aux terminaux de paiement. Encaissez la carte sur votre propre terminal, puis choisissez [[sale.methods.card]] dans la vente, pour que Saloqo l’enregistre.',
    searchWords: [
      'tpe',
      'terminal de paiement',
      'terminal carte bancaire',
      'lecteur de carte',
      'paiement sans contact',
      'sumup',
    ],
  },
  online_payments: {
    title: 'Paiement en ligne ou acompte à la réservation',
    answer:
      'Les clients ne peuvent pas encore payer en ligne en réservant. La réservation est gratuite ; encaissez le paiement, ou l’acompte, au salon.',
    searchWords: [
      'paiement en ligne',
      'payer en ligne',
      'acompte',
      'prépaiement',
      'lien de paiement',
      'arrhes',
    ],
  },
  wallet_pass: {
    title: 'Carte Apple Wallet ou Google Wallet',
    answer:
      'Saloqo ne crée pas encore de cartes Apple Wallet ou Google Wallet. Aujourd’hui, envoyez au client le lien de sa carte ; il peut l’ajouter à l’écran d’accueil de son téléphone.',
    searchWords: [
      'apple wallet',
      'google wallet',
      'carte de fidélité wallet',
      'portefeuille',
      'carte dans le téléphone',
    ],
  },
  reserve_with_google: {
    title: 'Réserver avec Google (réservation dans Google)',
    answer:
      'Saloqo ne fait pas encore partie de Reserve with Google. Aujourd’hui, mettez le lien de votre page de réservation dans votre fiche Google, pour que les clients réservent depuis Google en un geste.',
    searchWords: [
      'reserve with google',
      'réserver avec google',
      'bouton réserver google',
      'réservation google maps',
      'google maps',
    ],
  },
  store_apps: {
    title: 'Saloqo sur l’App Store ou Google Play',
    answer:
      'Saloqo n’est pas encore sur l’App Store ni sur Google Play. Il fonctionne dans le navigateur de n’importe quel téléphone, tablette ou ordinateur.',
    searchWords: [
      'app store',
      'play store',
      'google play',
      'télécharger l’application',
      'application iphone',
      'application android',
    ],
  },
  branded_app: {
    title: 'Une application ou un site au nom de mon salon',
    answer:
      'Saloqo ne crée pas encore d’application ni de site web au nom de votre salon. Aujourd’hui, votre page de réservation montre le nom et le logo de votre salon.',
    searchWords: [
      'application à mon nom',
      'ma propre application',
      'site web du salon',
      'créer un site',
      'appli personnalisée',
    ],
  },
  online_shop: {
    title: 'Une boutique en ligne pour les produits',
    answer:
      'Saloqo n’a pas encore de boutique en ligne. Vendez les produits au salon avec [[tabs.sale]].',
    searchWords: [
      'boutique en ligne',
      'e-commerce',
      'vendre en ligne',
      'site marchand',
      'vente en ligne',
    ],
  },
  marketplace: {
    title: 'Une place de marché où de nouveaux clients trouvent mon salon',
    answer:
      'Saloqo n’a pas encore de place de marché, et ne prend aucune commission. Aujourd’hui, partagez le lien de votre page de réservation sur Instagram, WhatsApp et votre fiche Google.',
    searchWords: [
      'marketplace',
      'place de marché',
      'annuaire',
      'trouver de nouveaux clients',
      'être référencé',
      'nouveaux clients',
    ],
  },
  ai_receptionist: {
    title: 'Une réceptionniste IA qui répond aux appels ou aux messages',
    answer:
      'Saloqo n’a pas encore de réceptionniste IA. Aujourd’hui, les clients réservent eux-mêmes sur votre page de réservation, et la réception voit chaque réservation tout de suite.',
    searchWords: [
      'réceptionniste ia',
      'standard virtuel',
      'répondre aux appels',
      'chatbot clients',
      'intelligence artificielle',
      'réponse automatique clients',
    ],
  },
  accounting_sync: {
    title: 'QuickBooks, Xero ou un autre logiciel comptable',
    answer:
      'Saloqo ne se connecte pas encore à QuickBooks, Xero ou un autre logiciel comptable. Aujourd’hui, le comptable utilise la comptabilité de Saloqo, et le propriétaire peut télécharger chaque registre en tableurs (CSV) pour lui.',
    searchWords: [
      'quickbooks',
      'xero',
      'logiciel comptable',
      'logiciel de comptabilité',
      'synchroniser la compta',
      'sage',
    ],
  },
  offline_mode: {
    title: 'Travailler sans internet',
    answer:
      'Saloqo a besoin d’internet pour enregistrer les ventes et les réservations. Si la connexion coupe, attendez qu’elle revienne, puis enregistrez à nouveau.',
    searchWords: [
      'hors ligne',
      'sans internet',
      'pas de connexion',
      'internet coupé',
      'mode hors connexion',
    ],
  },
  multi_currency: {
    title: 'Plusieurs devises dans un salon',
    answer:
      'Chaque salon a une seule devise, choisie avec son pays. Encaissez les autres devises à votre propre taux et enregistrez le montant dans la devise du salon.',
    searchWords: [
      'plusieurs devises',
      'deux devises',
      'devise étrangère',
      'euros et dollars',
      'taux de change',
    ],
  },
  payroll_bank_transfer: {
    title: 'Payer les salaires depuis Saloqo directement à la banque',
    answer:
      'Saloqo n’envoie pas d’argent aux banques. La paie crée le fichier (WPS là où il s’applique) ; vous le déposez sur votre banque.',
    searchWords: [
      'virement des salaires',
      'payer les salaires',
      'virement bancaire salaire',
      'payer le personnel en ligne',
      'paie banque',
    ],
  },
  dark_mode: {
    title: 'Mode sombre',
    answer: 'Saloqo n’a pas encore de mode sombre.',
    searchWords: ['mode sombre', 'mode nuit', 'thème sombre', 'écran noir', 'fond noir'],
  },
};
