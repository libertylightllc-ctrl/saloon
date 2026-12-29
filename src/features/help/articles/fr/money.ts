/** French text of the "money" help articles (Help A to Z, Part 3): the English articles in ../money.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_MONEY: HelpTexts = {
  'cash-closing': {
    title: 'Clôturer la journée (clôture de caisse)',
    short:
      'En fin de journée, ouvrez Clôture, comptez les espèces du tiroir, tapez ce que vous avez compté, cochez la case et envoyez. L’app affiche les espèces attendues et l’écart éventuel ; le propriétaire ou un gérant valide et la journée est verrouillée.',
    steps: [
      'Ouvrez l’onglet [[nav.short.cashClosing]]. Le propriétaire ouvre Plus → [[more.rows.cashClosing]].',
      'Regardez [[closing.expected]] : les espèces reportées plus les ventes en espèces du jour, moins les espèces sorties.',
      'Sous [[closing.count]], comptez le tiroir. Tapez le total dans [[closing.counted]], ou touchez [[closing.countNotes]], tapez combien vous avez de chaque billet et pièce, et touchez [[closing.useCount]].',
      'S’il manque ou s’il y a trop d’argent, tapez le [[closing.reason]]. Écrivez-le avec des mots, par exemple « Monnaie rendue deux fois ».',
      'Propriétaire ou gérant : si des espèces partent maintenant à la banque ou chez le propriétaire, touchez [[closing.takenOut]], tapez le montant et choisissez où elles vont.',
      'Cochez [[closing.confirm]].',
      'Touchez [[closing.submit]]. Le propriétaire touche plutôt [[closing.approve]], et la journée est clôturée aussitôt.',
      'Si vous avez compté 0 ou si l’écart est important, l’app vous demande de recompter. Puis elle affiche le montant et demande le motif.',
      'Le propriétaire ou un autre gérant ouvre ensuite la journée et touche [[closing.approve]], ou [[closing.sendBack]] pour recompter. Un écart important attend le propriétaire.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas les espèces attendues ?',
        a: 'Votre propriétaire a activé [[controls.blindCount]]. Comptez d’abord ; les espèces attendues et l’écart s’affichent après l’envoi du comptage.',
      },
      {
        q: 'Pourquoi je ne peux pas valider mon propre comptage ?',
        a: 'Quelqu’un d’autre valide un comptage que vous avez fait : le propriétaire ou un autre gérant.',
      },
      {
        q: 'Pourquoi il est écrit qu’une clôture précédente est en attente ?',
        a: 'La veille attend encore d’être validée. Le propriétaire ou un gérant la valide d’abord, sous [[closing.history]].',
      },
      {
        q: 'Que veut dire « Avec » suivi d’un nom ?',
        a: 'Des espèces encaissées à domicile par un styliste et pas encore remises. Elles ne sont ni dans le tiroir ni dans les espèces attendues. Touchez [[homeVisits.cash.handedIn]] quand vous les recevez.',
      },
      {
        q: 'Pourquoi dois-je compter deux fois ?',
        a: 'L’écart a atteint la limite fixée dans [[more.rows.controls]]. Recomptez, vérifiez le montant et écrivez le motif. Seul le propriétaire peut valider cette journée.',
      },
      {
        q: 'Faut-il clôturer un jour avec des ventes par carte uniquement ?',
        a: 'Non. Il affiche [[closing.day.no_cash]]. Si un jour a été oublié et que ses espèces ont été comptées plus tard, il indique avec quel jour.',
      },
    ],
    searchWords: [
      'fin de journee',
      'compter la caisse',
      'fermer la caisse',
      'faire la caisse',
      'cloture',
      'comptage du tiroir',
      'z de caisse',
      'bilan du jour',
      'ecart de caisse',
      'cloturer',
      'compter deux fois',
      'journee carte seulement',
    ],
  },
  'opening-cash': {
    title: 'Saisir le fond de caisse initial',
    short:
      'Le fond de caisse initial, ce sont les espèces dans le tiroir le jour où vous commencez à utiliser l’app. Le propriétaire le saisit une seule fois dans Paramètres de l’établissement. Ensuite, chaque jour commence avec ce qui a été compté à la dernière clôture.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.branch]].',
      'Trouvez [[branch.openingCash]].',
      'Comptez le tiroir et tapez le [[branch.fields.openingCash]].',
      'Touchez [[branch.setOpeningCash]]. Il apparaît comme [[closing.opening]] à la première clôture de caisse.',
      'Plus tard, pour mettre de la monnaie dans le tiroir, ouvrez Clôture de caisse et touchez [[closing.addCash.button]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas modifier le fond de caisse initial ?',
        a: 'Il se saisit une seule fois. Ensuite, le comptage de chaque clôture est reporté. Pour ajouter des espèces au tiroir, utilisez [[closing.addCash.button]] dans Clôture de caisse.',
      },
      {
        q: 'Pourquoi je ne vois pas Paramètres de l’établissement ?',
        a: 'Seul le propriétaire saisit le fond de caisse initial. Les gérants et la réception utilisent [[closing.addCash.button]] dans Clôture de caisse.',
      },
    ],
    searchWords: [
      'fond de caisse',
      'caisse de depart',
      'especes dans le tiroir',
      'monnaie',
      'solde d’ouverture',
      'argent de depart',
      'ouverture de caisse',
      'rendu monnaie',
      'succursale',
      'accueil',
    ],
  },
  expenses: {
    title: 'Enregistrer une dépense',
    short:
      'Ouvrez Plus → Dépenses, touchez Nouveau, tapez le montant, choisissez une catégorie et le mode de paiement, puis touchez Enregistrer la dépense. Les espèces prises dans le tiroir baissent les espèces attendues.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.expenses]].',
      'Touchez [[common.new]].',
      'Tapez le [[expenses.amount]] et choisissez une [[expenses.category]] (le propriétaire peut ajouter une [[expenses.newCategory]]). Touchez « Les… » pour les voir toutes.',
      'Sous [[expenses.paidBy]], choisissez [[expenses.methods.cash]], [[expenses.methods.card]] ou [[expenses.methods.bank]].',
      'Choisissez la [[expenses.date]] et ajoutez une [[expenses.note]].',
      'Si votre salon est immatriculé aux taxes et que la facture indique des taxes, activez l’interrupteur des taxes et vérifiez le montant.',
      'Ajoutez une [[receipts.photo]] si vous en avez une, puis touchez [[expenses.save]].',
    ],
    problems: [
      {
        q: 'Comment supprimer une dépense erronée ?',
        a: 'Les dépenses ne sont jamais supprimées. Le propriétaire l’ouvre et touche [[expenses.reverse]] avec un motif ; elle reste enregistrée, marquée contrepassée.',
      },
      {
        q: 'Pourquoi il est écrit qu’il n’y a pas assez d’espèces dans le tiroir ?',
        a: 'Le tiroir ne peut pas payer plus que ce qu’il contient. Payez autrement, ou enregistrez d’abord les espèces que vous y mettez avec [[closing.addCash.button]] dans Clôture de caisse.',
      },
      {
        q: 'Pourquoi je ne peux pas choisir Espèces ?',
        a: 'Le comptable enregistre seulement les paiements par carte et par virement ; les espèces du tiroir sont pour le propriétaire, les gérants et la réception.',
      },
    ],
    searchWords: [
      'ajouter une depense',
      'frais',
      'charge',
      'cout',
      'facture payee',
      'loyer',
      'electricite',
      'sortie d’argent',
      'achat',
      'depence',
      'accueil',
    ],
  },
  'petty-cash': {
    title: 'Petite caisse',
    short:
      'La petite caisse, c’est un petit paiement pris directement dans le tiroir, comme le thé ou les produits de ménage. La réception ouvre Plus → Petite caisse, prend en photo le reçu et enregistre ; au-delà de la limite du propriétaire, le PIN d’un gérant ou du propriétaire est nécessaire.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.pettyCash]] (le propriétaire et les gérants touchent [[more.rows.expenses]]).',
      'Touchez [[common.new]].',
      'Tapez le [[expenses.amount]] et choisissez une [[expenses.category]].',
      'Sous [[receipts.photoNeeded]], touchez [[receipts.takePhoto]] ou [[receipts.choosePhoto]].',
      'Ajoutez une [[expenses.note]] et touchez [[expenses.save]].',
      'Au-delà de la limite, un gérant ou le propriétaire choisit son nom et tape son PIN pour valider.',
    ],
    problems: [
      {
        q: 'Pourquoi Enregistrer est désactivé ?',
        a: 'La réception doit ajouter une photo du reçu, un montant et une catégorie.',
      },
      {
        q: 'Pourquoi un PIN est nécessaire ?',
        a: 'Le montant dépasse la limite de petite caisse fixée par le propriétaire dans Plus → [[more.rows.settings]] → [[more.rows.controls]]. Un gérant ou le propriétaire valide avec son PIN de changement rapide.',
      },
      {
        q: 'Pourquoi il est écrit qu’il n’y a pas assez d’espèces dans le tiroir ?',
        a: 'La petite caisse sort du tiroir : elle ne peut donc pas dépasser ce que le tiroir contient aujourd’hui.',
      },
    ],
    searchWords: [
      'depense en especes',
      'petite depense',
      'payer avec le tiroir',
      'argent du the',
      'cafe',
      'menage',
      'sortie de caisse',
      'menues depenses',
      'accueil',
    ],
  },
  'suppliers-bills': {
    title: 'Fournisseurs et factures : ajouter une facture et la payer',
    short:
      'Ouvrez Plus → Fournisseurs et factures, touchez Nouvelle facture, choisissez le fournisseur, ajoutez ce qui a été acheté et enregistrez. Payez maintenant ou plus tard ; les articles en stock entrent dans le stock.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.suppliersBills]].',
      'Touchez [[purchases.newBill]]. Le même bouton se trouve dans [[more.rows.inventory]].',
      'Sous [[purchases.supplier]], choisissez le fournisseur, ou touchez [[purchases.newSupplier]].',
      'Tapez le [[purchases.invoiceRef]] et choisissez la [[purchases.billDate]].',
      'Sous [[purchases.payment.title]], choisissez [[purchases.payment.credit]] pour payer plus tard, ou la façon dont elle a été payée maintenant.',
      'Sous [[purchases.lines]], ajoutez chaque article : [[purchases.addStockItem]] pour les produits qui entrent en stock, [[purchases.addOtherLine]] pour tout le reste.',
      'Ajoutez la [[purchases.photo]] et touchez [[purchases.saveBill]].',
      'Pour payer plus tard : ouvrez la facture, touchez [[purchases.pay]], tapez le [[purchases.amountPaid]], choisissez comment, et touchez [[purchases.payAmount]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas payer la facture ?',
        a: 'Le propriétaire ou le comptable enregistre les paiements aux fournisseurs. Un gérant peut seulement ajouter des factures.',
      },
      {
        q: 'Comment annuler une facture erronée ?',
        a: 'Le propriétaire touche [[purchases.reverse]] sur une facture encore impayée. Le stock qu’elle avait ajouté ressort ; la facture reste enregistrée.',
      },
    ],
    searchWords: [
      'facture fournisseur',
      'achat',
      'achats',
      'payer le fournisseur',
      'grossiste',
      'acheter du stock',
      'achat a credit',
      'commande',
      'fournisseur',
    ],
  },
  accounting: {
    title: 'Comptabilité : bénéfice, balance et livres',
    short:
      'La comptabilité montre d’où viennent les chiffres : les recettes, charges et résultat du mois, les taxes collectées, chaque écriture du journal et la balance. Les livres s’écrivent tout seuls à chaque vente, dépense et facture.',
    steps: [
      'Ouvrez Plus → [[more.rows.accounts]]. Le comptable ouvre l’onglet [[tabs.accountsTab]].',
      'Dans [[accounts.tabs.overview]], voyez les espèces attendues du jour et le mois : [[accounts.revenue]], [[accounts.costs]] et [[accounts.result]].',
      '[[accounts.tips.owed]] montre les pourboires encaissés, remboursés et versés, et ce qui reste dû à l’équipe.',
      'Ouvrez [[accounts.tabs.journal]] pour voir chaque écriture, avec ce qui l’a créée.',
      'Ouvrez [[accounts.tabs.balance]] pour voir le débit et le crédit de chaque compte. Il doit être écrit [[accounts.balancedYes]].',
      'Ouvrez [[accounts.tabs.history]] pour voir qui a fait quoi, et les connexions.',
      'Pour verrouiller un mois terminé ou exporter le grand livre, touchez [[accounts.months]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Comptabilité ?',
        a: 'Seuls le propriétaire et le comptable voient les livres.',
      },
      {
        q: 'Comment corriger une écriture erronée ?',
        a: 'Les écritures ne sont jamais modifiées. Remboursez la vente, ou contrepassez la dépense ou la facture ; la correction est passée comme une nouvelle écriture.',
      },
    ],
    searchWords: [
      'compte de resultat',
      'benefice',
      'chiffre d’affaires',
      'grand livre',
      'journal',
      'balance',
      'compta',
      'tenue des comptes',
      'revenus',
      'expert-comptable',
    ],
  },
  'close-period': {
    title: 'Clôturer un mois dans les livres',
    short:
      'Clôturer un mois le verrouille : plus rien ne peut y être passé. Ouvrez Comptabilité, touchez Mois, puis Clôturer sur un mois terminé.',
    steps: [
      'Ouvrez Plus → [[more.rows.accounts]] (le comptable ouvre l’onglet [[tabs.accountsTab]]).',
      'Touchez [[accounts.months]] en haut.',
      'À côté d’un mois terminé, touchez [[accounts.period.close]].',
      'Lisez la note et touchez [[accounts.period.confirmClose]].',
      'Pour tout exporter pour votre comptable, touchez [[accounts.exportLedger]].',
      'Pour rouvrir un mois clôturé, le propriétaire touche [[accounts.period.reopen]], tape un [[accounts.period.reason]] et touche [[accounts.period.confirmReopen]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Clôturer sur ce mois ?',
        a: 'Seuls les mois terminés peuvent être clôturés. Le mois en cours attend d’être fini.',
      },
      {
        q: 'Pourquoi il est écrit que les livres ne sont pas équilibrés ?',
        a: 'Vérifiez d’abord [[accounts.tabs.balance]] ; les débits et les crédits doivent être égaux pour que le mois puisse être clôturé.',
      },
      {
        q: 'Pourquoi une vente indique que la période est clôturée ?',
        a: 'Ce mois est verrouillé. Utilisez la date du jour, ou demandez au propriétaire de rouvrir le mois.',
      },
    ],
    searchWords: [
      'fin de mois',
      'verrouiller le mois',
      'cloture mensuelle',
      'cloture de periode',
      'rouvrir le mois',
      'exporter le grand livre',
      'arreter les comptes',
      'mois',
    ],
  },
  'home-cash': {
    title: 'Espèces des visites à domicile : Espèces remises',
    short:
      'Les espèces encaissées à domicile par un styliste restent à son nom, pas dans le tiroir, jusqu’à leur remise. La clôture les affiche avec « Avec » et le nom du styliste.',
    steps: [
      'Ouvrez l’onglet [[nav.short.cashClosing]]. Le propriétaire ouvre Plus → [[more.rows.cashClosing]].',
      'Regardez [[homeVisits.cash.title]] : qui a encore des espèces, et combien.',
      'Comptez les espèces remises par le styliste, puis touchez [[homeVisits.cash.handedIn]].',
      'S’il manque les espèces d’une visite, décochez-la.',
      'Confirmez et mettez les espèces dans le tiroir. Elles comptent maintenant dans les espèces attendues du jour.',
    ],
    problems: [
      {
        q: 'Ces espèces comptent-elles dans les espèces attendues ?',
        a: 'Pas avant leur remise. Elles s’ajoutent alors au tiroir ce jour-là.',
      },
      {
        q: 'Et si elles ne sont pas remises aujourd’hui ?',
        a: 'Vous pouvez quand même clôturer. Elles restent au nom du styliste le lendemain.',
      },
      {
        q: 'Puis-je recevoir mes propres espèces ?',
        a: 'Non, une autre personne de la réception s’en charge. Seul le propriétaire peut recevoir les siennes.',
      },
      {
        q: 'Le styliste est déjà revenu et j’enregistre le paiement. Que faire ?',
        a: 'À l’encaissement, activez [[homeVisits.pay.inDrawer]] : les espèces vont directement dans le tiroir.',
      },
    ],
    searchWords: [
      'especes remises',
      'especes chez le styliste',
      'especes a domicile',
      'recuperer les especes',
      'argent pas dans la caisse',
      'remettre les especes',
    ],
  },
};
