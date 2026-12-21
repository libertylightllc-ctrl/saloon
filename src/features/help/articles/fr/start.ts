/** French text of the "start" help articles (Help A to Z, Part 3): the English articles in ../start.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_START: HelpTexts = {
  'getting-started': {
    title: 'Bien démarrer : votre premier jour avec Saloqo',
    short:
      'Créez votre compte propriétaire et répondez aux cinq questions de configuration. Ensuite, la carte [[home.setup.title]] sur l’Accueil vous guide en 11 étapes, une à la fois, et ne coche une étape que lorsqu’elle est vraiment faite.',
    steps: [
      'Sur la page de connexion, touchez [[auth.signIn.createAccount]] et créez votre compte propriétaire.',
      'Répondez aux cinq étapes de configuration : [[setup.steps.mode.title]], [[setup.steps.business.title]], [[setup.steps.country.title]], [[setup.steps.branch.title]] et [[setup.steps.tax.title]]. Touchez ensuite [[setup.create]].',
      'Ouvrez [[tabs.home]]. La carte [[home.setup.title]] indique combien des 11 étapes sont faites et quelle est la suivante.',
      'Touchez [[home.setup.action]]. L’écran de l’étape suivante s’ouvre.',
      'Les 11 étapes : ajouter les infos de votre salon (adresse, téléphone et jours d’ouverture), vérifier vos services, ajouter votre équipe, confirmer les paramètres de taxe, saisir le fond de caisse initial, compter votre stock initial, ajouter vos fournisseurs, activer la réservation en ligne, ajouter votre lien d’avis Google, faire votre première vente et clôturer votre première journée.',
      'Après les 11 étapes, la carte en propose deux autres qui valent la peine : [[home.setup.steps.prepaid]] et [[home.setup.steps.loyalty]]. Touchez [[home.setup.notNow]] pour la masquer 7 jours.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas [[home.setup.title]] ?',
        a: 'Seul le propriétaire la voit, pour l’établissement ouvert, et elle disparaît quand toutes les étapes sont faites. [[home.setup.notNow]] la masque 7 jours sur cet appareil quand il ne reste que les nouvelles étapes ou les deux en plus.',
      },
      {
        q: 'Pourquoi est-il encore écrit [[home.setup.steps.services]] ?',
        a: 'Cette étape est faite quand vous avez regardé vos services : modifiez, ajoutez ou supprimez-en un dans Plus → [[more.rows.services]]. Au moins un service doit être en vente.',
      },
      {
        q: 'Pourquoi une étape faite n’est-elle pas cochée ?',
        a: 'Chaque étape est vérifiée dans votre salon, elle n’est donc cochée que lorsqu’elle est vraiment faite. Les infos du salon demandent l’adresse, le téléphone et les jours d’ouverture. Les services demandent un prix supérieur à 0. L’étape équipe compte l’équipe de cet établissement, avec ou sans accès. La première journée compte quand une clôture est envoyée, pas un brouillon.',
      },
      {
        q: 'Pourquoi je ne peux pas encore enregistrer de ventes ni de réservations ?',
        a: 'Quand la période gratuite du salon est terminée, rien de nouveau ne peut être enregistré tant que la formule Saloqo n’est pas active. Le propriétaire ouvre Plus → [[more.rows.plan]].',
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
      'abonnement',
    ],
  },
  'salon-details': {
    title: 'Changer le nom, le logo et les coordonnées du salon',
    short:
      'Le nom du salon se trouve dans Votre profil. Le nom de l’établissement, l’adresse, le téléphone et le logo se trouvent dans Paramètres de l’établissement, pour l’établissement ouvert.',
    steps: [
      'Pour changer le nom du salon : ouvrez [[tabs.more]] et touchez votre nom en haut. Sous [[profile.salon]], tapez le nouveau [[profile.salonName]] et touchez [[profile.save]].',
      'Pour changer les détails de l’établissement : ouvrez [[tabs.more]] et touchez [[more.rows.branch]].',
      'Sous [[branch.details]], modifiez [[branch.fields.name]], [[branch.fields.address]] ou [[branch.fields.phone]].',
      'Pour le logo : sous [[branch.seller.title]], touchez [[branch.logo.add]] (ou [[branch.logo.change]]) et choisissez une image. Le logo s’enregistre tout seul.',
      'Au même endroit, vous pouvez ajouter votre [[branch.seller.legalName]] et votre [[branch.seller.licenceNumber]]. Ils s’impriment sur les reçus.',
      'Touchez [[common.save]] en bas.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Paramètres de l’établissement ?',
        a: 'Seul le propriétaire peut modifier les détails du salon et des établissements.',
      },
      {
        q: 'Pourquoi les détails de mon autre établissement n’ont pas changé ?',
        a: 'Paramètres de l’établissement ne modifie que l’établissement ouvert. Ouvrez l’autre dans Plus → [[more.rows.branches]] → [[branches.open]], puis modifiez-le.',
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
      'succursale',
    ],
  },
  branches: {
    title: 'Ajouter un établissement ou modifier ses détails',
    short:
      'Ajoutez un établissement dans Plus → Établissements. Pour modifier un établissement, ouvrez-le d’abord là ; Paramètres de l’établissement modifie alors cet établissement.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.branches]].',
      'Touchez [[branches.new]].',
      'Tapez [[branches.name]], [[branch.fields.address]] et [[branch.fields.phone]], puis choisissez [[branch.mode]].',
      'Touchez [[branches.add]]. Le nouvel établissement démarre avec les mêmes réglages de taxes, de reçus et de jours d’ouverture que votre premier établissement.',
      'Pour travailler dans un établissement, touchez [[branches.open]] à côté de lui. Toute l’app affiche maintenant cet établissement.',
      'Pour modifier ses détails, ouvrez [[tabs.more]] → [[more.rows.branch]] et touchez [[common.save]] quand c’est fini.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas ajouter d’établissement ?',
        a: 'Seul le propriétaire ajoute des établissements. Chaque établissement doit avoir son propre nom, et un salon peut avoir jusqu’à 20 établissements.',
      },
      {
        q: 'Un nouvel établissement coûte-t-il plus cher ?',
        a: 'Quand les formules Saloqo sont actives, chaque établissement ajoute son propre prix mensuel à partir de votre prochain paiement. L’app affiche le prix avant que vous l’ajoutiez. Rien n’est prélevé à ce moment-là.',
      },
      {
        q: 'Pourquoi mon équipe n’est pas dans le nouvel établissement ?',
        a: 'Les accès restent dans l’établissement où ils ont été créés. Ouvrez le nouvel établissement, puis ajoutez son équipe dans Plus → [[more.rows.staff]].',
      },
    ],
    searchWords: [
      'nouvel établissement',
      'etablissement',
      'deuxieme salon',
      'autre adresse',
      'changer d’établissement',
      'ouvrir un établissement',
      'plusieurs salons',
      'filiale',
      'boutique',
      'succursale',
      'abonnement',
    ],
  },
  'opening-hours': {
    title: 'Régler les jours et heures d’ouverture',
    short:
      'Le propriétaire choisit les jours d’ouverture de l’établissement. Il n’y a pas d’horaires d’ouverture du salon : ce sont les horaires de chaque membre de l’équipe qui décident des heures réservables.',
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
      'succursale',
    ],
  },
  'salon-type': {
    title: 'Choisir le type de salon (et ce que cela change)',
    short:
      'Le type de salon change l’apparence de l’app et ses mots, pour tout le monde dans cet établissement. Par exemple, l’équipe est appelée Barbier, Styliste ou Thérapeute.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.branch]].',
      'Sous [[branch.mode]], touchez le type qui convient : [[auth.salonType.gents]], [[auth.salonType.ladies]], [[auth.salonType.unisex]] ou [[auth.salonType.wellness]].',
      'Touchez [[branch.switchTo]] pour confirmer.',
      'L’app change aussitôt d’apparence et de mots pour toutes les personnes connectées à cet établissement. Vos services, clients et ventes restent tels quels.',
    ],
    problems: [
      {
        q: 'Pourquoi les mots ont changé pour mon équipe ?',
        a: 'Le type de salon se règle par établissement et s’applique à tous ceux qui y travaillent.',
      },
      {
        q: 'Où sont les Cabines ?',
        a: 'Les cabines de soins s’affichent dans Paramètres de l’établissement uniquement pour les établissements [[auth.salonType.ladies]] et [[auth.salonType.wellness]].',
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
      'succursale',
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
