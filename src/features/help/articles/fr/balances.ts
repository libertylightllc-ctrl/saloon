/** Help articles in French: stock, gift cards and packages from another app (Release 5B). */
import type { HelpTexts } from '../../model';

export const FR_BALANCES: HelpTexts = {
  'import-stock': {
    title: 'Apportez votre stock depuis une autre app',
    short:
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.stock]] et choisissez le fichier. Vous voyez le total avant tout enregistrement.',
    steps: [
      'Ouvrez [[more.rows.bringData]] et touchez [[bring.kind.stock]]. Sans liste, touchez [[bring.choose.blankFor]] et remplissez-la.',
      'Choisissez le fichier et vérifiez les colonnes. [[bring.match.field.product]] et [[bring.match.field.qty]] sont nécessaires.',
      "Si des produits n'ont pas de coût, indiquez ce qu'un produit vous coûte, ou mettez 0.",
      "Comparez le total avec votre ancienne app, puis touchez le bouton d'import. Le stock est ajouté à l'établissement où vous êtes.",
    ],
    problems: [
      {
        q: 'Pourquoi un produit a-t-il été exclu ?',
        a: "Chaque ligne dit pourquoi. Un produit qui a déjà du stock dans Saloqo n'est jamais remplacé : utilisez [[inventory.count]]. Un produit présent plusieurs fois avec des quantités différentes reste de côté tant que vous ne corrigez pas le fichier.",
      },
      {
        q: 'Est-ce compté comme un achat ?',
        a: "Non. Aucune facture ni dépense n'est créée, et vos ventes, votre bénéfice et votre caisse ne changent pas.",
      },
    ],
    searchWords: ['importer le stock', 'stock depuis excel', 'transférer mon stock', 'stock de mon ancienne app', 'fichier de stock'],
  },
  'import-gift-cards': {
    title: 'Apportez vos cartes cadeaux depuis une autre app',
    short:
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.gift_cards]] et choisissez le fichier avec le solde de chaque carte. Les anciens codes restent valables dans votre salon.',
    steps: [
      'Ouvrez [[more.rows.bringData]], touchez [[bring.kind.gift_cards]] et choisissez le fichier.',
      'Vérifiez les colonnes. Seul [[bring.match.field.balance]] est nécessaire ; [[bring.match.field.code]] est le code que vos clients ont déjà.',
      'Indiquez à qui sont les noms du fichier, et si la taxe a déjà été facturée à la vente des cartes.',
      "Comparez le total avec votre ancienne app, puis touchez le bouton d'import. Personne ne reçoit de message.",
      "Quand un client paie, tapez l'ancien code sous [[giftCard.name]] → [[giftCard.payWith]] et touchez [[giftCard.check]].",
    ],
    problems: [
      {
        q: 'Chaque carte reçoit-elle aussi un nouveau code ?',
        a: "Oui. Les deux codes sont dans [[more.rows.giftCards]]. La page de la carte montre seulement le nouveau, et l'ancien ne marche que si votre équipe le tape à l'encaissement.",
      },
      {
        q: 'Pourquoi certaines cartes ont-elles été exclues ?',
        a: 'Les cartes sans solde, ou dont le dernier jour est passé, ne sont pas importées. Si deux cartes du fichier ont le même code, elles restent toutes les deux de côté tant que vous ne corrigez pas le fichier. La liste donne la raison pour chaque ligne.',
      },
    ],
    searchWords: ['importer des cartes cadeaux', 'ancien code', "carte de l'ancienne app", 'anciens bons', 'transférer les bons cadeaux'],
  },
  'import-packages': {
    title: 'Apportez les forfaits avec des visites restantes',
    short:
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.packages]] et choisissez le fichier avec chaque client, service et nombre de visites restantes.',
    steps: [
      'Ouvrez [[more.rows.bringData]], touchez [[bring.kind.packages]], choisissez le fichier et vérifiez les colonnes.',
      'Répondez aux questions sur la taxe et, avec plusieurs établissements, où les forfaits peuvent être utilisés.',
      "Indiquez à quoi correspond chaque service dont le nom n'est pas dans votre liste.",
      "Sous [[bring.values.visits]], vérifiez ce qu'une visite a coûté au client, hors taxe.",
      "Comparez le total avec votre ancienne app, puis touchez le bouton d'import. Le forfait figure sur la page du client et s'utilise à l'encaissement comme les autres.",
    ],
    problems: [
      {
        q: "Un forfait a deux services. Qu'est-ce que j'écris ?",
        a: 'Une ligne par service, avec le même client, le même nom de forfait et le même dernier jour. Elles forment un seul forfait.',
      },
      {
        q: 'Pourquoi Saloqo demande-t-il ce que vaut une visite ?',
        a: "C'est ce que vous devez encore au client. Quand la visite est utilisée, ce montant devient une vente dans votre comptabilité.",
      },
    ],
    searchWords: ['importer des forfaits', 'visites restantes', "séances de l'ancienne app", 'transférer les forfaits', 'visites prépayées'],
  },
  'cancel-balance': {
    title: 'Annuler un solde que vous avez importé',
    short:
      'Ouvrez la carte cadeau ou le forfait du client, touchez [[openingBalance.cancel]], et indiquez ce que vous avez rendu et pourquoi. Seul le propriétaire peut le faire.',
    steps: [
      "Carte cadeau : ouvrez [[tabs.more]] → [[more.rows.giftCards]] et cherchez avec l'ancien ou le nouveau code. Forfait : ouvrez le client dans [[tabs.customers]].",
      'Touchez [[openingBalance.cancel]]. Vous voyez ce qui reste et le maximum que vous pouvez rendre.',
      "Indiquez le [[openingBalance.back]], ou 0, et choisissez comment vous l'avez payé.",
      'Écrivez la raison et touchez [[openingBalance.cancel]] à nouveau.',
    ],
    problems: [
      {
        q: "Pourquoi n'y a-t-il pas de bouton de remboursement ?",
        a: "Vendu dans votre ancienne app, il n'a ni vente ni reçu à rembourser dans Saloqo.",
      },
      {
        q: 'Combien puis-je rendre ?',
        a: "Pour une carte cadeau, au plus son solde. Pour un forfait, au plus la valeur des visites restantes plus votre taxe. L'écran affiche le montant.",
      },
      {
        q: 'Puis-je revenir en arrière ?',
        a: 'Non. La carte ou le forfait reste dans la liste comme [[status.cancelled]] et ne peut plus être utilisé.',
      },
    ],
    searchWords: ['rembourser une carte importée', 'rembourser un ancien forfait', 'annuler un forfait importé', "rendre l'argent ancienne app", 'le client veut son argent'],
  },
  'opening-balances': {
    title: "Soldes d'ouverture : comment ils sont comptabilisés",
    short:
      "Le stock, les cartes cadeaux et les forfaits de votre ancienne app entrent dans votre comptabilité comme soldes d'ouverture. Vos ventes, votre bénéfice et votre caisse ne changent pas.",
    steps: [
      "Le stock s'ajoute à ce que possède votre salon. La contrepartie est le capital du propriétaire.",
      "Les cartes cadeaux et les forfaits s'ajoutent à ce que vous devez à vos clients, jusqu'à leur utilisation.",
      "Une carte cadeau est taxée quand elle est utilisée, comme toujours dans Saloqo. Une visite de forfait s'utilise sans autre taxe, car elle a été facturée à la vente du forfait.",
      "Si c'était différent dans votre ancienne app, demandez à votre comptable, puis cochez [[bring.about.checked]]. La coche est conservée avec l'import.",
      'Pour comparer avec votre comptabilité, ouvrez [[more.rows.reports]] → [[reports.types.prepaid]].',
    ],
    problems: [
      {
        q: 'Pourquoi ne me demande-t-on rien sur la taxe ?',
        a: 'Les questions ne concernent que les salons qui facturent la taxe, et seulement les cartes cadeaux et les forfaits.',
      },
      {
        q: 'Et si je rends plus ou moins que ce qui restait ?',
        a: 'La différence va au capital du propriétaire, pas à votre bénéfice.',
      },
    ],
    searchWords: ["solde d'ouverture", "écriture d'ouverture", 'taxe anciennes cartes', 'comptable import', 'dette envers les clients'],
  },
};
