/** French text of the "plan" help articles (Help A to Z, Part 3): the English articles in ../plan.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_PLAN: HelpTexts = {
  'plan-billing': {
    title: 'Votre formule Saloqo et son paiement',
    short:
      'Le propriétaire voit la formule, la paie et télécharge les factures dans Plus → Formule et facturation. Chaque établissement a un prix mensuel qui couvre un certain nombre de personnes qui se connectent.',
    steps: [
      'Sur le site web (www.saloqo.com), ouvrez [[tabs.more]] et touchez [[more.rows.plan]].',
      'Vérifiez votre formule et sa durée, sous [[plan.name]].',
      'Choisissez 1, 6 ou 12 mois.',
      'Pour payer par carte, touchez [[plan.card.action]]. La formule s’active dès que le paiement passe.',
      'Pour payer par virement, envoyez l’argent avec le code de votre salon comme référence, puis touchez [[plan.requestAction]]. La formule s’active quand le paiement arrive.',
      'Téléchargez la facture de chaque paiement sous [[plan.invoices.title]] → [[plan.invoices.download]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas toucher les boutons de paiement ?',
        a: 'Confirmez d’abord votre adresse e-mail : ouvrez le lien que nous vous avons envoyé. Si vous avez déjà demandé une formule, il n’y a rien à renvoyer ; elle s’active dès que le paiement arrive.',
      },
      {
        q: 'Les membres de l’équipe qui ne se connectent jamais comptent-ils ?',
        a: 'Non. Seules les personnes avec un accès comptent. Les membres de l’équipe sans accès sont gratuits.',
      },
    ],
    searchWords: [
      'abonnement',
      'payer saloqo',
      'prix',
      'tarif',
      'facture',
      'facturation',
      'renouveler',
      'code pilote',
      'paiement',
      'combien ca coute',
      'succursale',
    ],
  },
  'plan-inactive': {
    title: 'L’app indique que la formule n’est pas active',
    short:
      'Quand la période gratuite est terminée ou que la formule n’est pas payée, rien de nouveau ne peut être enregistré. Tout ce qui est déjà enregistré reste et peut encore être consulté. Seul le propriétaire peut activer la formule.',
    steps: [
      'Si vous n’êtes pas le propriétaire, demandez-lui d’activer la formule.',
      'Propriétaire : ouvrez www.saloqo.com, puis [[tabs.more]] → [[more.rows.plan]].',
      'Choisissez combien de mois et payez par carte ou par virement.',
      'Si vous avez déjà payé et que ce n’est toujours pas actif, ouvrez [[tabs.more]] → [[support.title]] et écrivez-nous.',
    ],
    problems: [
      {
        q: 'Mes données ont-elles disparu ?',
        a: 'Non. Tout ce que vous avez enregistré reste, et vous pouvez toujours le consulter. Seul le nouveau travail ne peut pas être enregistré tant que la formule n’est pas active.',
      },
      {
        q: 'Il est écrit « [[plan.grace.line]] »',
        a: 'Un paiement par carte a été contesté auprès de la banque. Le salon reste ouvert jusqu’à cette date. Le propriétaire peut payer à nouveau dans [[more.rows.plan]].',
      },
    ],
    searchWords: [
      'impossible d’enregistrer',
      'bloque',
      'expire',
      'essai termine',
      'periode gratuite terminee',
      'pas actif',
      'inactif',
      'abonnement termine',
      'echec du paiement',
      'abonnement',
    ],
  },
  'sign-in-problems': {
    title: 'Je n’arrive pas à me connecter / j’ai oublié mon mot de passe',
    short:
      'Les propriétaires se connectent avec leur e-mail et peuvent réinitialiser le mot de passe par e-mail. L’équipe se connecte avec le code du salon et son nom d’utilisateur ; le propriétaire ou un gérant lui définit un nouveau mot de passe.',
    steps: [
      'Propriétaire : sur la page de connexion, touchez [[auth.signIn.owner]], puis [[auth.signIn.forgot]].',
      'Tapez votre e-mail et touchez [[auth.forgot.send]].',
      'Tapez le [[auth.fields.code]], votre [[auth.fields.newPassword]] deux fois, et touchez [[auth.forgot.reset]].',
      'Équipe : touchez [[auth.signIn.staff]] et tapez le [[auth.fields.salonCode]], le [[auth.fields.username]] et le [[auth.fields.password]].',
      'Membre de l’équipe qui a oublié son mot de passe : demandez au propriétaire ou à votre gérant d’en définir un nouveau.',
      'Déjà connecté ? Changez votre propre mot de passe dans [[tabs.more]] → votre nom → [[profile.password]].',
    ],
    problems: [
      {
        q: 'Il est écrit « [[errors.wrong_password]] »',
        a: 'Vérifiez que vous avez bien choisi [[auth.signIn.owner]] ou [[auth.signIn.staff]]. L’équipe a aussi besoin du bon code du salon.',
      },
      {
        q: 'Il est écrit « [[errors.disabled]] »',
        a: 'Le propriétaire a désactivé votre accès ou vous a retiré de l’équipe. Demandez au propriétaire.',
      },
      {
        q: 'Il est écrit « [[errors.unknown_salon]] »',
        a: 'Vérifiez le code du salon auprès du propriétaire. Il l’a peut-être changé ; votre nom d’utilisateur et votre mot de passe restent les mêmes.',
      },
    ],
    searchWords: [
      'connexion',
      'se connecter',
      'login',
      'mot de passe oublie',
      'mdp oublie',
      'reinitialiser',
      'bloque',
      'code du salon',
      'impossible de se connecter',
      'identifiant',
    ],
  },
  'delete-account': {
    title: 'Supprimer votre salon ou votre compte',
    short:
      'Seul le propriétaire peut supprimer le compte. Cela ferme le salon : plus aucun accès ne fonctionne, ceux de votre équipe non plus. Les données que la loi fiscale exige sont conservées au moins cinq ans.',
    steps: [
      'Ouvrez [[tabs.more]].',
      'Sous [[more.account]], touchez [[account.delete.row]].',
      'Lisez ce qui va se passer. Pour garder une copie de vos données, touchez d’abord [[account.delete.backupFirst]].',
      'Tapez [[account.delete.word]] dans la case.',
      'Touchez [[account.delete.action]].',
    ],
    problems: [
      {
        q: 'Pourquoi je ne vois pas Supprimer mon compte ?',
        a: 'Seul le propriétaire peut supprimer le compte. Pour empêcher un membre de l’équipe de se connecter, voyez « Un membre de l’équipe part ».',
      },
      {
        q: 'Puis-je rouvrir le salon plus tard ?',
        a: 'Non. Une fois le compte supprimé par le propriétaire, le salon ne peut pas être rouvert.',
      },
    ],
    searchWords: [
      'fermer le compte',
      'supprimer le salon',
      'effacer le compte',
      'resilier',
      'annuler',
      'fermer l’entreprise',
      'effacer les donnees',
      'desinscription',
    ],
  },
  help: {
    title: 'Aide : le bouton « ? », chercher dans l’aide et parler à l’équipe',
    short:
      'Chaque écran a un « ? » avec l’aide pour cet écran. Vous pouvez chercher dans toute l’aide et, si vous êtes encore bloqué, écrire à l’équipe Saloqo dans Aide et assistance.',
    steps: [
      'Touchez le « ? » en haut de l’écran. Vous voyez d’abord l’aide [[help.forThisScreen]].',
      'Pour trouver autre chose, tapez dans [[help.search]].',
      'Dans un article, touchez [[help.takeMeThere]] pour ouvrir le bon écran. Si [[help.inYourSalon]] apparaît, il indique ce qui n’est pas encore configuré dans votre salon ; [[help.checkFix]] l’ouvre.',
      'Toujours bloqué ? Touchez [[help.askTeam]], ou ouvrez [[tabs.more]] → [[support.title]].',
      'Tapez votre question sous [[support.message]] et touchez [[support.send]]. Notre assistant répond tout de suite, et une personne de l’équipe prend le relais si besoin.',
      'Vous pouvez aussi toucher [[support.whatsapp]].',
    ],
    problems: [
      {
        q: 'Où je vois la réponse ?',
        a: 'Dans Plus → [[support.title]]. Vous recevez aussi une notification pour chaque réponse.',
      },
      {
        q: 'Il est écrit que la conversation a été fermée',
        a: 'Écrivez à nouveau et elle se rouvre.',
      },
    ],
    searchWords: [
      'assistance',
      'support',
      'contact',
      'contacter',
      'question',
      'probleme',
      'chat',
      'whatsapp',
      'service client',
      'sav',
    ],
  },
};
