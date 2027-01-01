/** French text of the "stock" help articles (Help A to Z, Part 3): the English articles in ../stock.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_STOCK: HelpTexts = {
  'add-product': {
    title: 'Ajouter un produit ou un outil',
    short:
      'Le propriétaire ajoute chaque produit et outil dans Plus → Stock et outils. Les produits de revente qui ont un prix de vente peuvent ensuite être vendus dans Vente.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.inventory]].',
      'Touchez [[inventory.add]] en haut.',
      'Tapez le [[inventory.fields.name]].',
      'Sous [[inventory.fields.kind]], choisissez [[inventory.kinds.consumable]] (utilisé pendant les services), [[inventory.kinds.retail]] (vendu aux clients) ou [[inventory.kinds.tool]].',
      'Sous [[inventory.fields.unit]], choisissez comment vous le comptez, par exemple en [[inventory.units.pcs]] ou en [[inventory.units.ml]].',
      'Remplissez [[inventory.fields.reorder]] et [[inventory.fields.packSize]]. Pour un produit de revente, tapez aussi le [[inventory.fields.price]].',
      'Touchez [[common.save]]. Le nouvel article s’ouvre, sans rien en stock tant que vous n’avez pas saisi le stock initial ou réceptionné une livraison.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Ajouter un article ?',
        a: 'Seul le propriétaire ajoute et modifie les articles. Les autres peuvent voir la liste (la réception et l’équipe la voient sous [[more.rows.stock]]).',
      },
      {
        q: 'Pourquoi je ne peux pas enregistrer l’article ?',
        a: 'Chaque article a besoin d’un nom, et un produit de revente d’un prix de vente. Chaque nom ne peut servir qu’une fois : « [[errors.item_exists]] »',
      },
      {
        q: 'Comment arrêter d’utiliser un article sans perdre son historique ?',
        a: 'Ouvrez l’article, touchez [[common.edit]] et désactivez [[inventory.fields.active]]. Il quitte les listes mais garde ses mouvements.',
      },
    ],
    searchWords: [
      'nouveau produit',
      'ajouter au stock',
      'inventaire',
      'article',
      'shampoing',
      'produit de vente',
      'consommable',
      'materiel',
      'outil',
      'ciseaux',
      'accueil',
    ],
  },
  'opening-stock': {
    title: 'Compter votre stock initial',
    short:
      'Quand vous commencez avec Saloqo, saisissez ce qui est sur vos étagères maintenant et ce que chaque article a coûté. Faites-le une fois, après avoir ajouté vos articles.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.inventory]].',
      'Touchez [[inventory.opening.title]].',
      'Pour chaque article sur l’étagère, tapez la [[inventory.opening.qty]] que vous avez maintenant.',
      'Tapez le [[inventory.opening.cost]] : ce que vous avez payé pour une unité, dans l’unité de comptage de l’article.',
      'Laissez vides les articles que vous n’avez pas. Vous pourrez les compter plus tard.',
      'Touchez [[inventory.opening.save]]. La valeur totale entre dans vos livres comme stock initial.',
    ],
    problems: [
      {
        q: 'Puis-je importer mon stock depuis un fichier ?',
        a: 'Oui : ouvrez [[more.rows.bringData]] et touchez [[bring.kind.stock]]. Les articles déjà comptés ici ne changent pas.',
      },
      {
        q: 'Pourquoi je ne peux pas enregistrer ?',
        a: 'Tapez une quantité supérieure à 0 pour au moins un article, et un coût pour chaque article qui a une quantité.',
      },
      {
        q: 'J’ai déjà enregistré le stock initial. Comment corriger un chiffre ?',
        a: 'Chaque article est compté une seule fois par établissement. Un article déjà compté affiche [[inventory.opening.done]], et un nouvel enregistrement est refusé. Pour corriger un chiffre, utilisez [[inventory.count]].',
      },
      {
        q: 'Pourquoi je ne vois pas Stock initial ?',
        a: 'Seul le propriétaire saisit le stock initial.',
      },
    ],
    searchWords: [
      'stock de depart',
      'stock d’ouverture',
      'inventaire de depart',
      'premier inventaire',
      'quantites',
      'valeur du stock',
      'saisir le stock',
      'etageres',
      'succursale',
    ],
  },
  'stock-count': {
    title: 'Compter le stock et corriger les écarts',
    short:
      'Comptez ce qui est sur l’étagère et tapez-le. Saloqo met le stock à votre comptage et montre de combien la valeur a changé.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.inventory]].',
      'Touchez [[inventory.count]].',
      'Pour chaque article compté, tapez ce qui est sur l’étagère. Sous chaque article, vous voyez ce que disent les livres et l’écart.',
      'Laissez vides les articles que vous n’avez pas comptés : ils sont ignorés.',
      'Ajoutez une [[inventory.countNote]] si vous voulez, par exemple qui a compté.',
      'Touchez [[inventory.countSave]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Comptage du stock ?',
        a: 'Seuls le propriétaire et les gérants comptent le stock.',
      },
      {
        q: 'Comment retirer un article cassé ou périmé ?',
        a: 'Le propriétaire ouvre l’article, touche [[inventory.adjust]], choisit [[inventory.adjustOut]] et tape le motif. Chaque changement demande un motif.',
      },
      {
        q: 'Pourquoi un article est en dessous de zéro ?',
        a: 'On en a vendu ou utilisé plus que ce que disaient les livres, souvent parce qu’une livraison n’a pas été saisie. Comptez-le pour mettre le vrai chiffre.',
      },
    ],
    searchWords: [
      'inventaire',
      'faire l’inventaire',
      'inventaire des produits',
      'ecart de stock',
      'stock faux',
      'perime',
      'casse',
      'ajuster le stock',
      'stock negatif',
      'recompter',
    ],
  },
  deliveries: {
    title: 'Réceptionner une livraison',
    short:
      'La personne à la porte enregistre ce qui est arrivé, sans les prix. Ensuite, le propriétaire, un gérant ou le comptable ajoute les prix de la facture : cela crée la facture fournisseur et met les articles en stock.',
    steps: [
      'Ouvrez [[tabs.more]], touchez [[more.rows.inventory]] (la réception voit [[more.rows.stock]]), puis touchez [[deliveries.receive]].',
      'Sous [[deliveries.from]], choisissez le fournisseur, ou touchez [[deliveries.otherSupplier]] et tapez son nom.',
      'Sous [[deliveries.items]], touchez chaque article arrivé. Tapez la [[purchases.qtyPacks]] et vérifiez [[purchases.packHolds]].',
      'Ajoutez la [[deliveries.notePhoto]] et touchez [[deliveries.save]]. Rien n’entre encore en stock.',
      'Pour ajouter les prix (propriétaire, gérant ou comptable) : ouvrez [[deliveries.title]] et touchez la livraison sous [[deliveries.status.waiting]].',
      'Sous [[deliveries.addPrices]], tapez le [[purchases.unitPrice]] d’un paquet pour chaque article, d’après la facture.',
      'Touchez [[deliveries.savePrices]]. La facture est enregistrée comme impayée, et le stock augmente.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas enregistrer la livraison ?',
        a: 'Pour chaque article, il faut le nombre de paquets arrivés et ce que contient un paquet. La réception doit aussi ajouter une photo du bon de livraison ou de la facture.',
      },
      {
        q: 'Pourquoi le stock n’a pas augmenté ?',
        a: 'Une livraison n’entre en stock qu’une fois ses prix saisis. D’ici là, elle apparaît comme [[deliveries.status.waiting]].',
      },
      {
        q: 'Une livraison a été saisie par erreur. Que faire ?',
        a: 'Ouvrez-la et touchez [[deliveries.cancel]], avec un motif. Tant qu’elle attend ses prix, la personne qui l’a reçue, le propriétaire, un gérant ou le comptable peut l’annuler.',
      },
    ],
    searchWords: [
      'livraison',
      'colis',
      'marchandise',
      'reception',
      'bon de livraison',
      'commande arrivee',
      'fournisseur',
      'recevoir',
      'reapprovisionnement',
      'accueil',
    ],
  },
  'product-list': {
    title: 'Ajouter des produits avec un nom et un prix',
    short:
      'Avec Starter, vous avez une liste simple de produits à vendre. Ajoutez un nom et un prix, puis vendez dans Vente rapide. Le stock n’est pas compté.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[sale.products]].',
      'Touchez [[common.add]].',
      'Tapez le nom et le prix de vente, puis touchez [[common.save]].',
      'Dans [[tabs.sale]], touchez le produit pour l’ajouter à la note.',
    ],
    problems: [
      {
        q: 'Où compter le stock ?',
        a: 'Compter le stock, les livraisons et les factures fournisseurs font partie d’Advanced et Team.',
      },
      {
        q: 'Je viens d’Advanced. Mes produits sont-ils toujours là ?',
        a: 'Oui. Ils restent dans la liste et vous pouvez les vendre. Les quantités sont gardées si vous revenez. Les fournitures et outils d’avant sont listés en dessous, en lecture seule.',
      },
    ],
    searchWords: ['shampoing', 'vendre un produit', 'ajouter un produit', 'prix du produit', 'produits simples'],
  },
};
