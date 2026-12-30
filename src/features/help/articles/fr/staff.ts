/** French text of the "staff" help articles (Help A to Z, Part 3): the English articles in ../staff.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_STAFF: HelpTexts = {
  'add-staff': {
    title: 'Ajouter un membre de l’équipe',
    short:
      'Le propriétaire ajoute chaque personne dans Plus → Équipe, avec son poste et son salaire. Activez Peut se connecter à l’app pour lui donner un accès en même temps.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.staff]].',
      'Touchez [[staff.add]].',
      'Tapez son [[staff.fields.name]] et choisissez son [[staff.fields.title]].',
      'Remplissez [[staff.fields.salary]], [[staff.fields.commission]], [[staff.fields.phone]] et [[staff.fields.startedOn]]. Aux Émirats, choisissez aussi si la personne est payée via le [[staff.wps]].',
      'Si la personne utilisera l’app, activez [[staff.canLogin]], puis tapez un [[team.fields.username]] et un [[team.fields.password]].',
      'Touchez [[common.save]]. Sa page s’ouvre : vous pouvez y régler son [[staff.roster]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Ajouter un membre de l’équipe ?',
        a: 'Seul le propriétaire ajoute l’équipe et fixe les salaires.',
      },
      {
        q: 'Pourquoi je ne peux pas toucher Enregistrer ?',
        a: 'Vérifiez le nom, le numéro de téléphone et la commission (de 0 à 100). Un accès demande un nom d’utilisateur de 3 à 20 lettres, chiffres, points ou tirets, et un mot de passe d’au moins 8 caractères.',
      },
      {
        q: 'Pourquoi il est écrit que le nom d’utilisateur est déjà pris ?',
        a: 'Chaque nom d’utilisateur ne peut servir qu’une fois dans votre salon. La personne est déjà enregistrée : changez le nom d’utilisateur et touchez à nouveau [[common.save]] pour ajouter l’accès.',
      },
    ],
    searchWords: [
      'nouvel employe',
      'nouveau salarie',
      'embaucher',
      'recruter',
      'ajouter un barbier',
      'ajouter un coiffeur',
      'ajouter une coiffeuse',
      'estheticienne',
      'personnel',
      'employe',
    ],
  },
  'staff-login': {
    title: 'Donner un accès à un membre de l’équipe, et comment il se connecte',
    short:
      'Le propriétaire crée l’accès sur la page de la personne. L’équipe se connecte ensuite avec le code du salon, son nom d’utilisateur et son mot de passe.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.staff]] et touchez la personne.',
      'Sous [[staff.loginTitle]], touchez [[staff.createLogin]].',
      'Sous [[staff.appAccess]], choisissez ce qu’elle peut faire : [[roles.manager]], [[roles.cashier]] ou [[roles.staff]].',
      'Tapez un [[team.fields.username]] et un [[team.fields.password]], puis touchez [[team.create]].',
      'Donnez-lui le code du salon (affiché en haut de [[more.rows.staff]]), son nom d’utilisateur et son mot de passe.',
      'Sur la page de connexion, elle touche [[auth.signIn.staff]], tape le [[auth.fields.salonCode]], le [[auth.fields.username]] et le [[auth.fields.password]], puis touche [[auth.signIn.action]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Créer un accès ?',
        a: 'Seul le propriétaire crée les accès, et seulement pour une personne qui n’en a pas encore.',
      },
      {
        q: 'Un nouvel accès coûte-t-il plus cher ?',
        a: 'Quand les formules Saloqo sont actives, Starter et Advanced couvrent 5 personnes qui se connectent par établissement. Avec Starter, chaque personne en plus ajoute un petit prix ; avec Advanced, passez à Team pour en avoir plus. L’app vous prévient avant d’enregistrer. Les membres de l’équipe sans accès sont gratuits.',
      },
      {
        q: 'Comment créer un accès pour le comptable ?',
        a: 'Touchez [[staff.add]] et choisissez le poste Comptable. Un comptable reçoit seulement un accès, sans fiche de salaire. Cela fait partie d’Advanced et Team.',
      },
    ],
    searchWords: [
      'identifiant',
      'nom d’utilisateur',
      'connexion equipe',
      'code du salon',
      'creer un utilisateur',
      'acces a l’app',
      'compte employe',
      'login',
      'se connecter',
      'succursale',
      'abonnement',
    ],
  },
  roles: {
    title: 'Les cinq types d’accès et ce que chacun peut faire',
    short:
      'Chaque personne ne voit que ce dont son poste a besoin. Il y a cinq types d’accès : Propriétaire, Gérant, Réception, Styliste / thérapeute et Comptable.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.staff]] et touchez [[logins.title]].',
      'Touchez un type d’accès en haut pour voir ce qu’il permet, domaine par domaine.',
      '[[roles.owner]] : tout, dans tous les établissements.',
      '[[roles.manager]] : gère la journée — réservations, ventes, remboursements avec un motif, validation de la caisse et rapports de l’établissement. Pas de salaires, de paie, de prix, d’accès ni de formule Saloqo.',
      '[[roles.cashier]] : réservations, encaissement, clients, petite caisse et comptage de caisse à l’aveugle. Les grosses remises et les remboursements demandent le PIN d’un gérant.',
      '[[roles.staff]] : ses propres réservations, les notes de ses clients, ses propres ventes, sa commission, ses pourboires et ses fiches de paie.',
      '[[roles.accountant]] : comptabilité, rapports, factures fournisseurs, dépenses et paie. Il ne peut ni vendre, ni rembourser, ni toucher au tiroir-caisse.',
    ],
    problems: [
      {
        q: 'Comment changer le type d’accès de quelqu’un ?',
        a: 'Le propriétaire ouvre la personne dans Plus → [[more.rows.staff]] → [[staff.manageLogin]], choisit le nouveau type et confirme. Son historique reste.',
      },
      {
        q: 'Pourquoi un membre de l’équipe ne peut pas encaisser ?',
        a: 'L’équipe encaisse seulement si le propriétaire l’active dans Plus → [[more.rows.settings]] → [[more.rows.controls]].',
      },
    ],
    searchWords: [
      'droits',
      'permissions',
      'acces',
      'role',
      'que voit l’equipe',
      'droits du gerant',
      'receptionniste',
      'caissier',
      'caissiere',
      'accueil',
      'succursale',
      'abonnement',
    ],
  },
  'staff-branches': {
    title: 'Un membre de l’équipe dans plusieurs établissements',
    short:
      'Un accès fonctionne dans l’établissement où il a été créé. Pour ajouter quelqu’un à un autre établissement, ouvrez d’abord cet établissement, puis ajoutez la personne là.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.branches]].',
      'Touchez [[branches.open]] à côté de l’établissement.',
      'Ouvrez [[tabs.more]] → [[more.rows.staff]] et touchez [[staff.add]].',
      'Remplissez ses détails, activez [[staff.canLogin]] si la personne utilisera l’app, et touchez [[common.save]].',
    ],
    problems: [
      {
        q: 'Une personne peut-elle travailler dans deux établissements avec un seul accès ?',
        a: 'L’app n’a pas encore de bouton pour cela. Écrivez-nous dans Plus → [[more.yourAccount]] → [[support.title]] et nous vous aiderons.',
      },
      {
        q: 'Pourquoi je ne peux pas changer d’établissement ?',
        a: 'Seul le propriétaire voit tous les établissements et en ouvre un autre dans Plus → [[more.rows.settings]] → [[more.rows.branches]].',
      },
    ],
    searchWords: [
      'deplacer un employe',
      'transferer',
      'mutation',
      'autre établissement',
      'deuxieme salon',
      'equipe de l’établissement',
      'deux salons',
      'etablissement',
      'succursale',
    ],
  },
  'staff-password': {
    title: 'Un membre de l’équipe a oublié son mot de passe',
    short:
      'L’équipe ne peut pas réinitialiser son mot de passe par e-mail. Le propriétaire, ou un gérant pour la réception et l’équipe de son établissement, en définit un nouveau.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.staff]] et touchez la personne.',
      'Sous [[staff.loginTitle]], touchez [[staff.manageLogin]].',
      'Tapez un [[team.newPassword]] d’au moins 8 caractères.',
      'Touchez [[team.resetPassword]].',
      'Donnez-lui le nouveau mot de passe. Elle peut le changer plus tard dans son profil : [[tabs.more]] → [[more.yourAccount]] → son nom → [[profile.password]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Mot de passe et connexion ?',
        a: 'Le propriétaire peut le faire pour tout le monde. Un gérant peut le faire seulement pour les accès Réception et Styliste d’un établissement où il travaille aussi.',
      },
      {
        q: 'La personne a oublié son nom d’utilisateur ou le code du salon',
        a: 'Les deux sont sur sa page, sous [[staff.loginTitle]]. Le propriétaire voit aussi le code du salon en haut de [[more.rows.staff]] et sur la page Plus.',
      },
      {
        q: 'Il est écrit « [[errors.disabled]] »',
        a: 'Son accès a été désactivé. Touchez [[staff.manageLogin]] → [[team.enable]].',
      },
    ],
    searchWords: [
      'reinitialiser',
      'nouveau mot de passe',
      'mdp oublie',
      'bloque',
      'impossible de se connecter',
      'connexion impossible',
      'mot de passe perdu',
      'code oublie',
      'succursale',
      'accueil',
    ],
  },
  'quick-switch': {
    title: 'PIN de changement rapide et Changer d’utilisateur sur un téléphone partagé',
    short:
      'Sur un téléphone partagé au comptoir, chaque personne crée une fois un PIN à 4 chiffres. Ensuite, chacun passe sur son compte avec son PIN au lieu de son mot de passe.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.yourAccount]] et touchez [[more.rows.pin]].',
      'Tapez votre [[quickSwitch.pin]], puis le même sous [[quickSwitch.pinAgain]].',
      'Touchez [[quickSwitch.savePin]].',
      'Pour changer, ouvrez [[tabs.more]] et touchez [[more.rows.switch]].',
      'Touchez la personne, tapez son PIN et touchez [[quickSwitch.switch]].',
      'Une personne qui n’est pas encore dans la liste se connecte une fois sous [[quickSwitch.addTitle]] avec son mot de passe, puis crée son propre PIN.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Changer d’utilisateur ?',
        a: 'Il apparaît une fois que vous avez créé votre propre PIN dans [[more.rows.pin]].',
      },
      {
        q: 'Pourquoi mon PIN est refusé ?',
        a: 'Utilisez 4 chiffres qui ne sont pas tous identiques ni qui se suivent. Après trop de PIN erronés, il se bloque 15 minutes : connectez-vous plutôt avec le mot de passe.',
      },
      {
        q: 'À quoi d’autre sert le PIN ?',
        a: 'Les propriétaires et les gérants le tapent pour valider sur place une grosse remise, un changement de prix ou un remboursement.',
      },
    ],
    searchWords: [
      'code pin',
      'changer d’utilisateur',
      'changer de compte',
      'appareil partage',
      'telephone du comptoir',
      'tablette',
      'pin de validation',
      'code a 4 chiffres',
    ],
  },
  controls: {
    title: 'Contrôles : ce que l’équipe peut faire (remises, prix, remboursements)',
    short:
      'Les Contrôles fixent, par établissement, les limites de remise et de petite caisse sans PIN de gérant, les règles de clôture de caisse et ce que l’équipe peut faire.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.controls]].',
      'Réglez [[controls.discountLimit]]. Au-delà, un gérant ou le propriétaire valide avec son PIN.',
      'Réglez [[controls.pettyCashLimit]] pour la réception.',
      'Sous [[controls.cash]], réglez l’écart qui demande un motif, l’écart qui alerte le propriétaire, et [[controls.blindCount]]. Fixez aussi à partir de quel écart le tiroir est compté deux fois et validé par le propriétaire seul.',
      'Pour l’équipe, activez ou non : encaisser, voir le numéro de téléphone de ses clients et ajouter ses propres réservations.',
      'Touchez [[controls.save]].',
    ],
    problems: [
      {
        q: 'L’équipe peut-elle changer un prix ou rembourser une vente ?',
        a: 'Non. L’équipe ne change jamais les prix et ne rembourse jamais. La réception a besoin du PIN d’un gérant ou du propriétaire ; un gérant donne un motif. C’est pareil dans tous les salons.',
      },
      {
        q: 'Pourquoi je ne vois pas Contrôles ?',
        a: 'Seul le propriétaire les règle. Ils valent pour l’établissement ouvert.',
      },
      {
        q: 'Pourquoi il est écrit que personne ici ne peut valider ?',
        a: 'Le propriétaire ou un gérant de cet établissement doit d’abord créer un PIN de changement rapide dans Plus → [[more.yourAccount]] → [[more.rows.pin]].',
      },
    ],
    searchWords: [
      'limites',
      'limite de remise',
      'reduction',
      'permissions',
      'validation',
      'regles equipe',
      'pin du gerant',
      'autorisation',
      'succursale',
      'accueil',
    ],
  },
  'staff-leaves': {
    title: 'Un membre de l’équipe part : désactiver son accès',
    short:
      'Désactivez son accès tout de suite pour qu’il ne puisse plus se connecter. Le propriétaire peut aussi le retirer de l’équipe ; ses ventes et sa paie sont conservées.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.staff]] et touchez la personne.',
      'Pour l’empêcher de se connecter, touchez [[staff.manageLogin]] → [[team.disable]].',
      'Pour la retirer de l’équipe (propriétaire), touchez [[staff.remove.button]], puis [[staff.remove.action]].',
      'Si elle a des ventes, des présences ou une paie enregistrées, elle est archivée à la place : cachée des listes, avec son accès désactivé.',
      'Pour arrêter son salaire de base au bon jour (propriétaire), touchez [[common.edit]], réglez la [[staff.fields.leftOn]] et touchez [[common.save]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas la supprimer complètement ?',
        a: 'Les ventes, les présences et la paie doivent être conservées pour vos registres, et dans beaucoup de pays par la loi : la personne est donc archivée.',
      },
      {
        q: 'Elle est revenue. Comment annuler ?',
        a: 'Ouvrez-la sous [[staff.archivedSection]] et touchez [[staff.remove.restore]], ou [[staff.manageLogin]] → [[team.enable]].',
      },
      {
        q: 'Pourquoi je ne peux pas retirer quelqu’un ?',
        a: 'Seul le propriétaire retire des membres de l’équipe. Un gérant peut désactiver les accès Réception et Styliste d’un établissement où il travaille aussi.',
      },
    ],
    searchWords: [
      'licencier',
      'renvoyer',
      'demission',
      'depart',
      'quitte le salon',
      'desactiver l’acces',
      'supprimer un employe',
      'archiver',
      'fin de contrat',
      'succursale',
      'accueil',
    ],
  },
};
