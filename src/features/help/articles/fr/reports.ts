/** French text of the "reports" help articles (Help A to Z, Part 3): the English articles in ../reports.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_REPORTS: HelpTexts = {
  reports: {
    title: 'Rapports : ventes, équipe, services',
    short:
      'Les rapports montrent un mois à la fois : ventes par jour, ventes et services par membre de l’équipe, clôture de caisse, stock et plus. Imprimez-les, partagez un PDF ou exportez un CSV.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.reports]]. Le comptable touche [[tabs.reportsTab]] en bas.',
      'Touchez un rapport en haut, par exemple [[reports.types.monthly]] ou [[reports.types.staff]].',
      'Choisissez le mois.',
      '[[reports.types.monthly]] montre les ventes, pourboires, services, remboursements et dépenses de chaque jour. Les pourboires remboursés sont indiqués à côté.',
      '[[reports.types.staff]] montre pour chaque personne ses services, ventes, commission, pourboires et jours travaillés. Ici, les pourboires sont après remboursements.',
      '[[reports.types.prepaid]] montre qui a des forfaits, des abonnements, des cartes cadeaux et des points, à ce jour.',
      'Touchez [[reports.csv]] pour un tableur, ou partagez ou imprimez un PDF.',
    ],
    problems: [
      {
        q: 'Pourquoi je vois moins de rapports que le propriétaire ?',
        a: 'Un gérant voit les rapports utiles pour gérer l’établissement, sans la comptabilité. Un membre de l’équipe ne voit que sa propre ligne, dans Plus → [[more.rows.myReport]].',
      },
      {
        q: 'Pourquoi je ne vois pas de rapport de taxes ?',
        a: 'Les rapports de taxes n’apparaissent que si les taxes sont activées pour l’établissement.',
      },
      {
        q: 'Pourquoi je ne peux pas exporter la liste des clients ?',
        a: 'Seul le propriétaire peut sortir la liste des clients de l’app.',
      },
      {
        q: 'Quels jours figurent dans [[reports.control.title]] ?',
        a: 'Tous les jours dont les espèces restent à compter. Les jours comptés avec un jour suivant et les jours sans espèces y sont aussi ; ils ne demandent rien.',
      },
    ],
    searchWords: [
      'statistiques',
      'stats',
      'chiffre d’affaires',
      'ventes du mois',
      'resultats',
      'excel',
      'export',
      'tableau de bord',
      'rapport mensuel',
      'performance',
      'succursale',
    ],
  },
  compliance: {
    title: 'Conformité : licences et documents avec dates d’expiration',
    short:
      'Notez les dates d’expiration de vos licences et des papiers de l’équipe. Les papiers restent chez vous. Saloqo vous prévient avant chaque expiration.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.compliance]].',
      'Dans [[compliance.tabs.register]], touchez un document, par exemple une licence ou la carte d’un membre de l’équipe.',
      'Touchez [[compliance.addDetails]] et choisissez les dates : [[compliance.fields.issued]] et [[compliance.fields.expires]].',
      'Réglez [[compliance.fields.reminder]] et touchez [[common.save]].',
      'Quand vous recevez le nouveau, ouvrez le document et touchez [[compliance.renew]]. L’ancienne version reste dans l’historique.',
      'Pour un inspecteur, ouvrez [[compliance.tabs.binder]] et touchez [[compliance.binder.export]].',
    ],
    problems: [
      {
        q: 'Où garder l’autorisation d’un salon pour animaux ?',
        a: 'Un salon pour animaux a sa propre fiche : [[compliance.types.pet_permit]]. Sous [[compliance.fields.localName]], tapez le nom utilisé dans votre ville ; il s’affiche ensuite partout.',
      },
      {
        q: 'Pourquoi je ne peux pas ajouter ou modifier un document ?',
        a: 'Le propriétaire et les gérants tiennent les documents. Le comptable peut seulement les consulter.',
      },
      {
        q: 'Où garder une copie d’un papier ?',
        a: 'Chez vous. Saloqo ne garde que les dates, sans copies ni numéros. Si vous avez d’anciennes copies ici, le propriétaire voit [[compliance.old.see]] et peut les télécharger.',
      },
      {
        q: 'J’ai supprimé un document par erreur.',
        a: 'Rien n’est perdu. Trouvez-le sous [[compliance.removed]] à la fin du registre et touchez [[compliance.restore]].',
      },
      {
        q: 'Puis-je envoyer une copie de ma licence ?',
        a: 'Non. Saloqo ne garde ni copies ni numéros, seulement les dates. Ouvrez [[more.rows.compliance]], touchez la licence sous [[compliance.tabs.register]], touchez [[compliance.addDetails]], choisissez [[compliance.fields.expires]] et touchez [[common.save]]. Gardez le papier chez vous.',
      },
      {
        q: 'Pourquoi WPS n’affiche-t-il aucun salaire ?',
        a: '[[compliance.tabs.wps]] montre le mois dernier, puis ce mois-ci dès que vous approuvez sa paie. [[compliance.wps.none]] veut dire que cette paie n’est pas encore approuvée. Saloqo ne compte que les personnes payées par WPS.',
      },
    ],
    searchWords: [
      'licence',
      'permis',
      'documents',
      'date d’expiration',
      'expire',
      'visa',
      'carte de sejour',
      'inspection',
      'rappel',
      'papiers',
      'envoyer une copie de la licence',
      'copie de ma licence',
    ],
  },
  'hygiene-log': {
    title: 'Registre d’hygiène',
    short:
      'Une fois par jour, quelqu’un coche la liste de contrôle d’hygiène et la signe. L’Accueil affiche un rappel tant que le registre du jour n’est pas signé.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.hygiene]]. Le propriétaire et les gérants touchent [[more.rows.compliance]], puis [[compliance.tabs.hygiene]].',
      'Sous [[compliance.hygiene.today]], cochez chaque tâche faite.',
      'Ajoutez une [[compliance.hygiene.note]] si vous voulez.',
      'Touchez [[compliance.hygiene.sign]].',
      'Voyez les jours passés sous [[compliance.hygiene.history]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas signer le registre ?',
        a: 'Le registre du jour est déjà signé. Vous pourrez signer de nouveau demain.',
      },
      {
        q: 'Pourquoi le comptable ne peut pas le signer ?',
        a: 'Le comptable peut consulter les documents de conformité mais ne signe pas le registre d’hygiène.',
      },
    ],
    searchWords: [
      'hygiene',
      'proprete',
      'nettoyage',
      'desinfection',
      'sterilisation',
      'check-list',
      'liste de controle',
      'signer',
      'menage',
    ],
  },
  notifications: {
    title: 'Notifications et alertes sur le téléphone',
    short:
      'La cloche sur l’Accueil liste vos alertes : nouvelles réservations, clôtures de caisse, stock bas, congés et plus. Sur le site web, activez les notifications pour les recevoir même quand Saloqo est fermé.',
    steps: [
      'Sur [[tabs.home]], touchez la cloche en haut pour ouvrir [[notifications.title]].',
      'Touchez une alerte pour l’ouvrir, ou touchez [[notifications.markAll]].',
      'Sur le site web : ouvrez [[tabs.more]] → [[more.yourAccount]] et touchez [[webPush.title]].',
      'Touchez [[webPush.turnOn]] et autorisez les notifications quand le navigateur le demande.',
      'Touchez [[webPush.sendTest]] pour vérifier que ça marche.',
      'Sur iPhone, ajoutez d’abord Saloqo à votre écran d’accueil ([[addToPhone.title]]), puis ouvrez-le depuis là.',
    ],
    problems: [
      {
        q: 'Pourquoi il est écrit Bloquées ?',
        a: 'Le navigateur ou le téléphone bloque Saloqo. Suivez les étapes à l’écran pour l’autoriser, puis touchez [[webPush.checkAgain]].',
      },
      {
        q: 'Pourquoi il est écrit Non disponible sur mon iPhone ?',
        a: 'Les notifications demandent iOS 16.4 ou plus récent, et Saloqo doit être ouvert depuis votre écran d’accueil.',
      },
      {
        q: 'Pourquoi je ne reçois pas toutes les alertes ?',
        a: 'Chaque alerte va aux personnes qui en ont besoin. Par exemple, les nouvelles réservations en ligne vont au propriétaire, aux gérants, à la réception et au membre de l’équipe réservé.',
      },
      {
        q: 'Les alertes s’arrêtent-elles quand je me déconnecte ?',
        a: 'Oui, sur cet appareil, tant que vous êtes déconnecté. Quand vous vous reconnectez sur le même appareil, elles reviennent toutes seules. Vous les avez désactivées vous-même ? Alors elles restent désactivées. Une autre personne qui s’y connecte ne reçoit jamais vos alertes, et vos autres appareils ne changent pas.',
      },
    ],
    searchWords: [
      'alertes',
      'notif',
      'cloche',
      'pas de notification',
      'push',
      'son',
      'activer les alertes',
      'bloquees',
      'rappels',
      'accueil',
    ],
  },
  'team-alerts': {
    title: 'Alertes sur votre équipe',
    short:
      'Le propriétaire et les responsables peuvent savoir qui n’est pas encore là, quand quelqu’un pointe son arrivée ou son départ, et quand un membre de l’équipe se connecte sur un nouvel appareil.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.yourAccount]] et touchez [[webPush.title]]. Ou touchez la cloche dans [[tabs.home]], puis [[teamAlerts.settings]].',
      'Sous [[teamAlerts.title]], activez ou désactivez chaque alerte.',
      '[[teamAlerts.notIn]] est activé dès le début. Le propriétaire choisit combien de minutes après le début du service.',
      '[[teamAlerts.clockedIn]] et [[teamAlerts.clockedOut]] sont désactivés tant que vous ne les activez pas.',
      'Pour les recevoir sur un téléphone, touchez aussi [[webPush.turnOn]] sur ce téléphone. Sinon, vous les voyez seulement dans la cloche.',
    ],
    problems: [
      {
        q: 'Mon équipe est-elle au courant de ces alertes ?',
        a: 'Oui, une ligne sous le bouton d’arrivée le dit. Prévenez aussi votre équipe vous-même : dans certains pays, l’employeur y est obligé.',
      },
      {
        q: 'Pourquoi n’ai-je pas reçu d’alerte alors que quelqu’un n’était pas là ?',
        a: 'La personne doit avoir un horaire dans Présences et votre équipe doit pointer. Aucune alerte un jour de repos, en congé ou quand le salon est fermé, et jamais avant l’heure que votre établissement compte comme un retard.',
      },
      {
        q: 'Qui reçoit ces alertes ?',
        a: 'Les propriétaires et les responsables de cet établissement. Chacun a ses propres réglages. L’accueil et le reste de l’équipe ne les reçoivent jamais.',
      },
      {
        q: 'Mon équipe est grande. Vais-je recevoir une alerte par personne ?',
        a: 'Non. Toutes les personnes du même moment figurent dans une seule alerte, et il y a au plus une alerte de chaque type en 15 minutes par établissement.',
      },
      {
        q: 'Que veut dire Nouvel appareil ?',
        a: 'Un membre de l’équipe s’est connecté sur un téléphone ou un ordinateur que votre salon n’avait pas encore utilisé. Si personne n’est au courant, changez le mot de passe de cette personne. Les premiers jours, chaque membre de l’équipe que vous connaissez peut déclencher une alerte de ce type en se reconnectant. C’est normal.',
      },
      {
        q: 'Dans quels forfaits sont-elles ?',
        a: 'Nouvel appareil est dans tous les forfaits. Les alertes de pointage sont dans les forfaits avec Présences.',
      },
    ],
    searchWords: [
      'pas encore là',
      'alerte retard employé',
      'qui a pointé',
      'alerte arrivée',
      'alerte départ',
      'nouvel appareil',
      'employé absent',
      'absence employé',
      'alerte présence',
    ],
  },
  backup: {
    title: 'Sauvegarde et restauration',
    short:
      'Le propriétaire peut télécharger toutes les données du salon dans un seul fichier ZIP de tableurs (CSV). Gardez-le dans un endroit privé.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.backup]].',
      'Touchez [[backup.download]].',
      'Patientez pendant la lecture de chaque liste.',
      'Enregistrez ou partagez le fichier ZIP dans un endroit sûr.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Sauvegarde et restauration ?',
        a: 'Seul le propriétaire peut télécharger une sauvegarde.',
      },
      {
        q: 'Comment restaurer une sauvegarde ?',
        a: 'Il n’y a pas de bouton de restauration. Rien de financier n’est jamais supprimé : une erreur se corrige par un remboursement ou une contrepassation. La sauvegarde est votre propre copie.',
      },
      {
        q: 'Que contient le fichier ?',
        a: 'Toutes les listes de votre salon : clients, réservations, visites à domicile, ventes, équipe, stock et comptabilité. Les codes PIN, les liens privés et les photos n’y sont pas.',
      },
    ],
    searchWords: [
      'sauvegarder',
      'telecharger mes donnees',
      'exporter les donnees',
      'copie',
      'zip',
      'csv',
      'restaurer',
      'recuperer',
      'archive',
    ],
  },
};
