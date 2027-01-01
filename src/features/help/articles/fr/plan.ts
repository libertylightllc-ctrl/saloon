/** French text of the "plan" help articles (Help A to Z, Part 3): the English articles in ../plan.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_PLAN: HelpTexts = {
  'plan-billing': {
    title: 'Votre formule Saloqo et son paiement',
    short:
      'Le propriétaire voit la formule, la paie et télécharge les factures dans Plus → Paramètres → Formule et facturation. Chaque établissement a un prix mensuel qui couvre un certain nombre de personnes qui se connectent. Elle ne se renouvelle pas toute seule : le propriétaire reçoit un rappel 14 jours avant la fin, 3 jours avant et le dernier jour.',
    steps: [
      'Sur le site web (www.saloqo.com), ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.plan]].',
      'Vérifiez votre formule et sa durée, sous [[plan.name]].',
      'Choisissez votre formule et 3, 6 ou 12 mois.',
      'Pour payer par carte, touchez [[plan.card.action]]. La formule s’active dès que le paiement passe.',
      'Pour payer par virement, envoyez l’argent avec le code de votre salon comme référence, puis touchez [[plan.requestAction]]. La formule s’active quand le paiement arrive.',
      'Téléchargez la facture de chaque paiement sous [[plan.invoices.title]] → [[plan.invoices.download]].',
    ],
    problems: [
      {
        q: 'Ma formule se renouvelle-t-elle toute seule ?',
        a: 'Non. Le propriétaire reçoit un rappel 14 jours avant la fin, 3 jours avant et le dernier jour, sur l’accueil et avec une alerte. Pour continuer, choisissez de nouveau une formule dans [[more.rows.plan]]. Si vous payez plus tôt, vous ne perdez aucun jour.',
      },
      {
        q: 'Puis-je choisir une formule pendant ma période gratuite ?',
        a: 'Oui, à tout moment. Vous gardez tous vos jours gratuits : la période payée commence le lendemain de la fin de la période gratuite.',
      },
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
      'renouveler formule',
      'renouveler ma formule',
      'abonnement',
      'payer saloqo',
      'prix',
      'tarif',
      'facture',
      'facturation',
      'renouveler',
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
      'Propriétaire : ouvrez www.saloqo.com, puis [[tabs.more]] → [[more.rows.settings]] → [[more.rows.plan]].',
      'Choisissez une formule et le nombre de mois, et payez par carte ou par virement.',
      'Si vous avez déjà payé et que ce n’est toujours pas actif, ouvrez [[tabs.more]] → [[more.yourAccount]] → [[support.title]] et écrivez-nous.',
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
      'Déjà connecté ? Changez votre propre mot de passe dans [[tabs.more]] → [[more.yourAccount]] → votre nom → [[profile.password]].',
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
      'Ouvrez [[tabs.more]] → [[more.yourAccount]].',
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
      'Toujours bloqué ? Touchez [[help.askTeam]], ou ouvrez [[tabs.more]] → [[more.yourAccount]] → [[support.title]].',
      'Tapez votre question sous [[support.message]] et touchez [[support.send]]. Notre assistant répond tout de suite, et une personne de l’équipe prend le relais si besoin.',
      'Vous pouvez aussi toucher [[support.whatsapp]].',
    ],
    problems: [
      {
        q: 'Où je vois la réponse ?',
        a: 'Dans Plus → [[more.yourAccount]] → [[support.title]]. Vous recevez aussi une notification pour chaque réponse.',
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
  'plans-prices': {
    title: 'Starter, Advanced et Team : formules et prix',
    short:
      'Il y a trois formules. Chaque établissement paie selon le nombre de personnes qui s’y connectent. Formule et facturation montre le prix de votre salon avant de payer.',
    steps: [
      'Sur le site (www.saloqo.com), ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.plan]].',
      'Choisissez 3, 6 ou 12 mois en haut. Les prix changent avec.',
      'Starter couvre jusqu’à 5 personnes qui se connectent dans un établissement, et chaque personne en plus ajoute un petit prix. Advanced est pour les établissements de 5 personnes au plus.',
      'Team est pour un établissement de 6 à 10 personnes. Chaque personne au-delà de 10 ajoute un petit prix.',
      'Touchez une formule pour voir ce que vous payez maintenant et jusqu’à quel jour elle dure.',
    ],
    problems: [
      {
        q: 'Les taxes sont-elles comprises ?',
        a: 'Non. [[plan.taxLine]] Par carte, la taxe s’affiche avant le paiement.',
      },
      {
        q: 'J’ai deux établissements de tailles différentes. Combien je paie ?',
        a: 'Tous les établissements ont la même formule et chacun paie selon ses personnes. Avec Starter, un établissement paie un petit prix par personne au-delà de 5. Avec Team, un plus petit de 5 personnes au plus paie le prix d’Advanced.',
      },
      {
        q: 'Je payais avant ces formules. Mon prix change-t-il ?',
        a: 'Non. Vous gardez votre ancien prix et toutes les fonctionnalités tant que vous renouvelez dans les 30 jours suivant chaque date de fin. Vous pouvez aussi choisir une nouvelle formule.',
      },
    ],
    searchWords: [
      'combien ça coûte',
      'prix',
      'formules',
      'tarif',
      'abonnement',
      'quelle formule',
      'coût',
    ],
  },
  'billing-periods': {
    title: 'Payer 3, 6 ou 12 mois',
    short:
      'Vous payez d’avance 3, 6 ou 12 mois. 6 mois coûtent 10 % de moins et 12 mois 20 % de moins. Rien ne se renouvelle tout seul.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.plan]].',
      'Choisissez [[plan.length.3]], 6 ou 12 mois.',
      'Vérifiez le total et la date de fin.',
      'Payez avec [[plan.card.action]], ou faites un virement et touchez [[plan.requestAction]].',
    ],
    problems: [
      {
        q: 'Puis-je payer un seul mois ?',
        a: 'Non. La durée la plus courte est de 3 mois. Le prix est affiché par mois pour comparer.',
      },
      {
        q: 'Ma carte sera-t-elle débitée à nouveau ?',
        a: 'Non. Il n’y a pas de renouvellement automatique. L’app vous prévient avant la date de fin et vous choisissez à nouveau.',
      },
      {
        q: 'Et si je renouvelle en avance ?',
        a: 'Le nouveau temps s’ajoute après vos jours payés ; vous ne perdez rien.',
      },
    ],
    searchWords: [
      'période de facturation',
      'trimestriel',
      'annuel',
      'un mois',
      'renouvellement automatique',
      'remise',
      'renouveler',
    ],
  },
  'starter-includes': {
    title: 'Ce que comprend la formule Starter',
    short:
      'Starter gère la journée : file, rendez-vous, ventes, clôture, clients, services et commission. Salaires, stock, forfaits et rapports complets sont dans Advanced et Team.',
    steps: [
      'Dans Starter : file et clients sans rendez-vous, rendez-vous et votre page de réservation en ligne.',
      'Vente rapide avec reçus, dépenses, clôture du jour et rapport de taxe.',
      'Clients, services et une liste simple de produits avec nom et prix.',
      'Commission de chacun par jour et par mois, planning de l’équipe et [[myPay.title]].',
      'Dans Advanced et Team : salaires, présence et congés, stock et factures fournisseurs, forfaits, abonnements, fidélité, cartes cadeaux, service à domicile, prix par personne, liste d’attente, réservations de groupe, temps libre dans un service, rapport animaux, rappels de licences, registre de nettoyage, comptabilité, rapports complets et accès comptable.',
      'Un écran hors de votre formule affiche [[plan.locked.title]] et [[plan.locked.action]].',
    ],
    problems: [
      {
        q: 'Je suis passé à Starter. Où sont mes anciens enregistrements ?',
        a: 'Tout ce qui est enregistré reste et peut être lu. Les clients peuvent utiliser les forfaits et cartes cadeaux achetés, et vous pouvez rembourser.',
      },
      {
        q: 'Puis-je vendre des produits avec Starter ?',
        a: 'Oui. Ajoutez le nom et le prix dans votre liste de produits, puis vendez dans Vente rapide. Le stock n’est pas compté.',
      },
    ],
    searchWords: [
      'fait partie d’advanced',
      'fonction bloquée',
      'verrouillé',
      'comparer les formules',
      'formule de base',
      'limites starter',
    ],
  },
  'upgrade-plan': {
    title: 'Passer à une formule supérieure ou inférieure',
    short:
      'Passer à une formule supérieure commence aujourd’hui et vos jours non utilisés sont déduits du prix. Passer à une formule inférieure commence à la fin du temps payé.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.plan]], ou touchez [[plan.locked.action]] sur un écran verrouillé.',
      'Choisissez la formule et 3, 6 ou 12 mois.',
      'Lisez la ligne sous le prix : elle montre ce qui est déduit et la nouvelle date de fin.',
      'Payez par carte, ou par virement puis touchez [[plan.requestAction]].',
    ],
    problems: [
      {
        q: 'Il me faut une 6e personne dans mon établissement',
        a: 'Avec Starter, créez simplement l’accès : chaque personne au-delà de 5 ajoute un petit prix dès votre prochain paiement. Advanced permet 5 personnes par établissement, passez donc d’abord à Team. Le personnel sans accès est gratuit.',
      },
      {
        q: 'Pourquoi ne puis-je pas choisir cette formule ?',
        a: 'Si un établissement a plus de 5 personnes, Advanced ne convient pas : choisissez Starter ou Team. Si vous avez déjà payé un changement qui n’a pas commencé, attendez qu’il commence. Si vos jours restants valent plus que le nouveau prix, choisissez une durée plus longue.',
      },
      {
        q: 'Suis-je remboursé si je passe à une formule inférieure ?',
        a: 'Non. Votre formule actuelle dure jusqu’au dernier jour payé, puis l’autre commence.',
      },
    ],
    searchWords: [
      'formule supérieure',
      'changer de formule',
      'passer à team',
      'plus de personnel',
      'sixième personne',
      'rétrograder',
    ],
  },
  'price-country': {
    title: 'De quoi dépend votre prix',
    short: 'Votre prix dépend du lieu où travaille votre salon, pas de l’endroit où vous payez.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.plan]] pour voir le prix de votre salon.',
      'Le prix final s’y affiche avant le paiement.',
      'Si l’app demande un mobile du pays de votre salon, tapez-le et touchez [[plan.choose.addPhone]].',
    ],
    problems: [
      {
        q: 'Le pays est faux. Comment le changer ?',
        a: 'Avant le premier paiement, changez-le dans l’app. Après un paiement, seule l’équipe Saloqo peut le changer : écrivez-nous dans [[support.title]].',
      },
      {
        q: 'Mon numéro est d’un autre pays',
        a: 'Remplacez-le par un numéro du pays de votre salon, ou écrivez-nous dans [[support.title]] et nous vous aiderons.',
      },
    ],
    searchWords: [
      'prix par pays',
      'numéro de mobile',
      'prix dans mon pays',
      'prix selon le pays',
      'changer de pays',
      'combien ça coûte',
    ],
  },
};
