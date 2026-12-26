/** French text of the "services" help articles (Help A to Z, Part 3): the English articles in ../services.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_SERVICES: HelpTexts = {
  'add-service': {
    title: 'Ajouter un service et son prix',
    short:
      'Le propriétaire ajoute les services dans Plus → Services. Donnez au service un nom, une catégorie et un prix, puis enregistrez. Il apparaît aussitôt dans Vente et dans les réservations.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.services]].',
      'Touchez [[common.new]] en haut.',
      'Tapez le [[services.fields.name]].',
      'Sous [[services.fields.category]], touchez la catégorie à laquelle il appartient.',
      'Tapez le [[services.fields.price]].',
      'Si vous voulez, tapez sa durée dans [[services.fields.duration]] et les éventuelles [[services.fields.buffer]]. Les réservations s’en servent pour trouver les heures libres.',
      'Touchez [[common.save]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas le bouton Nouveau ?',
        a: 'Seul le propriétaire ajoute et modifie les services. Les autres voient la liste mais ne peuvent pas la changer.',
      },
      {
        q: 'Pourquoi ça ne s’enregistre pas ?',
        a: 'Un service a besoin d’un nom, d’une catégorie et d’un prix. Si la catégorie voulue manque, ajoutez-la d’abord sous [[services.categories]].',
      },
      {
        q: 'Pourquoi il y a des services que je n’ai jamais ajoutés ?',
        a: 'Un nouveau salon démarre avec quelques services de départ. Changez leurs noms et leurs prix, et archivez ceux que vous ne proposez pas.',
      },
      {
        q: 'Comment proposer une prestation à domicile ?',
        a: 'Quand le service à domicile est activé, la prestation affiche [[homeVisits.service.where]]. Choisissez à domicile ou les deux et, si vous voulez, un prix et des minutes propres.',
      },
      {
        q: 'Le prix peut-il dépendre de la taille du chien ?',
        a: 'Oui, dans un salon de toilettage. Le service a [[pets.prices.title]] et [[pets.prices.coatTitle]].',
      },
      {
        q: 'Peut-il coûter plus pour des cheveux longs, ou avec un senior ?',
        a: 'Oui. Les cheveux longs vont dans [[addOns.title]]. Pour un senior, utilisez [[staffPrices.title]].',
      },
    ],
    searchWords: [
      'nouveau service',
      'creer un service',
      'prestation',
      'nouvelle prestation',
      'liste des services',
      'liste de prix',
      'tarifs',
      'ajouter une coupe',
      'soin',
      'carte des prestations',
    ],
  },
  'service-categories': {
    title: 'Catégories de services',
    short:
      'Les catégories regroupent vos services, par exemple Cheveux, Ongles ou Barbe. Elles s’affichent en onglets dans Vente. Le propriétaire les ajoute et les renomme dans Services → Catégories.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.services]].',
      'Touchez [[services.categories]].',
      'Touchez [[common.new]] pour en ajouter une, ou touchez une catégorie pour la renommer.',
      'Tapez le [[services.fields.categoryName]] et choisissez une icône.',
      'Touchez [[common.save]].',
      'Pour mettre un service dans une catégorie, ouvrez le service et touchez la catégorie sous [[services.fields.category]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas archiver une catégorie ?',
        a: '[[services.archiveCategory]] n’apparaît que si aucun service actif n’y est rangé. Déplacez ses services dans une autre catégorie, ou archivez-les d’abord.',
      },
      {
        q: 'Pourquoi le nom ne s’enregistre pas ?',
        a: 'Une autre catégorie porte déjà ce nom. Choisissez-en un autre.',
      },
      {
        q: 'Pourquoi je ne vois pas une catégorie dans Vente ?',
        a: 'Vente n’affiche une catégorie que si elle contient au moins un service actif.',
      },
    ],
    searchWords: [
      'grouper les services',
      'groupes de services',
      'renommer une categorie',
      'onglets de vente',
      'famille de prestations',
      'rubrique',
      'classer',
      'categorie',
    ],
  },
  'change-price': {
    title: 'Changer un prix',
    short:
      'Le propriétaire change un prix dans Services : ouvrez le service, tapez le nouveau prix et enregistrez. Les nouvelles ventes utilisent le nouveau prix. Les ventes et reçus passés gardent le prix de vente d’origine.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.services]].',
      'Touchez le service.',
      'Tapez le nouveau [[services.fields.price]].',
      'Touchez [[common.save]].',
    ],
    problems: [
      {
        q: 'Les anciennes ventes vont-elles passer au nouveau prix ?',
        a: 'Non. Chaque vente garde le prix auquel elle a été faite : les anciens reçus et rapports restent identiques.',
      },
      {
        q: 'Le nouveau prix vaut-il pour tous mes établissements ?',
        a: 'Oui. Vos services et vos prix sont les mêmes pour tous les établissements du salon.',
      },
      {
        q: 'Comment faire un prix différent pour un seul client ?',
        a: 'Ne changez pas la liste. À l’encaissement, touchez le crayon à côté du service et tapez le prix pour cette vente, ou faites une [[sale.discount]].',
      },
    ],
    searchWords: [
      'nouveau prix',
      'modifier le prix',
      'augmenter les prix',
      'mettre a jour le prix',
      'hausse de prix',
      'tarif',
      'cout du service',
      'combien coute',
      'succursale',
    ],
  },
  'stop-service': {
    title: 'Arrêter ou supprimer un service',
    short:
      'Archivez un service que vous ne proposez plus : il disparaît de Vente et des réservations, et les anciens reçus restent justes. Un service jamais vendu, réservé ni utilisé nulle part peut être supprimé complètement.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.services]].',
      'Touchez le service.',
      'Pour ne plus le proposer, touchez [[services.archive]].',
      'Pour le supprimer complètement, touchez [[services.delete]], puis encore [[services.delete]] pour confirmer.',
      'Pour faire revenir un service archivé, touchez [[services.archived]] en haut, puis [[services.restoreRow]] sur ce service.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas supprimer un service ?',
        a: 'Un service qui a des ventes ou des réservations, ou qui fait partie d’un forfait, d’un abonnement ou d’une recette de produits, ne peut pas être supprimé. Archivez-le plutôt : il quitte les listes, et les anciens reçus et rapports restent justes.',
      },
      {
        q: 'Où est passé mon service ?',
        a: 'Il est peut-être archivé. Touchez [[services.archived]] en haut de Services pour le voir et le restaurer.',
      },
    ],
    searchWords: [
      'retirer un service',
      'cacher un service',
      'supprimer une prestation',
      'ne plus proposer',
      'restaurer un service',
      'desactiver',
      'effacer',
      'archiver',
    ],
  },
};
