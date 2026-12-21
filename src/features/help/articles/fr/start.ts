/** French text of the "start" help articles (Help A to Z, Part 3): the English articles in ../start.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_START: HelpTexts = {
  'getting-started': {
    title: 'Bien démarrer : votre premier jour avec Saloqo',
    short:
      'Créez votre compte propriétaire et répondez aux cinq questions de configuration. Ensuite, la carte Terminer la configuration sur l’Accueil vous guide pour le reste, étape par étape.',
    steps: [
      'Sur la page de connexion, touchez [[auth.signIn.createAccount]] et créez votre compte propriétaire.',
      'Répondez aux cinq étapes de configuration : [[setup.steps.mode.title]], [[setup.steps.business.title]], [[setup.steps.country.title]], [[setup.steps.branch.title]] et [[setup.steps.tax.title]]. Touchez ensuite [[setup.create]].',
      'Ouvrez [[tabs.home]]. La carte [[home.setup.title]] indique combien d’étapes sont faites et quelle est la suivante.',
      'Touchez [[home.setup.action]]. L’écran de l’étape suivante s’ouvre.',
      'Suivez les étapes : vérifiez vos services, ajoutez votre équipe, confirmez vos réglages de taxes, saisissez le fond de caisse initial, comptez votre stock initial, ajoutez vos fournisseurs et ajoutez votre lien d’avis Google.',
      'Revenez sur [[tabs.home]] après chaque étape. La carte disparaît quand toutes les étapes sont faites.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Terminer la configuration ?',
        a: 'Seul le propriétaire la voit, et elle disparaît quand toutes les étapes sont faites. S’il ne reste que l’étape de l’avis Google, [[home.setup.notNow]] la cache pendant 7 jours sur cet appareil.',
      },
      {
        q: 'Pourquoi est-il encore écrit [[home.setup.steps.services]] ?',
        a: 'Cette étape est faite quand vous avez regardé vos services : modifiez, ajoutez ou supprimez-en un dans Plus → [[more.rows.services]]. Au moins un service doit être en vente.',
      },
      {
        q: 'Pourquoi je ne peux pas encore enregistrer de ventes ni de réservations ?',
        a: 'Quand la période gratuite du salon est terminée, rien de nouveau ne peut être enregistré tant que l’abonnement Saloqo n’est pas actif. Le propriétaire ouvre Plus → [[more.rows.plan]].',
      },
    ],
    searchWords: [
      'configuration',
      'configurer',
      'installer',
      'commencer',
      'debuter',
      'premiere fois',
      'nouveau salon',
      'mise en route',
      'par ou commencer',
    ],
  },
  'salon-details': {
    title: 'Changer le nom, le logo et les coordonnées du salon',
    short:
      'Le nom du salon se trouve dans Votre profil. Le nom de la succursale, l’adresse, le téléphone et le logo se trouvent dans Paramètres de la succursale, pour la succursale ouverte.',
    steps: [
      'Pour changer le nom du salon : ouvrez [[tabs.more]] et touchez votre nom en haut. Sous [[profile.salon]], tapez le nouveau [[profile.salonName]] et touchez [[profile.save]].',
      'Pour changer les détails de la succursale : ouvrez [[tabs.more]] et touchez [[more.rows.branch]].',
      'Sous [[branch.details]], modifiez [[branch.fields.name]], [[branch.fields.address]] ou [[branch.fields.phone]].',
      'Pour le logo : sous [[branch.seller.title]], touchez [[branch.logo.add]] (ou [[branch.logo.change]]) et choisissez une image. Le logo s’enregistre tout seul.',
      'Au même endroit, vous pouvez ajouter votre [[branch.seller.legalName]] et votre [[branch.seller.licenceNumber]]. Ils s’impriment sur les reçus.',
      'Touchez [[common.save]] en bas.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Paramètres de la succursale ?',
        a: 'Seul le propriétaire peut modifier les détails du salon et des succursales.',
      },
      {
        q: 'Pourquoi les détails de mon autre succursale n’ont pas changé ?',
        a: 'Paramètres de la succursale ne modifie que la succursale ouverte. Ouvrez l’autre dans Plus → [[more.rows.branches]] → [[branches.open]], puis modifiez-la.',
      },
      {
        q: 'Pourquoi mon numéro de téléphone ne s’enregistre pas ?',
        a: 'Utilisez le numéro complet. S’il est encore refusé, commencez par + et l’indicatif du pays.',
      },
    ],
    searchWords: [
      'renommer le salon',
      'nom de l’entreprise',
      'adresse',
      'numero de telephone',
      'logo',
      'photo du salon',
      'numero de licence',
      'coordonnees',
      'raison sociale',
    ],
  },
  branches: {
    title: 'Ajouter une succursale ou modifier ses détails',
    short:
      'Ajoutez une succursale dans Plus → Établissements. Pour modifier une succursale, ouvrez-la d’abord là ; Paramètres de la succursale modifie alors cette succursale.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.branches]].',
      'Touchez [[branches.new]].',
      'Tapez [[branches.name]], [[branch.fields.address]] et [[branch.fields.phone]], puis choisissez [[branch.mode]].',
      'Touchez [[branches.add]]. La nouvelle succursale démarre avec les mêmes réglages de taxes, de reçus et de jours d’ouverture que votre première succursale.',
      'Pour travailler dans une succursale, touchez [[branches.open]] à côté d’elle. Toute l’app affiche maintenant cette succursale.',
      'Pour modifier ses détails, ouvrez [[tabs.more]] → [[more.rows.branch]] et touchez [[common.save]] quand c’est fini.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas ajouter de succursale ?',
        a: 'Seul le propriétaire ajoute des succursales. Chaque succursale doit avoir son propre nom, et un salon peut avoir jusqu’à 20 succursales.',
      },
      {
        q: 'Une nouvelle succursale coûte-t-elle plus cher ?',
        a: 'Quand les abonnements Saloqo sont actifs, chaque succursale ajoute son propre prix mensuel à partir de votre prochain paiement. L’app affiche le prix avant que vous l’ajoutiez. Rien n’est prélevé à ce moment-là.',
      },
      {
        q: 'Pourquoi mon équipe n’est pas dans la nouvelle succursale ?',
        a: 'Les accès restent dans la succursale où ils ont été créés. Ouvrez la nouvelle succursale, puis ajoutez son équipe dans Plus → [[more.rows.staff]].',
      },
    ],
    searchWords: [
      'nouvelle succursale',
      'etablissement',
      'deuxieme salon',
      'autre adresse',
      'changer de succursale',
      'ouvrir une succursale',
      'plusieurs salons',
      'filiale',
      'boutique',
    ],
  },
  'opening-hours': {
    title: 'Régler les jours et heures d’ouverture',
    short:
      'Le propriétaire choisit les jours d’ouverture de la succursale. Il n’y a pas d’horaires d’ouverture du salon : ce sont les horaires de chaque membre de l’équipe qui décident des heures réservables.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.branch]] (propriétaire uniquement).',
      'Sous [[branch.fields.openDays]], touchez un jour pour l’activer ou le désactiver. Touchez ensuite [[common.save]].',
      'Pour les heures, ouvrez [[tabs.more]] → [[more.rows.staff]] et touchez un membre de l’équipe.',
      'À côté de [[staff.roster]], touchez [[staff.editRoster]].',
      'Pour chaque jour travaillé, réglez [[staff.from]] et [[staff.to]] au format 24 heures, par exemple 09:00 et 18:30. Laissez vides ses jours de repos.',
      'Touchez [[staff.saveRoster]]. Faites de même pour chaque membre de l’équipe.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas régler d’heure d’ouverture et de fermeture ?',
        a: 'Le salon a seulement des jours d’ouverture. On peut réserver à toute heure un jour d’ouverture tant que l’équipe n’a pas d’horaires ; ensuite, seules les heures de travail sont proposées.',
      },
      {
        q: 'Pourquoi je ne peux pas changer les jours d’ouverture ?',
        a: 'Seul le propriétaire le peut. Un gérant peut modifier les horaires de l’équipe.',
      },
      {
        q: 'Pourquoi quelqu’un est marqué en retard ?',
        a: 'Pointer après le début de son horaire (10 minutes par défaut) compte comme un retard. Une personne sans horaires n’est jamais marquée en retard.',
      },
    ],
    searchWords: [
      'horaires',
      'heures d’ouverture',
      'heures de travail',
      'jour de fermeture',
      'jour ferie',
      'vacances',
      'planning',
      'emploi du temps',
      'ferme',
    ],
  },
  'salon-type': {
    title: 'Choisir le type de salon (et ce que cela change)',
    short:
      'Le type de salon change l’apparence de l’app et ses mots, pour tout le monde dans cette succursale. Par exemple, l’équipe est appelée Barbier, Styliste ou Thérapeute.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.branch]].',
      'Sous [[branch.mode]], touchez le type qui convient : [[auth.salonType.gents]], [[auth.salonType.ladies]], [[auth.salonType.unisex]] ou [[auth.salonType.wellness]].',
      'Touchez [[branch.switchTo]] pour confirmer.',
      'L’app change aussitôt d’apparence et de mots pour toutes les personnes connectées à cette succursale. Vos services, clients et ventes restent tels quels.',
    ],
    problems: [
      {
        q: 'Pourquoi les mots ont changé pour mon équipe ?',
        a: 'Le type de salon se règle par succursale et s’applique à tous ceux qui y travaillent.',
      },
      {
        q: 'Où sont les Cabines ?',
        a: 'Les cabines de soins s’affichent dans Paramètres de la succursale uniquement pour les succursales [[auth.salonType.ladies]] et [[auth.salonType.wellness]].',
      },
      {
        q: 'Pourquoi je ne peux pas changer le type de salon ?',
        a: 'Seul le propriétaire peut le changer.',
      },
    ],
    searchWords: [
      'mode du salon',
      'barbier',
      'barbershop',
      'salon femmes',
      'salon hommes',
      'mixte',
      'spa',
      'institut',
      'changer l’apparence',
      'theme',
      'couleurs',
    ],
  },
  'add-to-phone': {
    title: 'Ajoutez Saloqo à votre téléphone',
    short:
      'Mettez Saloqo sur votre écran d’accueil avec sa propre icône : il s’ouvre en plein écran comme une app. Rien à télécharger dans un store.',
    steps: [
      'Ouvrez www.saloqo.com dans Safari ou Chrome sur iPhone, ou dans Chrome sur Android, et connectez-vous.',
      'Ouvrez [[tabs.more]] et touchez [[addToPhone.title]].',
      'La page affiche les étapes pour votre téléphone et votre navigateur. Suivez-les une par une.',
      'Désormais, ouvrez Saloqo avec sa nouvelle icône.',
    ],
    problems: [
      {
        q: 'Pourquoi il est écrit que ce navigateur ne peut pas ajouter Saloqo ?',
        a: 'Certains navigateurs ne peuvent pas ajouter d’apps. Ouvrez www.saloqo.com dans Chrome, Edge ou Safari.',
      },
    ],
    searchWords: [
      'installer',
      'ecran d’accueil',
      'icone',
      'raccourci',
      'telecharger l’application',
      'installer l’appli',
      'appli mobile',
      'portable',
    ],
  },
  language: {
    title: 'Changer la langue de l’app',
    short:
      'Chaque personne choisit sa propre langue dans Plus. Saloqo existe en anglais, arabe, hindi, ourdou, espagnol, français et portugais.',
    steps: [
      'Ouvrez [[tabs.more]].',
      'Sous [[more.app]], touchez [[language.title]].',
      'Choisissez votre langue. L’app change aussitôt.',
    ],
    problems: [
      {
        q: 'Pourquoi l’app a redémarré ?',
        a: 'Passer de l’arabe ou de l’ourdou à une autre langue (ou l’inverse) redémarre l’app, pour mettre l’affichage de droite à gauche ou le remettre.',
      },
      {
        q: 'Pourquoi mon équipe n’a pas eu ma langue ?',
        a: 'La langue ne vaut que pour vous. Chaque personne choisit la sienne.',
      },
    ],
    searchWords: [
      'francais',
      'anglais',
      'arabe',
      'ourdou',
      'hindi',
      'traduire',
      'traduction',
      'changer de langue',
      'langage',
    ],
  },
};
