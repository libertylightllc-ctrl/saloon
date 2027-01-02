/** Help articles in French: Bring Your Data (Release 5). */
import type { HelpTexts } from '../../model';

export const FR_IMPORT: HelpTexts = {
  'import-fresha': {
    title: 'Apportez vos clients depuis Fresha',
    short:
      'Téléchargez votre liste de clients de Fresha en CSV ou Excel, puis ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]] et choisissez le fichier.',
    steps: [
      'Dans Fresha, sur un ordinateur, ouvrez la liste des clients et exportez-la en CSV ou Excel. Il faut le compte du propriétaire, ou l\'autorisation "Can download clients".',
      "La carte des services et la liste des rendez-vous s'exportent de la même façon. Chaque liste est un fichier à part.",
      'Dans Saloqo, ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]] et touchez [[bring.self.title]].',
      'Sous [[bring.choose.from]], choisissez [[bring.source.fresha]], puis touchez [[bring.choose.button]].',
      "Vérifiez chaque colonne, répondez aux questions et touchez le bouton d'import. Apportez d'abord les services, puis les clients, puis les réservations.",
    ],
    problems: [
      {
        q: "Où est exactement le bouton d'export dans Fresha ?",
        a: 'Le centre d\'aide de Fresha le montre : cherchez-y "Export your client list". Nous n\'avons pas vérifié tous les menus de Fresha, et ils peuvent changer de place.',
      },
      {
        q: 'Puis-je apporter les cartes enregistrées dans Fresha ?',
        a: "Non. Fresha dit que les cartes enregistrées ne peuvent pas être transférées, et Saloqo n'importe jamais de numéros de carte.",
      },
      {
        q: 'Pourquoi personne n\'entre avec "a accepté les offres" ?',
        a: 'Fresha met "oui" tout seul pour les clients importés chez lui, ce n\'est donc pas une preuve. Cochez [[bring.match.offersTick]] seulement si c\'est vrai.',
      },
    ],
    searchWords: ['fresha', 'exporter de fresha', 'passer de fresha', 'quitter fresha', 'liste de clients fresha'],
  },
  'import-booksy': {
    title: 'Apportez vos clients depuis Booksy',
    short:
      "Obtenez votre liste de clients de Booksy dans un fichier, puis ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]] et choisissez-le. Nous n'avons pas encore pu vérifier les menus de Booksy.",
    steps: [
      "Dans Booksy, cherchez un bouton d'export dans la liste des clients. Si vous ne le trouvez pas, demandez votre liste de clients à l'assistance de Booksy.",
      "Les réservations semblent venir seulement de l'assistance de Booksy : demandez-les en même temps.",
      'Les services ne se téléchargent pas. Dans Saloqo, touchez [[bring.choose.blank]], remplissez la feuille et importez-la.',
      'Ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]], touchez [[bring.self.title]], choisissez [[bring.source.booksy]], puis touchez [[bring.choose.button]].',
      "Si Saloqo ne connaît pas une colonne, dites-lui ce que c'est.",
    ],
    problems: [
      {
        q: 'Mon fichier Booksy est différent. Est-ce que ça marchera ?',
        a: "Oui, si c'est un fichier CSV ou Excel (.xlsx) avec un client par ligne. Vous choisissez ce qu'est chaque colonne, quel que soit son titre.",
      },
      {
        q: "Je n'obtiens pas de fichier de Booksy. Que faire ?",
        a: 'Utilisez [[bring.contacts.title]] pour les clients de votre téléphone, ou saisissez une liste dans Excel et importez-la.',
      },
    ],
    searchWords: ['booksy', 'exporter de booksy', 'passer de booksy', 'quitter booksy', 'liste de clients booksy'],
  },
  'import-file': {
    title: 'Importer un fichier CSV ou Excel',
    short:
      "Ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.self.title]], choisissez le fichier, vérifiez les colonnes, répondez aux questions, puis importez. Rien n'est enregistré avant la dernière étape.",
    steps: [
      "Ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]] et touchez [[bring.self.title]], puis [[bring.choose.button]]. CSV ou Excel (.xlsx), jusqu'à 5 Mo et 5 000 lignes.",
      "Sous [[bring.choose.what]], vérifiez qu'il est écrit clients, services ou réservations.",
      "Regardez chaque colonne : vous voyez trois vraies valeurs de votre fichier. Touchez une colonne pour changer ce qu'elle est, ou choisissez [[bring.match.leaveOut]].",
      'Si on vous le demande, dites si les dates commencent par le jour ou par le mois.',
      'Pour les réservations, dites à quoi correspond chaque service et chaque personne que Saloqo ne connaît pas.',
      "Lisez la vérification : combien sont nouveaux, déjà là, à voir ou exclus, chacun avec sa raison. [[bring.preview.sameForAll]] répond d'un coup à un type de question.",
      "Touchez le bouton d'import et gardez la page ouverte. À la fin, vous pouvez télécharger les lignes exclues.",
    ],
    problems: [
      {
        q: 'Que veut dire "Téléphone abîmé par Excel" ?',
        a: "Excel a transformé un long numéro en quelque chose comme 9.71E+11 : les vrais chiffres sont perdus. Mettez la colonne du téléphone en texte dans la liste d'origine, exportez à nouveau et choisissez ce fichier.",
      },
      {
        q: "La connexion s'est coupée. Dois-je recommencer ?",
        a: "Non. L'import reprend tout seul à la dernière ligne enregistrée. Si vous avez fermé la page, ouvrez [[more.rows.bringData]] et choisissez à nouveau le même fichier.",
      },
      {
        q: 'Mes clients reçoivent-ils un message ?',
        a: "Non. Personne ne reçoit de message, et rien n'est ajouté à vos ventes, points ou commissions. Les visites passées apparaissent sous [[bring.oldVisits.title]].",
      },
      {
        q: 'Un client est déjà dans Saloqo. Que se passe-t-il ?',
        a: "Même téléphone et même nom, c'est la même personne : seules les cases vides sont remplies. Avec un autre nom, on vous demande. Ce que vous avez déjà n'est jamais remplacé.",
      },
      {
        q: "Pourquoi dit-il que la devise n'est pas la bonne ?",
        a: "Les prix du fichier sont dans une autre devise que celle de votre salon, et Saloqo ne convertit pas. Changez d'abord les prix dans le fichier.",
      },
    ],
    searchWords: ['csv', 'excel', 'importer des clients', 'importer des services', 'importer des réservations', 'envoyer un fichier', 'tableur'],
  },
  'import-team': {
    title: "Laissez l'équipe Saloqo le faire",
    short:
      "Ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.team.title]], choisissez le fichier, cochez l'autorisation et envoyez-le. Vous recevez une notification quand c'est terminé.",
    steps: [
      'Ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]] et touchez [[bring.team.title]].',
      'Dites ce que contient le fichier, choisissez-le et écrivez ce que nous devons savoir.',
      'Cochez [[bring.team.consent]] et touchez [[bring.team.send]].',
      "Sous [[bring.team.files]], touchez le fichier pour voir où il en est, qui l'a ouvert et quand.",
      "Vous pouvez toucher [[bring.team.takeBack]] jusqu'au début de l'import. Le fichier est alors supprimé.",
    ],
    problems: [
      {
        q: "L'équipe peut-elle importer mon stock, mes cartes cadeaux ou mes forfaits ?",
        a: "Non. C'est de l'argent dans votre comptabilité : vous seul, en tant que propriétaire, pouvez l'importer et vérifier le total. Ouvrez [[more.rows.bringData]].",
      },
      {
        q: 'Qui peut voir mon fichier ?',
        a: "Seulement les administrateurs de Saloqo ; chaque ouverture est enregistrée et vous la voyez. Le fichier n'est jamais envoyé à une IA ni à une autre entreprise.",
      },
      {
        q: 'Quand le fichier est-il supprimé ?',
        a: 'Quand le travail est terminé, quand vous le reprenez, ou au plus tard après 30 jours.',
      },
      {
        q: 'Puis-je envoyer le fichier par e-mail ou WhatsApp ?',
        a: 'Mieux vaut ne pas le faire. Les fichiers avec des clients vont seulement dans [[more.rows.bringData]].',
      },
    ],
    searchWords: ['faites-le pour moi', 'importez pour moi', 'envoyer mon fichier', 'aide pour transférer mes données', "l'équipe importe mes clients"],
  },
  'import-contacts': {
    title: 'Ajouter des clients depuis les contacts du téléphone',
    short:
      'Ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.contacts.title]]. Si le navigateur le permet, vous choisissez des personnes dans le téléphone ; sinon, vous choisissez un fichier de contacts (.vcf).',
    steps: [
      'Ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]] et touchez [[bring.contacts.title]].',
      'Si vous voyez [[bring.contacts.pick]] (Chrome sur Android), touchez-le et choisissez seulement vos clients.',
      "Sur iPhone, ouvrez l'app Contacts, choisissez les personnes, partagez-les et enregistrez le fichier. Touchez ensuite [[bring.contacts.file]].",
      'Vérifiez la liste et importez. Ceux que vous avez déjà ne sont pas ajoutés deux fois.',
    ],
    problems: [
      {
        q: 'Saloqo lit-il tous mes contacts ?',
        a: 'Non. Il ne reçoit que les personnes que vous choisissez, et seulement leur nom, téléphone et e-mail.',
      },
    ],
    searchWords: ['contacts', 'répertoire du téléphone', 'vcf', 'contacts iphone', "carnet d'adresses"],
  },
  'import-undo': {
    title: 'Annuler un import',
    short:
      "Pendant 7 jours, ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]], touchez l'import sous [[bring.past.title]], puis annulez-le. Ce qui a servi depuis reste, et vous voyez pourquoi.",
    steps: [
      'Ouvrez Plus → [[more.rows.settings]] → [[more.rows.bringData]].',
      "Sous [[bring.past.title]], touchez l'import. Vous y voyez les jours restants pour l'annuler.",
      'Touchez [[bring.undo.do]], lisez ce qui va se passer, puis touchez-le de nouveau.',
      'Vous voyez [[bring.undo.removed]] et [[bring.undo.kept]].',
    ],
    problems: [
      {
        q: 'Que deviennent le stock, les cartes cadeaux et les forfaits ?',
        a: "Ce que personne n'a utilisé est retiré ou annulé, et votre comptabilité est remise en l'état. Ce qui a été utilisé ou vendu reste et figure dans la liste.",
      },
      {
        q: 'Pourquoi certains clients sont-ils restés ?',
        a: "Ils ont une nouvelle réservation, une vente ou une note, ou quelqu'un les a modifiés après l'import. Rien de ce que vous avez travaillé n'est retiré.",
      },
      {
        q: 'Plus de 7 jours ont passé. Que puis-je faire ?',
        a: "L'annulation n'est plus possible. Vous pouvez encore modifier les clients et services un par un.",
      },
    ],
    searchWords: ['mauvais fichier', "supprimer l'import", "retirer l'import", 'importé par erreur', 'revenir en arrière import'],
  },
  'customer-details': {
    title: "E-mail, anniversaire, produits à éviter et étiquettes d'un client",
    short:
      'Ouvrez le client, touchez [[common.edit]] et remplissez les cases utiles. Toutes sont facultatives.',
    steps: [
      'Ouvrez [[tabs.customers]], touchez le client, puis [[common.edit]].',
      "Saisissez l'[[customers.fields.email]]. Pour l'[[customers.fields.birthday]], le jour et le mois suffisent.",
      'Dans [[customers.fields.avoid]], écrivez seulement le produit, pas la raison. L’avertissement s’affiche sur la page du client.',
      'Sous [[customers.fields.tags]], écrivez des mots courts séparés par des virgules, comme VIP, Mariée.',
      'Touchez [[common.save]]. Les cases apparaissent sur la page du client.',
    ],
    problems: [
      {
        q: 'Qui coiffe le client voit-il ces informations ?',
        a: "Les produits à éviter et les étiquettes, oui, pour ses propres clients. L'e-mail seulement si le propriétaire laisse voir les numéros de téléphone. L'anniversaire, non.",
      },
      {
        q: 'J’ai une ancienne note d’allergie. Que faire ?',
        a: 'Votre équipe la voit encore. Touchez [[customers.oldAllergy.write]], enregistrez le produit, puis touchez [[customers.oldAllergy.remove]]. Les salons au Qatar n’ont pas la case [[customers.fields.avoid]] pour l’instant.',
      },
      {
        q: 'Que fait [[customers.oldAllergy.nothing]] ?',
        a: 'Ce bouton désactive l’ancienne alerte d’allergie de ce client. Touchez-le s’il n’y a aucun produit que votre équipe doit éviter. S’il y en a un, touchez plutôt [[customers.oldAllergy.write]]. Les deux boutons ne s’affichent sur la page du client que si une ancienne alerte est active. Au Qatar, vous pouvez seulement la désactiver.',
      },
      {
        q: "Le client reçoit-il un e-mail ou un message d'anniversaire ?",
        a: 'Non. Saloqo garde simplement ces informations pour vous.',
      },
      {
        q: 'Puis-je noter les allergies d’un client ?',
        a: 'Écrivez seulement le produit à éviter, par exemple « pas de coloration à l’ammoniaque », pas la raison. Ouvrez le client, touchez [[common.edit]] et utilisez [[customers.fields.avoid]]. Votre équipe le voit à la prochaine visite. Les allergies d’un animal restent sur la page de l’animal.',
      },
      {
        q: 'Pourquoi je ne vois pas la case des produits à éviter ?',
        a: 'Au Qatar, cette case est désactivée. Partout ailleurs, le propriétaire, les gérants et l’accueil la voient en modifiant un client.',
      },
    ],
    searchWords: ['rien à éviter', 'ancienne alerte', 'anniversaire', 'date de naissance', 'à éviter', 'allergie', 'étiquette', 'client vip', 'e-mail du client'],
  },
};
