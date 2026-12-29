/** French text of the "customers" help articles (Help A to Z, Part 3): the English articles in ../customers.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_CUSTOMERS: HelpTexts = {
  'add-customer': {
    title: 'Ajouter un client',
    short:
      'Ouvrez Clients, touchez Nouveau, tapez le nom (et le téléphone si vous l’avez), puis touchez Enregistrer. Vous pouvez aussi ajouter un client à l’encaissement.',
    steps: [
      'Ouvrez [[tabs.customers]].',
      'Touchez [[customers.new]] en haut.',
      'Tapez le [[customers.fields.name]]. Ajoutez le [[customers.fields.phone]] si vous l’avez : il sera nécessaire plus tard pour vendre un forfait ou un abonnement.',
      'Ajoutez des [[customers.fields.preferences]], des [[customers.fields.notes]] ou une alerte sous [[customers.fields.risk]] si vous voulez.',
      'Activez [[customers.fields.marketing]] seulement si le client est d’accord.',
      'Touchez [[common.save]]. Le client reçoit un numéro client et sa page s’ouvre.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas le bouton Nouveau ?',
        a: 'Seuls le propriétaire, les gérants et la réception ajoutent des clients. Un membre de l’équipe trouve ses propres clients dans Plus → [[more.rows.myClients]].',
      },
      {
        q: 'Pourquoi il est écrit que le numéro de téléphone appartient à quelqu’un d’autre ?',
        a: 'Un autre client a déjà ce téléphone. Touchez [[customers.openProfile]] pour utiliser ce client, ou [[customers.saveAnyway]] s’ils partagent un téléphone de famille.',
      },
      {
        q: 'Comment ajouter un client pendant une vente ?',
        a: 'À [[sale.checkout]], sous [[sale.customer]], touchez [[customers.new]], tapez le nom et le téléphone, puis touchez [[customers.add]].',
      },
      {
        q: 'Où ajouter l’animal d’un client ?',
        a: 'Dans un salon de toilettage, [[tabs.customers]] s’appelle [[pets.parents]]. Ouvrez la personne et touchez [[pets.add]] sous [[pets.title]].',
      },
    ],
    searchWords: [
      'nouveau client',
      'nouvelle cliente',
      'creer un client',
      'fiche client',
      'enregistrer un client',
      'clientele',
      'contact',
      'ajouter une cliente',
      'base clients',
      'accueil',
    ],
  },
  'customer-numbers': {
    title: 'Numéros clients (C-0001) et retrouver un client',
    short:
      'Chaque client reçoit son propre numéro, comme C-0042. Il ne change jamais et n’est jamais redonné à quelqu’un d’autre : deux personnes du même nom se distinguent facilement. Cherchez par nom, téléphone ou numéro.',
    steps: [
      'Ouvrez [[tabs.customers]] (un membre de l’équipe ouvre Plus → [[more.rows.myClients]]).',
      'Touchez la case de recherche et tapez un nom, un numéro de téléphone ou un numéro client.',
      'Pour un numéro, vous pouvez taper C-0042, C42, #42 ou juste 42.',
      'Touchez le client pour ouvrir sa page. Le numéro s’affiche sous son nom.',
    ],
    problems: [
      {
        q: 'Où d’autre le numéro s’affiche-t-il ?',
        a: 'Dans la liste des clients, à l’encaissement quand vous choisissez le client, dans la file d’attente et l’agenda, sur les reçus et sur la carte du client.',
      },
      {
        q: 'J’ai cherché un ancien numéro et j’ai trouvé un autre client. Pourquoi ?',
        a: 'Ce client a été fusionné avec un autre. L’ancien numéro trouve maintenant le client qui a été gardé.',
      },
      {
        q: 'Pourquoi je ne peux pas chercher par téléphone ?',
        a: 'Un membre de l’équipe cherche seulement par nom, sauf si le propriétaire autorise l’équipe à voir le téléphone de ses clients dans Plus → [[more.rows.settings]] → [[more.rows.controls]].',
      },
    ],
    searchWords: [
      'chercher un client',
      'rechercher',
      'trouver une cliente',
      'numero client',
      'identifiant client',
      'code client',
      'meme nom',
      'recherche par telephone',
    ],
  },
  'same-phone': {
    title: 'Deux clients avec le même téléphone',
    short:
      'Quand vous tapez un numéro de téléphone qu’un autre client a déjà, l’app vous dit à qui il appartient. Ouvrez ce client si c’est la même personne, ou touchez Enregistrer quand même s’ils partagent un téléphone de famille.',
    steps: [
      'Tapez le numéro de téléphone sur [[customers.newTitle]] ou [[customers.editTitle]].',
      'Si quelqu’un l’a déjà, une case affiche son nom et son numéro client.',
      'C’est la même personne ? Touchez [[customers.openProfile]] et utilisez ce client au lieu d’en créer un nouveau.',
      'Une autre personne sur un téléphone de famille (par exemple une mère et sa fille) ? Touchez [[customers.saveAnyway]].',
      'À l’encaissement, la même case s’affiche : touchez le client dedans pour le choisir.',
    ],
    problems: [
      {
        q: 'J’ai déjà deux fiches pour la même personne. Que faire ?',
        a: 'Fusionnez-les : ouvrez le client que vous voulez garder et touchez [[customers.merge.button]].',
      },
      {
        q: 'Pourquoi il est écrit que le numéro de téléphone n’est pas correct ?',
        a: 'Le numéro est vérifié pour votre pays. Vérifiez les chiffres, ou commencez par + et l’indicatif du pays.',
      },
    ],
    searchWords: [
      'numero en double',
      'meme numero',
      'telephone partage',
      'telephone de famille',
      'deja utilise',
      'mere et fille',
      'doublon',
      'meme portable',
    ],
  },
  'merge-customers': {
    title: 'Fusionner deux clients',
    short:
      'Ouvrez le client que vous voulez garder, touchez Fusionner un doublon et choisissez l’autre fiche. Ses visites, ventes, notes, forfaits, abonnements, tampons, points et cartes cadeaux passent au client gardé.',
    steps: [
      'Ouvrez [[tabs.customers]] et touchez le client que vous voulez garder.',
      'Faites défiler jusqu’en bas et touchez [[customers.merge.button]].',
      'Cherchez l’autre fiche de la même personne et touchez-la.',
      'Vérifiez les noms, puis touchez [[customers.merge.do]].',
      'L’autre fiche quitte la liste des clients. Son ancien numéro client trouve maintenant le client gardé.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Fusionner un doublon ?',
        a: 'Seuls le propriétaire et les gérants peuvent fusionner des clients.',
      },
      {
        q: 'Peut-on annuler une fusion ?',
        a: 'Non. Vérifiez que les deux fiches sont bien la même personne avant de toucher [[customers.merge.do]].',
      },
    ],
    searchWords: [
      'doublon',
      'client en double',
      'deux fiches',
      'combiner',
      'regrouper',
      'fusion',
      'supprimer un doublon',
      'meme client',
    ],
  },
  'customer-history': {
    title: 'Les visites, le solde et les notes d’un client',
    short:
      'Ouvrez la page du client pour voir ses visites, ce qu’il lui reste (forfaits, abonnement, tampons, points, carte cadeau), ses prochaines réservations et ses notes.',
    steps: [
      'Ouvrez [[tabs.customers]] et touchez le client (un membre de l’équipe ouvre Plus → [[more.rows.myClients]]).',
      'En haut : [[customers.visits]], [[customers.lastVisit]] et [[customers.noShowsLabel]], avec les éventuelles alertes.',
      'En dessous : son [[giftCards.customerBalance]], ses [[prepaid.packages.title]], ses [[prepaid.memberships.title]] et sa [[prepaid.loyalty.title]], chacun avec ce qui reste.',
      'Sous [[customers.upcoming]], voyez ses prochaines réservations. Sous [[customers.history]], touchez une vente pour l’ouvrir.',
      'Sous [[customers.serviceNotes.title]], touchez [[customers.serviceNotes.add]] pour écrire ce qui a été fait (formule de couleur, produits), puis [[customers.serviceNotes.save]].',
      'Pour changer le nom, le téléphone, les préférences ou les notes, touchez [[common.edit]] en haut.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois que certaines visites ?',
        a: 'Un membre de l’équipe ne voit que ses propres visites et réservations avec le client, et les notes de prestation.',
      },
      {
        q: 'Pourquoi je ne vois pas le bouton Modifier ?',
        a: 'Seuls le propriétaire, les gérants et la réception modifient les détails des clients.',
      },
      {
        q: 'Qu’est-ce qui compte comme une visite ?',
        a: 'Une vente avec un service réalisé, même payé par un forfait ou un abonnement. Acheter seulement un produit, un forfait ou une carte cadeau n’est pas une visite.',
      },
      {
        q: 'Un client a acheté une carte cadeau pour un ami. Où est-elle ?',
        a: 'Sous [[giftCards.boughtFor]] sur sa page, avec le nom de l’ami. Cet argent est à l’ami, il n’est donc pas dans le solde du client.',
      },
      {
        q: 'Où enregistrer l’adresse d’un client ?',
        a: 'Quand le service à domicile est activé, la page du client a [[homeVisits.address.list]]. Le propriétaire, les gérants et la réception peuvent les ajouter, modifier et retirer.',
      },
      {
        q: 'Que contient [[bring.oldVisits.title]] ?',
        a: 'Des visites passées apportées par un import. Elles sont seulement à lire : elles ne comptent pas comme visites, ventes ou fidélité dans Saloqo.',
      },
    ],
    searchWords: [
      'historique client',
      'fiche client',
      'solde client',
      'visites passees',
      'formule couleur',
      'coloration',
      'notes de prestation',
      'ce qui reste',
      'profil client',
      'accueil',
    ],
  },
};
