/** French text of the "pay" help articles (Help A to Z, Part 3): the English articles in ../pay.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_PAY: HelpTexts = {
  payroll: {
    title: 'Faire la paie',
    short:
      'Une fois par mois : calculez la paie, vérifiez-la, validez-la, puis payez chaque personne en espèces ou par virement. Aux Émirats, pour l’équipe payée via le WPS, vous cochez aussi quand la banque l’a envoyé.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.payroll]]. Choisissez le mois en haut.',
      'Pour ajouter d’abord une prime, une retenue ou une avance, touchez [[payroll.adjustments]], puis [[common.new]].',
      'Touchez [[payroll.generate]]. Le salaire de base, la commission, les congés, les primes, les retenues et les avances sont additionnés pour chaque personne.',
      'Vérifiez chaque personne. Si quelque chose a changé depuis, touchez [[payroll.regenerate]]. Quand la paie n’est plus à jour, un avertissement en haut montre la commission actuelle et celle de cette paie.',
      'Le propriétaire touche [[payroll.approve]]. Rien n’entre dans les livres avant cela.',
      'Touchez une personne, puis [[payroll.payBy.cash]] ou [[payroll.payBy.bank]]. Pour un virement, vous pouvez choisir le jour où il est parti.',
      'Émirats seulement : pour une personne marquée [[staff.wpsYes]], ouvrez sa fiche de paie et touchez [[payroll.wpsMark]] quand la banque a envoyé le salaire. La fiche affiche alors [[payroll.wps.proven]].',
    ],
    problems: [
      {
        q: 'J’ai déjà payé la commission. Est-elle payée deux fois ?',
        a: 'Non. La commission marquée payée dans [[more.rows.commission]] n’est pas reprise dans la paie de ce mois.',
      },
      {
        q: 'Pourquoi je ne peux pas valider la paie ?',
        a: 'Seul le propriétaire valide ; le comptable la calcule. Si les données de paie ont changé depuis le calcul, touchez d’abord [[payroll.regenerate]]. Avant la fin du mois, utilisez [[payroll.early.approve]] et donnez un motif.',
      },
      {
        q: 'Pourquoi je ne peux pas modifier un mois validé ?',
        a: '« [[errors.payroll_approved]] » Ajoutez plutôt une prime ou une retenue sur le mois suivant.',
      },
      {
        q: 'Y a-t-il un fichier WPS à envoyer à la banque ?',
        a: 'Non. Vous cochez seulement chaque salaire WPS quand la banque l’a envoyé. Gardez le papier de la banque chez vous. Le WPS n’apparaît que pour les salons aux Émirats ; ailleurs, vous payez et téléchargez chaque fiche de paie en PDF.',
      },
      {
        q: 'Pourquoi la commission est-elle différente sur d’autres écrans ?',
        a: 'La paie garde les chiffres du moment du calcul. [[more.rows.commission]] et Rapports comptent toutes les ventes jusqu’à maintenant. Touchez [[payroll.regenerate]].',
      },
    ],
    searchWords: [
      'salaires',
      'salaire',
      'payer l’equipe',
      'payer les employes',
      'fiche de paie',
      'bulletin de salaire',
      'fin de mois',
      'virement',
      'wps',
      'paye',
      'paie pas a jour',
      'commission differente dans la paie',
    ],
  },
  commission: {
    title: 'Régler la commission d’un membre de l’équipe',
    short:
      'Chaque membre de l’équipe a un seul pourcentage de commission sur sa fiche. Il le touche sur les services qu’il fait, après remise et hors taxes, et elle s’additionne dans [[more.rows.commission]].',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.staff]].',
      'Touchez la personne.',
      'Touchez [[common.edit]].',
      'Tapez la [[staff.fields.commission]], par exemple 30.',
      'Touchez [[common.save]].',
      'La commission compte sur chaque vente où la personne est choisie comme membre de l’équipe pour le service.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas changer la commission ?',
        a: 'Seul le propriétaire modifie les fiches de l’équipe. Le chiffre doit être entre 0 et 100.',
      },
      {
        q: 'Pourquoi il n’y a pas de commission sur un pourboire, un forfait ou un abonnement ?',
        a: 'Tout le pourboire va au membre de l’équipe : il n’y a donc pas de commission dessus. Personne ne touche de commission sur les forfaits et les abonnements.',
      },
      {
        q: 'Puis-je donner des taux différents selon les services ?',
        a: 'Non. Il y a un seul pourcentage par personne. Vous pouvez payer un supplément en prime dans [[payroll.adjustments]].',
      },
    ],
    searchWords: [
      'pourcentage',
      'taux de commission',
      'part du coiffeur',
      'part du barbier',
      'com',
      'remuneration',
      'commision',
      'pourcentage employe',
    ],
  },
  'my-pay': {
    title: 'Ma paie : ce que voit un membre de l’équipe',
    short:
      'Ma paie affiche votre commission et vos pourboires du mois, les éventuelles avances, primes ou retenues, et vos fiches de paie dès que le propriétaire valide un mois.',
    steps: [
      'Touchez [[tabs.pay]] en bas.',
      'En haut, voyez [[myPay.commission]], [[myPay.advances]] et [[myPay.tips]].',
      'Sous [[myPay.thisMonth]], voyez chaque prime, retenue ou avance.',
      'Sous [[myPay.payslips]], touchez un mois pour voir la fiche de paie complète.',
      'Touchez [[payroll.slip.download]] pour en garder une copie.',
      'Pour votre ligne de ventes, ouvrez [[tabs.more]] et touchez [[more.rows.myReport]].',
    ],
    problems: [
      {
        q: 'Où est la commission qu’on m’a payée ?',
        a: 'Quand la commission est payée à part, [[myPay.title]] montre le montant et le jour du paiement.',
      },
      {
        q: 'Pourquoi je ne vois pas de fiche de paie ?',
        a: 'Vos fiches de paie apparaissent dès que le propriétaire valide un mois.',
      },
      {
        q: 'Pourquoi ma commission semble basse ?',
        a: 'La commission compte seulement sur les services où vous êtes choisi dans la vente, après remise et hors taxes. Demandez à la réception de vous choisir sur chaque service.',
      },
      {
        q: 'Pourquoi je ne vois pas Ma paie ?',
        a: 'Ma paie est réservée aux accès Styliste / thérapeute. Le propriétaire et le comptable voient la paie de tout le monde dans [[more.rows.payroll]].',
      },
    ],
    searchWords: [
      'mon salaire',
      'ma commission',
      'mes pourboires',
      'fiche de paie',
      'combien je gagne',
      'avance sur salaire',
      'prime',
      'bulletin',
      'mes gains',
      'accueil',
    ],
  },
  attendance: {
    title: 'Pointer l’arrivée et le départ',
    short:
      'L’équipe et la réception pointent sur l’Accueil. Le propriétaire et les gérants peuvent pointer pour n’importe qui dans Présences, et corriger un départ oublié.',
    steps: [
      'Sur [[tabs.home]], trouvez [[attendance.myDay]] et touchez [[attendance.clockIn]] en arrivant.',
      'Vous sortez un moment ? Touchez [[attendance.startBreak]], puis [[attendance.endBreak]] à votre retour.',
      'En fin de journée, touchez [[attendance.clockOut]] et confirmez.',
      'Propriétaire ou gérant : ouvrez [[tabs.more]] et touchez [[more.rows.attendance]] pour voir qui est là, en retard ou absent aujourd’hui.',
      'Touchez le bouton à côté d’une personne pour pointer pour elle, tapez l’[[attendance.time]] et confirmez.',
      'Sous les départs oubliés, touchez [[attendance.missed.fix]] et tapez l’heure de départ.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Ma journée sur l’Accueil ?',
        a: 'Cela s’affiche pour l’équipe et la réception qui ont une fiche dans cet établissement. Le propriétaire et les gérants utilisent [[more.rows.attendance]].',
      },
      {
        q: 'J’ai pointé mon départ par erreur. Que faire ?',
        a: 'Touchez [[attendance.backToWork]]. Votre journée continue, et le temps passé dehors compte comme une pause.',
      },
      {
        q: 'Pourquoi la réception a besoin d’un PIN pour pointer quelqu’un d’autre ?',
        a: 'Pointer pour une autre personne demande le PIN d’un gérant ou du propriétaire, pour que personne ne pointe à la place d’un collègue.',
      },
    ],
    searchWords: [
      'pointage',
      'pointeuse',
      'presence',
      'heure d’arrivee',
      'heure de depart',
      'retard',
      'pause',
      'feuille de presence',
      'badger',
      'heures travaillees',
      'succursale',
      'accueil',
    ],
  },
  'leave-request': {
    title: 'Demander un congé',
    short:
      'Demandez un congé dans Plus → Congés. Le propriétaire ou un gérant le valide, et vous recevez une alerte avec la réponse.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.leave]].',
      'Si vous voyez des onglets, touchez [[leave.tabs.mine]]. Vos jours pris et restants s’affichent ici.',
      'Touchez [[leave.request]].',
      'Choisissez le [[leave.fields.type]] et la date de début ([[leave.fields.from]]).',
      'Choisissez [[leave.fields.length]]. Pour plus d’un jour, choisissez la date de fin ([[leave.fields.to]]).',
      'Ajoutez une [[leave.fields.note]] si vous voulez, puis touchez [[leave.request]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas envoyer ma demande ?',
        a: '« [[errors.leave_overlaps]] » Ou les dates sont en dehors de votre période au salon ou à plus d’un an.',
      },
      {
        q: 'Comment retirer une demande ?',
        a: 'Ouvrez-la et touchez [[leave.withdraw]] tant qu’elle est [[leave.status.requested]].',
      },
      {
        q: 'Pourquoi un gérant ne peut pas valider son propre congé ?',
        a: 'Le congé d’un gérant est décidé par le propriétaire.',
      },
    ],
    searchWords: [
      'jour de repos',
      'vacances',
      'conges payes',
      'arret maladie',
      'maladie',
      'absence',
      'conge annuel',
      'poser un jour',
      'repos',
    ],
  },
  'leave-approve': {
    title: 'Valider les congés et régler les types de congé',
    short:
      'Les demandes de congé attendent dans Plus → Congés. Le propriétaire règle les types de congé et les jours par an de chaque personne.',
    steps: [
      'Ouvrez [[tabs.more]], touchez [[more.rows.leave]], puis [[leave.tabs.requests]].',
      'Touchez une demande. Vérifiez le [[leave.fields.pay]], et ajoutez une [[leave.fields.note]] si vous voulez.',
      'Touchez [[leave.approve]] ou [[leave.decline]]. La personne reçoit une alerte.',
      'Si elle a des réservations ces jours-là, touchez [[leave.bookingsButton]] et déplacez-les une par une.',
      'Pour ajouter vous-même un congé, touchez [[leave.tabs.branch]], puis [[leave.add]].',
      'Propriétaire : pour régler les types, ouvrez [[tabs.more]] → [[more.rows.settings]], touchez [[more.rows.leaveTypes]], puis [[leave.settings.add]] ou touchez un type.',
      'Propriétaire : pour régler les jours par an, ouvrez [[more.rows.staff]], touchez la personne et touchez [[leave.allowance.button]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas changer le salaire d’un congé ?',
        a: '« [[errors.leave_pay_approved]] »',
      },
      {
        q: 'Pourquoi je ne peux pas valider mon propre congé ?',
        a: 'Le congé d’un gérant est décidé par le propriétaire.',
      },
      {
        q: 'Pourquoi je ne vois pas Types de congé ?',
        a: 'Seul le propriétaire règle les types de congé et l’année de congés.',
      },
    ],
    searchWords: [
      'accepter un conge',
      'refuser un conge',
      'demande de conge',
      'jours par an',
      'solde de conges',
      'conges payes',
      'type de conge',
      'droit aux conges',
    ],
  },
  approvals: {
    title: 'Validations : ce qui attend le propriétaire',
    short:
      'Ce qui vous attend s’affiche sur l’Accueil sous À traiter. Validations, c’est l’historique du mois de chaque validation par PIN et de chaque action au-delà de la limite, avec les noms et les motifs.',
    steps: [
      'Ouvrez [[tabs.home]] et regardez sous [[home.needsAttention]] : clôtures de caisse, paie, stock, factures et autres qui vous attendent.',
      'Les demandes de congé attendent dans [[more.rows.leave]] sous [[leave.tabs.requests]].',
      'Les livraisons qui attendent leurs prix s’affichent dans [[deliveries.title]].',
      'Pour voir ce qui a été autorisé, ouvrez [[tabs.more]] et touchez [[more.rows.approvals]].',
      'Choisissez le mois en haut.',
      'Chaque ligne indique qui a demandé, qui a validé avec son PIN, et le motif. Touchez une vente pour l’ouvrir.',
    ],
    problems: [
      {
        q: 'Pourquoi la réception voit « [[errors.approval_needed]] » ?',
        a: 'Sa limite est atteinte, par exemple pour une grosse remise ou un remboursement. Un gérant ou le propriétaire tape son PIN de changement rapide sur cet appareil.',
      },
      {
        q: 'Pourquoi il est écrit que personne ici ne peut valider ?',
        a: 'Le propriétaire ou un gérant de l’établissement doit d’abord créer un PIN de changement rapide dans Plus → [[more.yourAccount]] → [[more.rows.pin]].',
      },
      {
        q: 'Pourquoi je ne vois pas Validations ?',
        a: 'Seuls le propriétaire et les gérants les voient ; un gérant voit son propre établissement.',
      },
    ],
    searchWords: [
      'a valider',
      'en attente',
      'autorisations',
      'qui a valide',
      'historique des pin',
      'controle',
      'a traiter',
      'approbation',
      'succursale',
      'accueil',
    ],
  },
  'pay-commission': {
    title: 'Marquer la commission comme payée',
    short:
      'Voyez les ventes et la commission de chacun par jour et par mois, et marquez un mois comme payé. Un mois ne se paie qu’une fois, ici ou dans une paie.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.commission]].',
      'Choisissez le mois.',
      'Touchez [[commission.markPaid]] à côté de la personne.',
      'Choisissez espèces ou banque et confirmez. Les espèces sortent de la caisse aujourd’hui.',
      'La personne le voit dans son écran [[myPay.title]].',
    ],
    problems: [
      {
        q: 'Pourquoi ne puis-je pas marquer ce mois comme payé ?',
        a: 'Le mois doit être terminé. Pour quelqu’un qui est parti, vous pouvez payer tout de suite. Si [[commission.inPayroll]] s’affiche, la paie le règle.',
      },
      {
        q: 'J’ai marqué la mauvaise personne',
        a: 'Le propriétaire touche [[commission.undo]] et tape un motif. Les deux écritures restent dans les registres.',
      },
      {
        q: 'Il est dit que les ventes ont changé après le paiement',
        a: 'Une vente a été remboursée ou ajoutée ensuite. Vérifiez le nouveau montant et réglez la différence avec la personne.',
      },
      {
        q: 'La paie affiche une autre commission. Pourquoi ?',
        a: 'Elle a été calculée avant les dernières ventes. Ouvrez [[more.rows.payroll]] et touchez [[payroll.regenerate]]. D’ici là, elle ne peut pas être validée.',
      },
    ],
    searchWords: ['payer la commission', 'commission payée', 'commission par jour', 'commission du coiffeur', 'commission quotidienne'],
  },
};
