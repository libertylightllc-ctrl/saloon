/** Help articles in French: Send Booking Link and Remind Me (Release 7 B-1). */
import type { HelpTexts } from '../../model';

export const FR_REMIND: HelpTexts = {
  'send-booking-link': {
    title: 'Envoyer un lien de réservation à un client sur WhatsApp',
    short: 'Choisissez les services et la personne : WhatsApp s’ouvre avec un message prêt dans la langue du client. Le client ouvre votre page de réservation avec votre choix déjà fait et choisit l’heure.',
    steps: [
      'Ouvrez [[tabs.customers]] et touchez le client.',
      'Touchez [[customers.selling]] → [[bookLink.title]].',
      'Choisissez des services et, si vous voulez, une personne. Vous pouvez aussi ne rien choisir.',
      'Touchez [[sale.sendWhatsApp]] et envoyez le message dans WhatsApp. Ou touchez [[bookingMessage.copy]].',
    ],
    problems: [
      {
        q: 'Pourquoi n’y a-t-il pas de bouton [[bookLink.title]] ?',
        a: 'La réservation en ligne est désactivée pour ce salon. Le propriétaire l’active dans [[more.rows.branch]], sous [[booking.owner.title]].',
      },
      {
        q: 'Le lien montre-t-il le nom ou le numéro du client ?',
        a: 'Non. Il ne contient que votre page de réservation, les services et la personne.',
      },
      {
        q: 'Le client peut-il changer les services ?',
        a: 'Oui. Votre choix n’est qu’un point de départ.',
      },
      {
        q: 'Et si un service n’est plus sur la page ?',
        a: 'La page s’ouvre sans lui et le client choisit de nouveau.',
      },
      {
        q: 'Puis-je l’envoyer à un client bloqué ?',
        a: 'Oui, mais la page lui demandera de vous appeler.',
      },
      {
        q: 'Est-ce dans toutes les formules ?',
        a: 'Oui.',
      },
    ],
    searchWords: [
      'envoyer le lien au client',
      'envoyer lien de réservation',
      'inviter un client à réserver',
      'lien whatsapp',
      'réserver en ligne',
    ],
  },
  'customer-reminders': {
    title: 'Me Le Rappeler : vos clients reçoivent un rappel sur leur téléphone',
    short: 'Le client peut toucher [[remind.title]] sur la page de sa réservation. Son téléphone ou son ordinateur affiche une notification un jour et 2 heures avant la visite. C’est gratuit, sans application ni compte.',
    steps: [
      'Le client réserve en ligne ou ouvre le lien de réservation que vous lui avez envoyé.',
      'Sur la page de sa réservation, il touche [[remind.title]] et autorise les notifications.',
      'Sur iPhone, il ajoute d’abord la page à l’écran d’accueil, l’ouvre depuis cet écran, puis touche [[remind.title]]. La page montre les étapes.',
      'Pour arrêter, il touche [[remind.off]] sur la même page.',
    ],
    problems: [
      {
        q: 'Quand arrive-t-il ?',
        a: 'Un jour avant et 2 heures avant. Rien ne sonne entre 21:00 et 8:00 : ce rappel arrive à 21:00 la veille au soir.',
      },
      {
        q: 'Et si la visite est déplacée ou annulée ?',
        a: 'Une visite déplacée est rappelée selon sa nouvelle heure. Une visite annulée n’a pas de rappel.',
      },
      {
        q: 'Que dit la notification ?',
        a: 'Le nom de votre salon, le jour et l’heure. Ni le nom du client, ni le service, car d’autres personnes peuvent voir l’écran.',
      },
      {
        q: 'Puis-je voir qui l’a activé ?',
        a: 'Non. Saloqo garde l’adresse de l’appareil seulement pour cette réservation et l’efface un jour après la visite.',
      },
      {
        q: 'Dois-je encore envoyer mon propre rappel ?',
        a: 'Oui, si la visite est importante. Un téléphone éteint ou qui bloque les notifications peut ne rien afficher.',
      },
      {
        q: 'Est-ce dans toutes les formules ?',
        a: 'Oui.',
      },
    ],
    searchWords: [
      'oublie sa réservation',
      'rappel client',
      'rappel avant rendez-vous',
      'clients qui oublient',
      'rappel automatique',
    ],
  },
};
