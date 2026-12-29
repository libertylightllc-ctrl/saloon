/** French text of the "pets" help articles (Release 6A): the English articles in ../pets.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_PETS: HelpTexts = {
  'pet-records': {
    title: 'Ajouter un animal et ses vaccins',
    short:
      'Dans un salon de toilettage, la page de chaque maître montre ses animaux : nom, race, poids, taille, pelage, allergies, alertes et vaccins.',
    steps: [
      'Ouvrez [[tabs.customers]] (dans un salon de toilettage : [[pets.parents]]) et touchez la personne.',
      'Sous [[pets.title]], touchez [[pets.add]].',
      'Tapez le nom et la race, et le poids si vous le connaissez. Pour un chien, la taille suit le poids ; touchez une autre taille pour la changer.',
      'Ajoutez le pelage, les allergies, les alertes et les notes, puis touchez [[common.save]].',
      'Sur la fiche de l’animal, touchez [[pets.vaccines.title]], puis [[pets.vaccines.add]]. Choisissez le vaccin et sa date de fin de validité.',
    ],
    problems: [
      {
        q: 'Où sont les visites passées d’un animal ?',
        a: 'Sur sa fiche : la date du dernier toilettage, et un bouton qui ouvre toutes les visites avec le jour, les prestations et qui les a faites.',
      },
      {
        q: 'Qui voit les alertes et les notes ?',
        a: 'Votre équipe seulement. Elles ne figurent jamais sur la page de réservation, dans les messages ou sur les reçus.',
      },
      {
        q: 'Un animal est mort ou a déménagé. Que faire ?',
        a: 'Touchez le crayon de l’animal, puis [[pets.gone.button]]. Il quitte les listes et ne reçoit plus de rappels ; ses visites passées restent. [[pets.gone.back]] annule cela.',
      },
      {
        q: 'Puis-je ajouter une photo de l’animal ou de son carnet ?',
        a: 'Pas encore. Pour l’instant, on enregistre le nom du vaccin et ses dates.',
      },
    ],
    searchWords: [
      'ajouter un animal',
      'nouveau chien',
      'chat',
      'fiche animal',
      'carnet de vaccination',
      'rage',
      'race',
      'poids du chien',
      'allergie animal',
    ],
  },
  'pet-prices': {
    title: 'Fixer des prix selon la taille et le pelage',
    short:
      'Un service pour animaux peut avoir son prix et ses minutes pour chaque taille, et un supplément selon le pelage. Les rendez-vous, la page de réservation et la vente prennent alors le bon prix tout seuls.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.services]] et touchez le service.',
      'Vérifiez que [[pets.prices.forPets]] est activé.',
      'Sous [[pets.prices.title]], tapez le prix et les minutes de chaque taille.',
      'Si un pelage demande plus de travail, tapez le supplément sous [[pets.prices.coatTitle]].',
      'Touchez [[common.save]].',
    ],
    problems: [
      {
        q: 'Et si je laisse une taille vide ?',
        a: 'Cette taille coûte le prix habituel et prend la durée habituelle.',
      },
      {
        q: 'Les rendez-vous déjà pris changent-ils ?',
        a: 'Non. Ils gardent le prix auquel ils ont été pris.',
      },
      {
        q: 'Puis-je vendre quelque chose qui n’est pas pour un animal ?',
        a: 'Oui. Désactivez [[pets.prices.forPets]] : le service a alors un seul prix et se vend sans animal.',
      },
    ],
    searchWords: [
      'prix par taille',
      'prix grand chien',
      'petit chien',
      'supplément pelage',
      'tarifs chiens',
      'prix toilettage',
    ],
  },
  'pet-settings': {
    title: 'Réglages animaux : tailles et vaccins demandés',
    short:
      'Le propriétaire fixe le poids maximal de chaque taille de chien, les vaccins demandés, et si un animal peut être accueilli sans eux.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.petSettings]].',
      'Choisissez kilos ou livres, puis tapez le poids maximal de petit, moyen et grand. [[pets.settings.giant]]',
      'Sous [[pets.settings.requiredDog]] et [[pets.settings.requiredCat]], touchez les vaccins demandés, ou tapez-en un autre.',
      'Si vous le souhaitez, activez [[pets.settings.block]].',
      'Touchez [[common.save]].',
    ],
    problems: [
      {
        q: 'Quels vaccins sont demandés au départ ?',
        a: 'Les plus courants : Rabies, DHPP et Bordetella pour les chiens, Rabies et FVRCP pour les chats, jusqu’à ce que vous enregistriez votre liste. Un animal qui ne les a pas affiche [[pets.vaccines.missingShort]], même si rien n’est bloqué.',
      },
      {
        q: 'Que bloque cet interrupteur ?',
        a: 'Seulement l’arrivée et le début du soin, quand un vaccin demandé manque ou est expiré. La réservation et le paiement ne sont jamais bloqués.',
      },
      {
        q: 'Peut-on quand même accueillir l’animal ?',
        a: 'Oui. Un gérant ou le propriétaire écrit une raison, gardée avec la visite.',
      },
      {
        q: 'La taille des animaux enregistrés change-t-elle si je change les poids ?',
        a: 'Non. Un animal enregistré garde sa taille jusqu’à ce que quelqu’un change son poids ou sa taille.',
      },
    ],
    searchWords: [
      'tailles de chien',
      'limites de poids',
      'vaccin obligatoire',
      'rage',
      'bloquer l’arrivée',
      'livres',
      'kilos',
    ],
  },
  'pet-booking': {
    title: 'Prendre rendez-vous pour un ou plusieurs animaux',
    short:
      'Dans un salon de toilettage, le rendez-vous est pris pour les animaux, pas seulement pour la personne. Plusieurs animaux d’une famille vont dans un seul rendez-vous, ensemble ou l’un après l’autre.',
    steps: [
      'Ouvrez [[tabs.queue]], touchez [[queue.new]] et choisissez [[queue.appointment]].',
      'Choisissez le [[pets.parent]], puis touchez les animaux qui viennent.',
      'Pour chaque animal, vérifiez la taille et choisissez ses services. Le prix et la durée suivent la taille et le pelage.',
      'Avec plusieurs animaux, choisissez [[pets.visit.after]] ou [[pets.visit.together]].',
      'Choisissez le jour et une heure libre, ajoutez l’acompte s’il a été payé, puis touchez [[queue.book]].',
    ],
    problems: [
      {
        q: 'Combien d’acomptes paie une famille ?',
        a: 'Un seul, pour tous les animaux. Il est déduit de la note au paiement.',
      },
      {
        q: 'Comment déplacer ou annuler tous les animaux à la fois ?',
        a: 'Touchez le bouton … de l’un d’eux et choisissez [[pets.group.move]] ou [[pets.group.cancel]]. On peut aussi déplacer ou annuler un seul animal.',
      },
      {
        q: 'Les clients peuvent-ils réserver plusieurs animaux en ligne ?',
        a: 'Oui, jusqu’à 6, sur votre page de réservation. Leur lien privé montre chaque animal, et ils peuvent y choisir à nouveau les mêmes.',
      },
    ],
    searchWords: [
      'réserver deux chiens',
      'plusieurs animaux',
      'rendez-vous famille',
      'animaux ensemble',
      'réserver un chien',
      'rendez-vous toilettage',
    ],
  },
  'pet-visit': {
    title: 'La visite de l’animal : arrivée, prêt, repris, une seule note',
    short:
      'À l’arrivée, vous confirmez la taille des animaux et voyez leurs vaccins. Quand un animal est fini, prévenez son maître, encaissez une seule fois pour tous et marquez-le repris.',
    steps: [
      'Ouvrez [[tabs.queue]] et touchez [[queue.actions.checkIn]] sur un animal. Tous les animaux de la famille s’affichent ensemble.',
      'Confirmez la taille et le pelage. Si le prix change, vous voyez l’ancien et le nouveau, et pouvez garder l’ancien.',
      'Quand le soin commence, touchez [[queue.actions.start]].',
      'Quand un animal est fini, touchez [[pets.steps.ready]]. Vous pouvez écrire un bilan de visite, puis envoyer le message prévu sur WhatsApp.',
      'Touchez [[queue.actions.complete]] pour encaisser. Tous les animaux arrivés sont sur une seule note ; désactivez [[pets.sale.together]] pour n’en payer qu’un.',
      'Quand l’animal repart, touchez [[pets.steps.pickedUp]].',
    ],
    problems: [
      {
        q: 'Pourquoi l’appli demande-t-elle qui toilette l’animal ?',
        a: 'Personne n’a été choisi pour la visite. La vente et sa commission vont à la personne que vous choisissez. Avec [[queue.actions.start]], vous pouvez choisir plus tard ; l’encaissement demande un nom.',
      },
      {
        q: 'Deux animaux d’une famille sont prêts. Dois-je toucher deux fois ?',
        a: 'Non. Toucher une fois [[pets.steps.ready]] ou [[pets.steps.pickedUp]] compte pour tous les animaux du rendez-vous qui en sont là, avec un seul message. Pour un seul animal, touchez le bouton ….',
      },
      {
        q: 'Pourquoi ne puis-je pas enregistrer l’arrivée d’un animal ?',
        a: 'Un vaccin demandé manque ou est expiré, et le propriétaire a activé [[pets.settings.block]]. Un gérant ou le propriétaire peut accueillir l’animal en écrivant une raison.',
      },
      {
        q: 'J’ai touché « prêt » par erreur.',
        a: 'Touchez le bouton … de l’animal et choisissez [[pets.steps.undo.ready]]. [[pets.steps.undo.pickedUp]] marche de la même façon.',
      },
      {
        q: 'Faut-il payer avant de reprendre l’animal ?',
        a: 'Non. On peut payer avant ou après, comme vous voulez.',
      },
      {
        q: 'Quel nom figure sur le reçu ?',
        a: 'Celui du maître, et chaque service montre le nom de l’animal.',
      },
    ],
    searchWords: [
      'animal prêt',
      'chien prêt',
      'repris',
      'animal arrivé',
      'taille changée',
      'payer deux chiens',
      'une seule note',
    ],
  },
  'pet-reminders': {
    title: 'Rappeler les vaccins aux maîtres',
    short:
      'La liste montre les animaux dont un vaccin se termine ce mois-ci ou le mois prochain. Envoyez à chaque maître un message prêt depuis votre propre WhatsApp.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.vaccinations]].',
      'Choisissez [[pets.due.thisMonth]] ou [[pets.due.nextMonth]].',
      'Touchez [[pets.due.send]] à côté d’un animal. WhatsApp s’ouvre avec le message prêt ; c’est vous qui l’envoyez.',
      'Quand le nouveau carnet arrive, ouvrez l’animal et ajoutez la nouvelle date sous [[pets.vaccines.title]]. Il quitte alors la liste.',
    ],
    problems: [
      {
        q: 'Saloqo envoie-t-il les rappels tout seul ?',
        a: 'Non. Une fois par mois, le propriétaire et les gérants reçoivent un avis dans l’application. Vous envoyez chaque message vous-même.',
      },
      {
        q: 'Pourquoi un animal n’est-il pas dans la liste ?',
        a: 'Aucune date de fin n’est enregistrée, ou il est marqué [[pets.gone.button]].',
      },
      {
        q: 'Comment savoir si quelqu’un a déjà été prévenu ?',
        a: 'La liste montre la date à laquelle le message a été ouvert.',
      },
    ],
    searchWords: [
      'rappel vaccin',
      'vaccin expiré',
      'vaccins qui se terminent',
      'rappeler sur whatsapp',
      'prochain vaccin',
    ],
  },
};
