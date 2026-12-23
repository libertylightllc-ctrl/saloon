/** French text of the "prepaid" help articles (Help A to Z, Part 3): the English articles in ../prepaid.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_PREPAID: HelpTexts = {
  'sell-package': {
    title: 'Vendre un forfait à un client',
    short:
      'Les forfaits se vendent dans Vente, comme un service : ajoutez le forfait, choisissez le client, puis enregistrez la vente.',
    steps: [
      'Ouvrez [[tabs.sale]].',
      'Touchez [[sale.tabs.prepaid]] en haut.',
      'Sous [[prepaid.packages.title]], touchez [[common.add]] sur le forfait.',
      'Touchez [[sale.checkout]].',
      'Sous [[sale.customer]], choisissez le client. Un forfait appartient toujours à un seul client.',
      'Choisissez comment il paie et touchez [[sale.save]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Forfaits et abonnements dans Vente ?',
        a: 'Cela apparaît dès que votre salon a un forfait ou un abonnement à vendre. Le propriétaire en crée un dans Plus → [[more.rows.packages]].',
      },
      {
        q: 'Pourquoi je ne peux pas enregistrer la vente ?',
        a: 'Un forfait a besoin d’un client : choisissez-en un sous [[sale.customer]], ou ajoutez-y un nouveau client.',
      },
    ],
    searchWords: [
      'vends forfait',
      'vendre forfaits',
      'vendre forfait',
      'acheter un forfait',
      'carte de seances',
      'pack',
      'lot de seances',
      'cure',
      'prepaye',
      'forfet',
      'package',
    ],
  },
  'make-package': {
    title: 'Créer un forfait (propriétaire)',
    short:
      'Un forfait est un nombre de séances vendues d’avance à un prix unique, par exemple 5 coupes. Le propriétaire le crée dans Plus → Forfaits.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.packages]] (sous [[more.customersLoyalty]]).',
      'Touchez [[common.new]].',
      'Tapez le [[prepaid.packages.name]].',
      'Sous [[prepaid.packages.servicesAndSessions]], cochez chaque service et indiquez combien de séances il donne.',
      'Tapez le [[services.fields.price]] que le client paie pour tout le forfait. Le résumé montre combien il économise.',
      'Sous [[prepaid.form.validity]], choisissez combien de mois il dure, ou [[prepaid.common.noExpiry]].',
      'Activez [[prepaid.packages.allowSharing]] si la famille ou des amis peuvent utiliser les séances. Avec plusieurs établissements, choisissez où il est vendu.',
      'Touchez [[common.save]]. Il apparaît maintenant dans Vente sous [[sale.tabs.prepaid]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Forfaits dans Plus ?',
        a: 'Seul le propriétaire crée des forfaits.',
      },
      {
        q: 'Pourquoi Enregistrer est désactivé ?',
        a: 'Un forfait a besoin d’un nom, d’au moins un service et d’un prix.',
      },
      {
        q: 'J’ai modifié un forfait. Les clients qui l’ont acheté changent-ils aussi ?',
        a: 'Non. Les modifications valent seulement pour les nouvelles ventes ; les clients gardent ce qu’ils ont payé.',
      },
    ],
    searchWords: [
      'creer un forfait',
      'nouveau forfait',
      'carte de seances',
      'pack de seances',
      'cure de soins',
      'seances prepayees',
      'offre groupee',
      '5 coupes',
      'succursale',
    ],
  },
  'use-package': {
    title: 'Utiliser une séance de forfait à l’encaissement',
    short:
      'Ajoutez le service comme d’habitude, choisissez le client à l’encaissement, puis touchez Utiliser le forfait sur ce service. La séance est déduite du forfait et le service ne coûte rien.',
    steps: [
      'Ouvrez [[tabs.sale]] et ajoutez le service que fait le client.',
      'Touchez [[sale.checkout]].',
      'Sous [[sale.customer]], choisissez le client qui a le forfait (ou une personne avec qui il est partagé).',
      'Sous le service, touchez [[prepaid.packages.use]]. Le nombre de séances restantes s’affiche.',
      'Touchez [[sale.save]]. Le reçu indique combien de séances il reste.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Utiliser le forfait ?',
        a: 'Choisissez d’abord le client. Le bouton n’apparaît que pour un service compris dans le forfait, tant qu’il reste des séances et que le forfait n’a pas expiré.',
      },
      {
        q: 'Une séance a été utilisée par erreur. Comment la rendre ?',
        a: 'Le propriétaire ou un gérant ouvre la page du client, trouve le forfait et rend la séance ([[prepaid.packages.returnSession]]).',
      },
      {
        q: 'Pourquoi un membre de l’équipe ne peut pas encaisser ?',
        a: 'L’équipe encaisse seulement si le propriétaire l’active dans Plus → [[more.rows.controls]].',
      },
    ],
    searchWords: [
      'deduire une seance',
      'utiliser une seance',
      'visite forfait',
      'seance prepayee',
      'gratuit avec le forfait',
      'decompter',
      'seances restantes',
      'consommer',
    ],
  },
  'make-membership': {
    title: 'Créer un abonnement (propriétaire)',
    short:
      'Un abonnement est une offre mensuelle : un nombre de visites fixe, des visites illimitées ou un % de remise. Le propriétaire le crée dans Plus → Abonnements, avec en option des frais d’inscription, une durée minimale, des jours de pause et des conditions.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.memberships]].',
      'Touchez [[common.new]] et tapez le [[prepaid.memberships.name]].',
      'Choisissez les [[prepaid.memberships.servicesItCovers]] et tapez le [[prepaid.memberships.monthlyPrice]].',
      'Sous [[prepaid.memberships.whatItGives]], choisissez [[prepaid.memberships.visitsPerMonth]], [[prepaid.common.unlimited]] ou [[prepaid.common.percentOff]], et remplissez le nombre.',
      'Réglez le [[prepaid.memberships.graceDays]] : combien de jours un paiement en retard fonctionne encore. Choisissez si vous voulez [[prepaid.memberships.carryOver]].',
      'Si vous voulez : [[prepaid.memberships.joiningFee]], [[prepaid.memberships.minMonths]], [[prepaid.memberships.maxPause]] et [[prepaid.memberships.terms]]. Pour Illimité, réglez [[prepaid.memberships.dailyLimit]].',
      'Touchez [[common.save]]. Il apparaît maintenant dans Vente sous [[sale.tabs.prepaid]].',
    ],
    problems: [
      {
        q: 'Pourquoi la réception ne peut pas mettre un abonnement en pause ?',
        a: 'Seuls le propriétaire et les gérants mettent en pause, et seulement si l’abonnement a des jours de pause par an.',
      },
      {
        q: 'Pourquoi Enregistrer est désactivé ?',
        a: 'Un abonnement a besoin d’un nom, d’au moins un service et d’un prix mensuel.',
      },
      {
        q: 'J’ai modifié un abonnement. Les abonnés actuels changent-ils aussi ?',
        a: 'Non. Les modifications valent seulement pour les nouvelles ventes.',
      },
    ],
    searchWords: [
      'creer un abonnement',
      'formule mensuelle',
      'abonne',
      'adhesion',
      'membre',
      'frais d’inscription',
      'illimite',
      'mensualite',
      'abonement',
      'accueil',
    ],
  },
  'sell-membership': {
    title: 'Vendre un abonnement et encaisser le paiement mensuel',
    short:
      'Vendez-le dans Vente comme un forfait : ajoutez l’abonnement, choisissez le client, enregistrez la vente. Chaque mois, encaissez le paiement avec Payer l’abonnement. Rien n’est prélevé automatiquement.',
    steps: [
      'Ouvrez [[tabs.sale]] et touchez [[sale.tabs.prepaid]].',
      'Sous [[prepaid.memberships.title]], touchez [[common.add]] sur l’abonnement. Les éventuels frais d’inscription s’ajoutent au premier mois.',
      'Touchez [[sale.checkout]], choisissez le client sous [[sale.customer]], choisissez comment il paie et touchez [[sale.save]].',
      'Chaque mois : quand le paiement est dû dans la semaine, ou en retard, choisissez le client à l’encaissement et touchez [[prepaid.checkout.payMembership]].',
      'Touchez [[sale.save]]. La page du client affiche la date du prochain paiement sous [[prepaid.common.nextPayment]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas le vendre à ce client ?',
        a: 'Le client a d’abord besoin d’un numéro de téléphone, car les rappels partent par WhatsApp. Ouvrez sa page, touchez [[common.edit]] et ajoutez-le.',
      },
      {
        q: 'Pourquoi il est écrit que l’abonnement est en pause ?',
        a: 'Le paiement mensuel est en retard et le délai de grâce est passé. Encaissez le paiement avec [[prepaid.checkout.payMembership]] et il refonctionne.',
      },
      {
        q: 'Comment rappeler au client de payer ?',
        a: 'Ouvrez la page du client. Quand le paiement approche, l’abonnement affiche [[home.tomorrow.send]], qui ouvre WhatsApp avec le message.',
      },
    ],
    searchWords: [
      'vends abonnement',
      'vendre abonnements',
      'vendre abonnement',
      'paiement mensuel',
      'mensualite',
      'renouveler',
      'cotisation',
      'payer abonnement',
      'adherer',
      'abonne',
      'echeance',
    ],
  },
  'pause-membership': {
    title: 'Mettre en pause ou résilier un abonnement',
    short:
      'Ouvrez la page du client et utilisez les boutons de son abonnement : Mettre en pause repousse le prochain paiement ; Résilier l’abonnement arrête son renouvellement.',
    steps: [
      'Ouvrez [[tabs.customers]] et touchez le client.',
      'Trouvez l’abonnement sous [[prepaid.memberships.title]].',
      'Pour mettre en pause : touchez [[prepaid.pause.button]], tapez les [[prepaid.pause.days]] et touchez [[prepaid.pause.button]]. Le prochain paiement est repoussé d’autant de jours.',
      'Pour résilier : touchez [[prepaid.memberships.cancel]] et tapez un motif. Le mois déjà payé va jusqu’à son terme.',
      'Pour rendre aussi ce mois-ci, activez [[prepaid.memberships.refundThisMonth]] et choisissez comment l’argent est rendu.',
      'Touchez le bouton rouge pour confirmer.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Mettre en pause ?',
        a: 'Seuls le propriétaire et les gérants mettent en pause, seulement quand l’abonnement est à jour de paiement, et seulement si l’abonnement a des jours de pause par an dont il reste une partie cette année.',
      },
      {
        q: 'Pourquoi je ne peux pas résilier ?',
        a: 'Si la durée minimale n’est pas encore passée, seul le propriétaire peut résilier, avec un motif. La réception ne peut résilier qu’en rendant l’argent de ce mois-ci, avec le PIN d’un gérant ou du propriétaire.',
      },
    ],
    searchWords: [
      'suspendre',
      'geler l’abonnement',
      'arreter l’abonnement',
      'annuler l’abonnement',
      'fin d’abonnement',
      'voyage',
      'resiliation',
      'pause',
      'desabonner',
      'accueil',
    ],
  },
  'member-card': {
    title: 'La carte du client : lien, QR code et carte à imprimer',
    short:
      'Un client abonné ou fidélité reçoit une carte numérique gratuite : un lien privé avec un QR code qui montre toujours ce qu’il lui reste. Envoyez-la sur WhatsApp ou imprimez-la depuis la page du client.',
    steps: [
      'Ouvrez [[tabs.customers]] et touchez le client.',
      'Faites défiler jusqu’à [[prepaid.member.cardLink]] (sous son abonnement, ou sous la fidélité).',
      'Touchez [[card.send]] pour envoyer le lien sur WhatsApp, ou [[card.open]] pour la voir.',
      'Touchez [[card.print]] pour une carte à imprimer et à remettre.',
      'Le client peut la garder sur son téléphone : il ouvre le lien et l’ajoute à son écran d’accueil.',
      'Quand un membre de l’équipe connecté scanne le QR code, la page du client s’ouvre.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Lien de la carte ?',
        a: 'Il apparaît pour un client avec un abonnement en cours, ou quand la fidélité est activée. Seuls le propriétaire, les gérants et la réception le voient.',
      },
      {
        q: 'Le lien a été envoyé à la mauvaise personne. Que faire ?',
        a: 'Touchez [[card.newLink]]. L’ancien lien ne marche plus ; envoyez le nouveau.',
      },
      {
        q: 'Peut-on la mettre dans Apple Wallet ou Google Wallet ?',
        a: 'Non. C’est une page web ; le client l’ajoute plutôt à l’écran d’accueil de son téléphone.',
      },
    ],
    searchWords: [
      'carte de fidelite',
      'carte d’abonne',
      'carte membre',
      'qr code',
      'carte numerique',
      'carte digitale',
      'imprimer la carte',
      'wallet',
      'accueil',
    ],
  },
  loyalty: {
    title: 'Activer la fidélité : tampons ou points (propriétaire)',
    short:
      'Dans Plus → Fidélité, le propriétaire choisit une carte à tampons (après un certain nombre de services, le suivant est offert ou à prix réduit), des points selon le montant dépensé, ou les deux.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.loyalty]].',
      'Sous [[prepaid.loyalty.type]], choisissez [[prepaid.loyalty.stampCard]], [[prepaid.loyalty.points]], [[prepaid.loyalty.stampsAndPoints]] ou [[prepaid.loyalty.off]].',
      'Pour les tampons : réglez [[prepaid.loyalty.stampsForReward]], la [[prepaid.loyalty.reward]] ([[prepaid.loyalty.freeService]] ou [[prepaid.common.percentOff]]) et les [[prepaid.loyalty.servicesThatEarn]].',
      'Pour les points : réglez [[prepaid.loyalty.earnPoints]] et [[prepaid.loyalty.forEvery]], puis [[prepaid.loyalty.pointsForReward]] et [[prepaid.loyalty.rewardValue]].',
      'Si vous voulez, réglez quand les tampons ou les points expirent et le [[prepaid.loyalty.minimumPoints]].',
      'Vérifiez [[prepaid.loyalty.preview]], puis touchez [[common.save]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas enregistrer ?',
        a: 'Une carte à tampons a besoin d’au moins un service qui donne des tampons.',
      },
      {
        q: 'Les clients perdent-ils leurs tampons si je change les règles ?',
        a: 'Non. Les modifications valent à partir de maintenant ; les tampons et points déjà gagnés restent.',
      },
      {
        q: 'Comment un client gagne-t-il des tampons ou des points ?',
        a: 'Choisissez le client à l’encaissement. Les tampons et les points s’ajoutent quand la vente est enregistrée.',
      },
    ],
    searchWords: [
      'carte a tampons',
      'points de fidelite',
      'programme de fidelite',
      '10e coupe offerte',
      'systeme de points',
      'recompenses',
      'fideliser',
      'cagnotte',
      'fidelite',
    ],
  },
  'use-reward': {
    title: 'Utiliser une récompense ou des points à l’encaissement',
    short:
      'Choisissez le client à l’encaissement. Quand une récompense de tampons est prête, touchez Utiliser la récompense sur le service ; pour dépenser des points, indiquez combien de récompenses sous Utiliser les points.',
    steps: [
      'Ouvrez [[tabs.sale]], ajoutez les services et touchez [[sale.checkout]].',
      'Sous [[sale.customer]], choisissez le client. Ses tampons et ses points s’affichent.',
      'Récompense de tampons prête ? Sous [[prepaid.checkout.useReward]], touchez le service sur lequel elle s’applique.',
      'Points : à côté de [[prepaid.checkout.usePoints]], touchez + pour déduire des récompenses entières de la note.',
      'Touchez [[sale.save]]. Le reçu affiche les tampons et points restants.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Utiliser la récompense ?',
        a: 'Le client a besoin d’assez de tampons, et le service doit en donner (en quantité 1, pas déjà payé par un forfait ou un abonnement).',
      },
      {
        q: 'Pourquoi je ne peux pas utiliser ses points ?',
        a: 'Les points se déduisent seulement par récompenses entières, et seulement quand le client a le minimum de points fixé par le propriétaire.',
      },
      {
        q: 'Comment ajouter un tampon oublié ?',
        a: 'Sur la page du client, sous [[prepaid.loyalty.title]], touchez [[prepaid.loyalty.addStamps]]. Le propriétaire et les gérants donnent un motif ; la réception a besoin du PIN d’un gérant ou du propriétaire.',
      },
    ],
    searchWords: [
      'prestation offerte',
      'depenser des points',
      'echanger des points',
      'recompense tampons',
      'remise fidelite',
      'gratuit',
      'cadeau fidelite',
      'tampon oublie',
      'accueil',
    ],
  },
  'gift-cards': {
    title: 'Vendre et utiliser une carte cadeau',
    short:
      'Vendez une carte cadeau dans Vente comme Article libre, pour n’importe quel montant ; le client reçoit un code. Pour l’utiliser, tapez le code à l’encaissement sous Payer avec une carte cadeau.',
    steps: [
      'Pour vendre : ouvrez Plus → [[more.rows.giftCards]] et touchez [[giftCards.sell]] (ou dans [[tabs.sale]], touchez [[sale.customItem]] et choisissez [[sale.customKinds.gift_card]]).',
      'Tapez le [[giftCard.amount]] et touchez [[sale.addToBasket]].',
      'Touchez [[sale.checkout]], encaissez le paiement et touchez [[sale.save]]. Donnez au client le code affiché ; il s’imprime aussi sur le reçu.',
      'Pour utiliser : à [[sale.checkout]], tapez le code sous [[giftCard.payWith]] et touchez [[giftCard.check]].',
      'La carte paie jusqu’à ce qui reste dessus. Payez le reste autrement, puis touchez [[sale.save]].',
      'Pour voir toutes les cartes et ce qui reste, ouvrez Plus → [[more.rows.giftCards]] et cherchez par code, client ou téléphone.',
    ],
    problems: [
      {
        q: 'Pourquoi il n’y a pas de taxe sur la vente de la carte cadeau ?',
        a: 'La taxe est due quand la carte sert à payer des services ou des produits, pas quand elle est vendue.',
      },
      {
        q: 'Pourquoi il est écrit que le code est introuvable ?',
        a: 'Vérifiez le code sur le reçu. Une carte entièrement utilisée indique qu’il ne reste rien.',
      },
      {
        q: 'Pourquoi je ne peux pas rembourser une carte cadeau ?',
        a: 'Une carte cadeau se rembourse en entier, et seulement avant toute utilisation.',
      },
    ],
    searchWords: [
      'bon cadeau',
      'cheque cadeau',
      'carte kdo',
      'avoir',
      'solde carte cadeau',
      'utiliser un bon',
      'offrir',
      'cadeau',
      'code cadeau',
    ],
  },
};
