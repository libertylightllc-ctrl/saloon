/** Help articles in French: Booking Rules, Approve First, add-ons, a price by person and the waitlist (Release 7 A-1). */
import type { HelpTexts } from '../../model';

export const FR_RULES: HelpTexts = {
  'booking-rules': {
    title: 'Règles de réservation : jusqu’à quand on peut réserver en ligne',
    short:
      'Le propriétaire choisit combien de temps avant la visite on peut encore réserver en ligne, et combien de jours à l’avance. Les règles ne valent que pour votre page de réservation : votre équipe peut toujours réserver à tout moment.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.branch]].',
      'Sous [[booking.owner.title]], touchez [[bookingRules.title]].',
      'Choisissez [[bookingRules.notice]]. Avec 2 heures, un client à 10:00 voit les horaires à partir de 12:00.',
      'Choisissez [[bookingRules.ahead]], jusqu’à 180 jours.',
      'Si vous voulez, activez [[bookingRules.approve]] ou [[bookingRules.waitlist]].',
      'Touchez [[common.save]].',
    ],
    problems: [
      {
        q: 'Comment empêcher les réservations moins de 2 heures avant ?',
        a: 'Mettez [[bookingRules.notice]] sur 2 heures. Votre page cache alors tous les horaires plus proches.',
      },
      {
        q: 'Que se passe-t-il si je ne change rien ?',
        a: 'Votre page reste comme elle est : 30 minutes de délai, et personne n’attend de réponse.',
      },
      {
        q: 'Les règles bloquent-elles mon équipe ?',
        a: 'Non. L’accueil, les managers et l’équipe peuvent réserver tout horaire libre.',
      },
      {
        q: 'Mes réservations existantes changent-elles ?',
        a: 'Non. Les règles ne valent que pour les nouvelles réservations en ligne.',
      },
      {
        q: 'Chaque établissement a-t-il ses règles ?',
        a: 'Oui. Passez à l’autre établissement et réglez-les là.',
      },
    ],
    searchWords: [
      'délai minimum',
      'réservation de dernière minute',
      'combien de jours à l’avance',
      'réserver à l’avance',
      'moins de 2 heures avant',
      'limite de réservation',
      'règles de réservation',
      'réserver trop tard',
    ],
  },
  'approve-bookings': {
    title: 'Vérifier chaque réservation en ligne avant de la confirmer',
    short:
      'Avec [[bookingRules.approve]], une réservation en ligne attend que votre équipe la confirme ou la refuse. L’horaire est gardé en attendant. C’est désactivé tant que le propriétaire ne l’active pas.',
    steps: [
      'Le propriétaire ouvre [[more.rows.branch]] → [[bookingRules.title]], active [[bookingRules.approve]] et choisit [[bookingRules.answer]].',
      'Quand un client réserve, l’accueil et les managers reçoivent une alerte. Le client voit « [[booking.approval.waiting]] ».',
      'Ouvrez [[tabs.queue]]. Les réservations en attente sont en haut, chacune avec l’heure limite de réponse.',
      'Touchez [[requests.confirm]] ou [[requests.decline]]. En refusant, vous pouvez écrire un motif que seule votre équipe voit.',
      'Envoyez au client le message WhatsApp déjà prêt.',
    ],
    problems: [
      {
        q: 'Et si personne ne répond à temps ?',
        a: 'L’horaire redevient libre, votre équipe reçoit une alerte, et la page demande au client de vous appeler.',
      },
      {
        q: 'Combien de temps l’horaire est-il gardé ?',
        a: '12 heures, ou ce que vous réglez de 1 à 48. Jamais au-delà d’une heure avant la visite.',
      },
      {
        q: 'Qui peut répondre ?',
        a: 'Le propriétaire, les managers et l’accueil. Un styliste voit la réservation mais ne peut pas y répondre.',
      },
      {
        q: 'Les réservations faites par mon équipe attendent-elles aussi ?',
        a: 'Non. Seulement celles de votre page de réservation.',
      },
      {
        q: 'Saloqo envoie-t-il le message tout seul ?',
        a: 'Non. WhatsApp s’ouvre avec le texte prêt, et c’est vous qui l’envoyez.',
      },
    ],
    searchWords: [
      'approuver les réservations',
      'confirmer une réservation',
      'accepter ou refuser une réservation',
      'demande de réservation',
      'vérifier une réservation avant de la confirmer',
      'refuser une réservation',
      'réservation en attente',
      'confirmation manuelle',
    ],
  },
  'add-ons': {
    title: 'Options : facturer plus pour cheveux longs, shampooing ou soin',
    short:
      'Un service peut avoir des options, chacune avec son prix et ses minutes. Les clients les choisissent sur votre page de réservation, et votre équipe peut les ajouter à l’encaissement.',
    steps: [
      'Ouvrez [[tabs.more]], touchez [[more.rows.services]], puis le service.',
      'Sous [[addOns.title]], touchez [[addOns.addGroup]] et donnez un nom, comme Longueur des cheveux.',
      'Choisissez [[addOns.pickOne]] ou [[addOns.pickAny]]. Activez [[addOns.required]] si le client doit choisir.',
      'Écrivez chaque option avec son [[addOns.extraPrice]] et ses [[addOns.extraMinutes]]. Touchez [[addOns.addItem]] pour en ajouter.',
      'Touchez [[common.save]]. Votre page montre le nouveau total et seulement les horaires assez longs.',
      'À l’encaissement, touchez les options sous le service. Chacune a sa ligne sur le reçu.',
    ],
    problems: [
      {
        q: 'Comment facturer plus pour les cheveux longs ?',
        a: 'Créez un groupe Longueur des cheveux avec Courts à 0 et Longs à votre supplément, et choisissez [[addOns.pickOne]].',
      },
      {
        q: 'Un forfait ou un abonnement paie-t-il les options ?',
        a: 'Non. Le service est couvert, et l’option se paie comme d’habitude.',
      },
      {
        q: 'Et si je change le prix d’une option plus tard ?',
        a: 'Les réservations déjà faites gardent leur prix. Les anciens reçus ne changent jamais.',
      },
      {
        q: 'Les options marchent-elles pour les animaux et les visites à domicile ?',
        a: 'Oui, de la même façon.',
      },
      {
        q: 'Puis-je rembourser seulement l’option ?',
        a: 'Oui. Remboursez son montant sur la vente.',
      },
    ],
    searchWords: [
      'options',
      'supplément',
      'cheveux longs',
      'facturer plus',
      'longueur des cheveux',
      'service en plus',
      'prix en plus',
      'options d’un service',
    ],
  },
  'price-by-person': {
    title: 'Un prix ou une durée différente pour chaque personne',
    short:
      'Un styliste senior peut coûter plus cher ou prendre plus de temps. Le propriétaire met un prix et des minutes par personne dans le service. Vide veut dire le prix habituel.',
    steps: [
      'Ouvrez [[tabs.more]], touchez [[more.rows.services]], puis le service.',
      'Descendez jusqu’à [[staffPrices.title]].',
      'À côté de la personne, écrivez son prix, ses minutes ou les deux. Laissez les autres vides.',
      'Touchez [[common.save]].',
    ],
    problems: [
      {
        q: 'Que voient les clients sur ma page de réservation ?',
        a: '« À partir de » et le prix le plus bas jusqu’à ce qu’ils choisissent une personne, puis son prix et sa durée exacts.',
      },
      {
        q: 'Et s’ils choisissent n’importe qui ?',
        a: 'Ils ont le prix et la durée habituels. Le prix reste, peu importe qui fait le travail.',
      },
      {
        q: 'Quel prix sert à l’encaissement ?',
        a: 'Celui de la personne que vous choisissez pour ce service. Un prix réservé reste tel quel.',
      },
      {
        q: 'Est-ce possible pour les services pour animaux ?',
        a: 'Non. Ils ont un prix par taille et par pelage.',
      },
      {
        q: 'Est-ce dans toutes les formules ?',
        a: 'Cela fait partie d’Advanced et de Team. Si vous passez à Starter, les prix enregistrés restent, mais vous ne pouvez plus en ajouter.',
      },
    ],
    searchWords: [
      'prix styliste senior',
      'prix différent par styliste',
      'styliste plus cher',
      'prix du barbier',
      'prix par employé',
      'barbier senior',
      'prix par personne',
      'durée plus longue',
    ],
  },
  waitlist: {
    title: 'La liste d’attente : remplir une réservation annulée',
    short:
      'Quand un jour est complet, les clients peuvent rejoindre la liste d’attente. Si une réservation est annulée ou déplacée et que l’horaire convient à quelqu’un, votre équipe reçoit une alerte et le propose sur WhatsApp.',
    steps: [
      'Le propriétaire ouvre [[more.rows.branch]] → [[bookingRules.title]] et active [[bookingRules.waitlist]].',
      'Un jour complet, votre page montre [[booking.waitlist.join]]. Le client choisit un moment de la journée.',
      'Pour inscrire quelqu’un vous-même, ouvrez [[tabs.more]] → [[more.rows.waitlist]] et touchez [[waitlist.add]].',
      'Quand un horaire se libère, vous recevez une alerte. Touchez-la pour ouvrir la liste.',
      'Touchez [[waitlist.offer]], choisissez l’horaire et envoyez le message.',
      'Quand la personne dit oui, faites la réservation comme d’habitude, ou elle réserve sur votre page.',
    ],
    problems: [
      {
        q: 'L’horaire proposé est-il gardé ?',
        a: 'Non. Le premier qui réserve l’obtient, et le message le dit.',
      },
      {
        q: 'Une cliente veut vendredi mais c’est complet. Que faire ?',
        a: 'Inscrivez-la sur la liste d’attente de vendredi. Vous recevez une alerte quand un horaire qui convient se libère.',
      },
      {
        q: 'Combien de temps reste-t-on sur la liste ?',
        a: 'Jusqu’à ce que la personne réserve ce jour-là, que vous la retiriez, qu’elle quitte la liste ou que la journée se termine.',
      },
      {
        q: 'Qui reçoit l’alerte ?',
        a: 'L’accueil et les managers. Le propriétaire la reçoit quand il n’y a personne d’autre.',
      },
      {
        q: 'Est-ce dans toutes les formules ?',
        a: 'Cela fait partie d’Advanced et de Team. Cela marche pour les animaux, mais pas pour les visites à domicile.',
      },
    ],
    searchWords: [
      'liste d’attente',
      'jour complet',
      'plus d’horaire',
      'tout est réservé',
      'vendredi complet',
      'réservation annulée',
      'remplir un trou',
      'attendre une place',
    ],
  },
};
