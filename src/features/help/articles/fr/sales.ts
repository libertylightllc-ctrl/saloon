/** French text of the "sales" help articles (Help A to Z, Part 3): the English articles in ../sales.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_SALES: HelpTexts = {
  'quick-sale': {
    title: 'Faire une vente (Vente rapide)',
    short:
      'Ouvrez Vente, touchez les services et produits du client, puis touchez Encaisser, choisissez le client et son mode de paiement, et enregistrez la vente.',
    steps: [
      'Ouvrez [[tabs.sale]].',
      'Touchez chaque service ou produit pour l’ajouter. Utilisez + et − pour changer la quantité.',
      'Pour quelque chose qui n’est pas dans la liste, touchez [[sale.customItem]], tapez ce que c’est et le prix, puis touchez [[sale.addToBasket]].',
      'Touchez [[sale.checkout]]. (Sur une tablette ou un ordinateur, l’encaissement est déjà ouvert à côté de la liste.)',
      'Sous [[sale.customer]], trouvez le client, ou laissez-le comme invité.',
      'Touchez le membre de l’équipe qui a fait la prestation.',
      'Sous [[sale.payment]], choisissez [[sale.methods.cash]], [[sale.methods.card]] ou [[sale.methods.wallet]]. En espèces, tapez ce que le client vous donne dans [[sale.cashReceived]] et l’app affiche ce qu’il faut rendre.',
      'Touchez [[sale.save]], puis partagez le reçu ou touchez [[sale.newSale]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas l’onglet Vente ?',
        a: 'L’équipe encaisse seulement si le propriétaire l’autorise dans Plus → [[more.rows.settings]] → [[more.rows.controls]]. Les comptables ne font pas de ventes.',
      },
      {
        q: 'Pourquoi la vente ne s’enregistre pas ?',
        a: 'La caisse de ce jour est peut-être déjà clôturée : prenez la carte, ou demandez au propriétaire ou à un gérant de renvoyer le comptage. Vérifiez aussi qu’un paiement mixte correspond bien au montant dû.',
      },
      {
        q: 'Saloqo encaisse-t-il les paiements par carte en ligne ?',
        a: 'Non. Ici, Carte veut dire que le client a payé sur votre propre terminal de paiement. Saloqo enregistre le paiement ; il ne débite pas la carte.',
      },
      {
        q: 'Le client paie avec une application de paiement ou un virement. Que choisir ?',
        a: 'Saloqo n’a pas d’option à part pour les applications de paiement ou les virements. Choisissez [[sale.methods.wallet]].',
      },
      {
        q: 'Où ajouter cheveux longs ou shampooing à un service ?',
        a: 'Touchez [[addOns.title]] sous le service à l’encaissement. Cela s’affiche quand le propriétaire en a ajouté à ce service.',
      },
    ],
    searchWords: [
      'application de paiement',
      'virement',
      'encaisser',
      'caisse',
      'faire payer',
      'paiement',
      'ticket',
      'facturer',
      'vendre',
      'nouvelle vente',
      'vendre un produit',
      'note du client',
    ],
  },
  'split-payment': {
    title: 'Prendre carte et espèces dans une même vente',
    short:
      'À l’encaissement, touchez Diviser le paiement, puis tapez combien a été payé en espèces, par carte et par portefeuille. Les parts doivent faire le montant dû.',
    steps: [
      'Ajoutez les services et touchez [[sale.checkout]].',
      'Sous [[sale.payment]], touchez [[sale.splitPayment]].',
      'Tapez la part en espèces sous [[sale.methods.cash]].',
      'Tapez la part par carte sous [[sale.methods.card]] (et une éventuelle part portefeuille sous [[sale.methods.wallet]]).',
      'Vérifiez que la ligne sous les cases indique qu’il ne reste rien à répartir.',
      'Touchez [[sale.save]].',
    ],
    problems: [
      {
        q: 'Pourquoi Enregistrer est grisé ?',
        a: 'Les parts ne font pas encore le montant dû. Modifiez-les jusqu’à ce qu’il ne reste rien à répartir.',
      },
      {
        q: 'Quelle part va dans le tiroir-caisse ?',
        a: 'Seulement la part en espèces. Les parts carte et portefeuille ne changent pas les espèces attendues à la clôture de caisse.',
      },
    ],
    searchWords: [
      'paiement mixte',
      'paiement partage',
      'payer en deux fois',
      'moitie carte',
      'moitie especes',
      'deux moyens de paiement',
      'cb et liquide',
      'carte bancaire',
      'liquide',
    ],
  },
  discount: {
    title: 'Faire une remise ou changer un prix dans une vente',
    short:
      'À l’encaissement, tapez un montant dans Remise pour réduire toute la note, ou touchez le crayon à côté d’un service pour changer son prix pour cette vente seulement. Au-delà de la limite de remise de l’établissement, un gérant écrit un motif, et la réception ou un membre de l’équipe a besoin du PIN d’un gérant ou du propriétaire.',
    steps: [
      'Ajoutez les services et touchez [[sale.checkout]].',
      'Pour réduire toute la note, touchez [[sale.discount]] et tapez le montant, ou touchez un pourcentage.',
      'Pour changer le prix d’un service pour cette vente, touchez le crayon à côté du service et tapez le nouveau prix.',
      'Si une case de motif apparaît, écrivez pourquoi (au moins 3 lettres). Le motif est gardé avec la vente.',
      'Touchez [[sale.save]]. Si un PIN est demandé, un gérant ou le propriétaire tape son PIN sur ce téléphone.',
    ],
    problems: [
      {
        q: 'Qui peut faire une remise ?',
        a: 'Le propriétaire, quel que soit le montant. Un gérant au-delà de la limite écrit un motif. La réception et l’équipe au-delà de la limite ont besoin du PIN d’un gérant ou du propriétaire. Le propriétaire fixe la limite dans Plus → [[more.rows.settings]] → [[more.rows.controls]] ([[controls.discountLimit]]).',
      },
      {
        q: 'Pourquoi je ne vois pas le crayon pour changer un prix ?',
        a: 'Seuls le propriétaire, les gérants (avec un motif) et la réception (avec le PIN d’un gérant ou du propriétaire) peuvent changer un prix. L’équipe ne le peut pas.',
      },
      {
        q: 'Pourquoi il est écrit que la remise dépasse la note ?',
        a: 'La remise ne peut pas dépasser le montant de la vente. Tapez un montant plus petit.',
      },
    ],
    searchWords: [
      'reduction',
      'rabais',
      'promo',
      'promotion',
      'geste commercial',
      'prix reduit',
      'baisser le prix',
      'pin du gerant',
      'pourcentage',
      'succursale',
      'accueil',
    ],
  },
  tips: {
    title: 'Enregistrer un pourboire',
    short:
      'Tapez le pourboire dans Pourboire à l’encaissement. Le membre de l’équipe de la vente garde tout le pourboire, sans commission prélevée dessus.',
    steps: [
      'Ajoutez les services et touchez [[sale.checkout]].',
      'Touchez le membre de l’équipe qui a fait la prestation. Le pourboire est pour lui.',
      'Touchez [[sale.tip]] et tapez le montant. Sous [[pets.tip.for]], la personne qui a fait le travail est déjà choisie ; touchez un autre nom pour changer.',
      'Choisissez comment le client a payé et touchez [[sale.save]].',
      'Pour verser les pourboires depuis le tiroir, ouvrez [[more.rows.cashClosing]] et utilisez [[closing.tips]].',
    ],
    problems: [
      {
        q: 'L’animal a eu un baigneur et un toiletteur. Pour qui est le pourboire ?',
        a: 'Vous choisissez à l’encaissement : le toiletteur, le baigneur, ou [[pets.tip.split]]. Un responsable ou le propriétaire peut le changer plus tard sur la vente avec [[pets.tip.change]].',
      },
      {
        q: 'Pourquoi je ne vois pas la case Pourboire ?',
        a: 'Une vente qui ne contient que des forfaits ou des abonnements n’a pas de pourboire. Ajoutez le service à la vente pour enregistrer un pourboire.',
      },
      {
        q: 'Le pourboire est-il remboursé quand je rembourse la vente ?',
        a: 'Non, sauf si vous activez [[sales.refundTip]] dans le remboursement.',
      },
      {
        q: 'Que veut dire [[closing.unnamed.title]] ?',
        a: 'Des pourboires pour lesquels personne n’a été choisi. Le propriétaire ouvre [[more.rows.cashClosing]], touche [[closing.unnamed.choose]] et attribue chacun à une personne. La vente et le reçu ne changent pas. Tant que le pourboire n’est pas versé, le propriétaire peut ouvrir la vente et toucher [[pets.tip.change]].',
      },
      {
        q: 'Pourquoi les pourboires diffèrent-ils entre Rapports et Comptabilité ?',
        a: '[[reports.kpi.tips]] : ce que les clients ont donné dans le mois, dans un établissement. [[accounts.tips.owed]] : ce qui reste après les remboursements et les versements, pour tous les établissements.',
      },
    ],
    searchWords: [
      'tip',
      'pourboires',
      'gratification',
      'pour le coiffeur',
      'pour le barbier',
      'verser les pourboires',
      'donner un pourboire',
      'pourbouar',
      'pourboires differents dans rapports et comptabilite',
      'pourboire sans nom',
      'pourboires pas pareils',
    ],
  },
  receipt: {
    title: 'Partager ou imprimer un reçu',
    short:
      'Juste après une vente, touchez le bouton du reçu : partagez-le sur un téléphone, imprimez-le sur un ordinateur, ou envoyez-le sur WhatsApp. Pour le renvoyer plus tard, ouvrez la vente dans Plus → Ventes.',
    steps: [
      'Après avoir enregistré une vente, touchez [[sale.shareReceipt]] (téléphone), [[sale.printReceipt]] (ordinateur) ou [[sale.sendWhatsApp]].',
      'Pour le renvoyer plus tard, ouvrez [[tabs.more]] et touchez [[more.rows.sales]].',
      'Touchez la vente.',
      'Touchez [[sale.printReceipt]] / [[sale.shareReceipt]], ou [[sale.sendWhatsApp]].',
      'Le propriétaire choisit ce que le comptoir propose après une vente, et la taille du papier, dans Plus → [[more.rows.settings]] → [[more.rows.branch]] sous [[branch.receipt]] et [[branch.receiptPaper]].',
    ],
    problems: [
      {
        q: 'Pourquoi il n’y a pas de bouton de reçu après une vente ?',
        a: 'Le propriétaire a réglé [[branch.receipt]] sur [[branch.receiptModes.off]]. Vous pouvez toujours ouvrir la vente dans Plus → [[more.rows.sales]] pour l’imprimer ou l’envoyer.',
      },
      {
        q: 'Pourquoi WhatsApp me demande de choisir une discussion ?',
        a: 'Le client n’a pas de numéro de téléphone sur sa fiche : vous choisissez donc la discussion vous-même. Ajoutez son numéro pour l’envoyer directement la prochaine fois.',
      },
      {
        q: 'Comment donner une facture avec taxes et les coordonnées du client ?',
        a: 'Sur une vente avec taxes, ouvrez-la dans Ventes et touchez [[taxInvoice.title]].',
      },
      {
        q: 'Que dit le reçu sur les forfaits, les abonnements et les points ?',
        a: 'Ce qu’il reste sur un forfait ou une carte cadeau, le prochain paiement de l’abonnement avec son montant et sa date (à payer au salon), et ce que valent les points. Il porte aussi un lien vers la carte du client.',
      },
    ],
    searchWords: [
      'ticket de caisse',
      'recu whatsapp',
      'imprimer',
      'renvoyer le recu',
      'facture',
      'note',
      'pdf',
      'imprimante',
      'recu',
    ],
  },
  refund: {
    title: 'Rembourser une vente (en totalité ou en partie)',
    short:
      'Ouvrez la vente dans Plus → Ventes et touchez Rembourser. Tapez le montant (total ou partiel), choisissez comment l’argent est rendu et écrivez un motif. La vente n’est jamais supprimée : le remboursement est gardé avec elle. La réception a besoin du PIN d’un gérant ou du propriétaire.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.sales]].',
      'Touchez la vente.',
      'Touchez [[sales.refund]].',
      'Tapez le [[sales.refundAmount]]. Il commence au maximum remboursable.',
      'Choisissez comment l’argent est rendu : [[sale.methods.cash]], [[sale.methods.card]] ou [[sale.methods.wallet]].',
      'Écrivez le [[sales.reason]] (au moins 3 lettres).',
      'Si toute la vente est remboursée et que les produits peuvent être revendus, activez [[sales.restock]].',
      'Touchez le bouton de remboursement pour confirmer. Si un PIN est demandé, un gérant ou le propriétaire le tape.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Rembourser ?',
        a: 'Seuls le propriétaire, les gérants et la réception peuvent rembourser. L’équipe et les comptables ne le peuvent pas. Une vente déjà remboursée en totalité n’a plus de bouton Rembourser.',
      },
      {
        q: 'Pourquoi le remboursement demande un PIN ?',
        a: 'La réception a toujours besoin du PIN d’un gérant ou du propriétaire. Un gérant qui rembourse une vente qu’il a encaissée ou servie a besoin du PIN d’une deuxième personne.',
      },
      {
        q: 'Pourquoi je ne peux pas rembourser la vente d’un forfait ?',
        a: 'Une vente avec un forfait se rembourse seulement en totalité, avant qu’aucune séance ne soit utilisée.',
      },
    ],
    searchWords: [
      'remboursement',
      'rendre l’argent',
      'annuler une vente',
      'retour',
      'client mecontent',
      'avoir',
      'erreur de vente',
      'rembourcer',
      'accueil',
    ],
  },
  'find-sale': {
    title: 'Retrouver une ancienne vente',
    short:
      'Plus → Ventes liste les ventes récentes de cet établissement par jour, les plus récentes d’abord. Pour une vente plus ancienne, ouvrez la fiche du client : ses ventes passées y sont listées.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.sales]] (l’équipe voit [[more.rows.mySales]]).',
      'Faites défiler jusqu’au jour. Chaque ligne affiche l’heure, le client, le membre de l’équipe et le total.',
      'Touchez la vente pour voir ses lignes, ses paiements et ses remboursements.',
      'Pour une vente plus ancienne, ouvrez [[tabs.customers]], touchez le client et faites défiler jusqu’à ses ventes passées.',
      'Depuis une visite terminée dans [[tabs.queue]], touchez le bouton … puis [[queue.viewSale]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne trouve pas une ancienne vente dans Ventes ?',
        a: 'Ventes affiche seulement les ventes les plus récentes de cet établissement. Regardez plutôt sur la fiche du client.',
      },
      {
        q: 'Pourquoi je ne vois que mes propres ventes ?',
        a: 'L’équipe ne voit que ses propres ventes, et seulement si le propriétaire l’autorise à encaisser.',
      },
    ],
    searchWords: [
      'historique des ventes',
      'vente passee',
      'chercher une vente',
      'ancien ticket',
      'liste des ventes',
      'transactions',
      'hier',
      'retrouver un recu',
      'succursale',
    ],
  },
  tax: {
    title: 'Taxes : les activer, le taux et le numéro fiscal sur les reçus',
    short:
      'Quand le salon est immatriculé aux taxes (TVA, GST ou taxe de vente, selon le pays), le propriétaire les active dans Taxes et reçus. Le taux vient du barème de taxes de votre pays, et votre numéro fiscal s’imprime sur chaque reçu.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.branch]].',
      'Sous [[branch.tax]], touchez [[taxSettings.title]].',
      'Activez [[taxSettings.registered]].',
      'Si on vous le demande, choisissez votre [[taxSettings.region]].',
      'Tapez votre numéro fiscal. Son nom dépend de votre pays, par exemple TRN aux Émirats ou numéro GST (GSTIN) en Inde.',
      'Si votre pays vous laisse le choix, réglez [[taxSettings.pricesInclude]] : activé si vos prix incluent déjà les taxes, désactivé pour ajouter les taxes à la caisse.',
      'Vérifiez le reçu d’exemple, puis touchez [[common.save]].',
      'Si certains services ou produits sont taxés autrement, touchez [[taxSettings.items]] et choisissez le type de taxe de chacun.',
    ],
    problems: [
      {
        q: 'Où taper le taux de taxe ?',
        a: 'Nulle part : le taux vient du barème de taxes de votre pays (et de votre province ou État), il est donc toujours juste. Aux États-Unis, vous tapez votre taux combiné de taxe de vente.',
      },
      {
        q: 'Pourquoi il est écrit que mon numéro fiscal semble faux ?',
        a: 'Il ne correspond pas au format habituel de votre pays. Il s’enregistre quand même ; vérifiez le numéro.',
      },
      {
        q: 'Pourquoi je ne peux pas ouvrir Taxes et reçus ?',
        a: 'Seul le propriétaire peut modifier les réglages de taxes.',
      },
    ],
    searchWords: [
      'tva',
      'taux de tva',
      'numero de tva',
      'numero fiscal',
      'taxe de vente',
      'impots',
      'ht ttc',
      'prix ttc',
      'trn',
      'gst',
    ],
  },
  'google-review': {
    title: 'Demander un avis Google sur les reçus (lien et QR code)',
    short:
      'Collez votre lien d’avis Google dans Paramètres de l’établissement. Les reçus se terminent alors par une courte ligne et un QR code : le client scanne le QR code avec l’appareil photo de son téléphone et cela ouvre votre page d’avis Google. Chaque client le voit au plus une fois tous les 90 jours.',
    steps: [
      'Dans votre fiche Google Business Profile, ouvrez Lire les avis → Obtenir plus d’avis, et copiez le lien d’avis.',
      'Dans Saloqo, ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.branch]].',
      'Faites défiler jusqu’à [[googleReview.title]].',
      'Collez le lien dans [[googleReview.link]] et touchez [[googleReview.save]].',
      'Touchez [[googleReview.open]] pour vérifier qu’il ouvre votre page d’avis Google.',
      'Vérifiez que [[googleReview.switch]] est activé. Il s’active tout seul quand vous enregistrez votre premier lien.',
      'Désormais, les reçus imprimés et PDF affichent la ligne et un QR code, et les reçus WhatsApp affichent le lien. Le client pointe l’appareil photo de son téléphone vers le QR code et touche le lien qui apparaît.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas activer l’interrupteur ?',
        a: 'Ajoutez d’abord votre lien d’avis Google, puis touchez [[googleReview.save]].',
      },
      {
        q: 'Pourquoi mon lien ne s’enregistre pas ?',
        a: 'Seuls les liens d’avis de Google sont acceptés : g.page, maps.app.goo.gl, search.google.com/local/writereview ou google.com/maps. Copiez à nouveau le lien depuis votre fiche Google Business Profile.',
      },
      {
        q: 'Pourquoi ce reçu n’affichait pas le QR code ?',
        a: 'Chaque client le voit au plus une fois tous les 90 jours : ses reçus suivants ne l’affichent donc pas. Une vente sans client l’affiche toujours. Les règles de Google interdisent aussi les cadeaux ou remises contre des avis : le texte est donc fixe.',
      },
    ],
    searchWords: [
      'avis google',
      'scanner le qr code',
      'qr code sur le recu',
      'configurer avis google',
      'regler avis google',
      'parametrer avis google',
      'avis clients',
      'etoiles',
      'note google',
      'commentaires google',
      'scan',
      'succursale',
    ],
  },
};
