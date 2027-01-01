/** French text of the "bookings" help articles (Help A to Z, Part 3): the English articles in ../bookings.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_BOOKINGS: HelpTexts = {
  'booking-page': {
    title: 'Votre page de réservation : l’activer et partager le lien',
    short:
      'Chaque établissement peut avoir sa propre page de réservation gratuite, où les clients voient vos services, vos prix et les heures libres, et réservent. Le propriétaire l’active dans Paramètres de l’établissement et partage le lien. Aucune commission.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.branch]].',
      'Faites défiler jusqu’à [[booking.owner.title]].',
      'Activez [[booking.owner.switch]]. Votre lien s’affiche en dessous.',
      'Touchez [[booking.owner.copy]] (ou [[booking.owner.share]] sur un téléphone) et collez le lien sur Instagram, WhatsApp ou Google.',
      'Touchez [[booking.owner.open]] pour voir la page comme vos clients la voient.',
      'Pour choisir un autre lien, touchez [[booking.owner.change]], tapez-le et touchez [[booking.owner.saveLink]]. L’ancien lien continue de fonctionner.',
      'Si vous voulez, ajoutez une [[booking.owner.cover]] et votre Instagram sur la même carte.',
    ],
    problems: [
      {
        q: 'Où arrivent les réservations en ligne ?',
        a: 'Directement dans [[tabs.queue]], marquées [[queue.badges.online]]. L’équipe reçoit une alerte.',
      },
      {
        q: 'Pourquoi ma page de réservation n’affiche aucune heure libre ?',
        a: 'Elle propose des heures seulement pendant vos [[branch.fields.openDays]] et, dès que l’équipe a des horaires, seulement pendant ces horaires. Vérifiez les deux dans Paramètres de l’établissement et le planning de l’équipe. [[more.rows.hours]] et les pauses arrêtent aussi les réservations.',
      },
      {
        q: 'Pourquoi mon nouveau lien ne s’enregistre pas ?',
        a: 'Un lien ne peut contenir que des lettres, des chiffres et des tirets (de 3 à 40), et aucun autre salon ne doit déjà l’avoir. Essayez-en un autre.',
      },
      {
        q: 'Les clients peuvent-ils réserver une visite chez eux ?',
        a: 'Oui, une fois [[more.rows.homeService]] configuré. La page demande alors salon ou domicile, prend l’adresse et le repère, et montre les frais avant les créneaux.',
      },
      {
        q: 'Comment un client réserve-t-il pour ses animaux ?',
        a: 'Dans un salon de toilettage, la page demande chaque animal : nom, espèce, taille et services, jusqu’à 6 animaux. Les prix suivent la taille. Les animaux déjà connus n’apparaissent que par le lien de réservation du client.',
      },
      {
        q: 'Pourquoi ma page n’affiche-t-elle pas les jours d’ouverture ?',
        a: 'Les heures habituelles ne sont pas encore indiquées. Ouvrez [[more.rows.branch]] → [[hours.usual.title]]. D’ici là, on peut réserver de 09:00 à 23:30.',
      },
      {
        q: 'Puis-je choisir jusqu’à quand on réserve, ou vérifier chaque réservation d’abord ?',
        a: 'Oui. Touchez [[bookingRules.title]] sur la même carte.',
      },
    ],
    searchWords: [
      'reservation en ligne',
      'lien de reservation',
      'reserver en ligne',
      'prise de rdv en ligne',
      'page de rendez-vous',
      'partager le lien',
      'site internet',
      'les clients reservent seuls',
      'rdv internet',
      'succursale',
    ],
  },
  'booking-link-google': {
    title: 'Mettre votre lien de réservation sur Google',
    short:
      'Copiez le lien de votre page de réservation dans Saloqo et collez-le dans la fiche Google Business Profile de votre salon, comme lien de réservation ou de site web. C’est gratuit. Saloqo n’est pas relié à la réservation propre à Google (Reserve with Google) : les clients touchent votre lien et réservent sur votre page Saloqo.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.branch]].',
      'Sous [[booking.owner.title]], vérifiez que [[booking.owner.switch]] est activé.',
      'Touchez [[booking.owner.copy]].',
      'Ouvrez votre fiche Google Business Profile (cherchez le nom de votre salon sur Google en étant connecté, ou utilisez l’app Google Business Profile).',
      'Touchez pour modifier la fiche et trouvez le lien de réservation (rendez-vous) ou le lien du site web.',
      'Collez-y votre lien Saloqo et enregistrez sur Google.',
      'Cherchez votre salon sur Google et touchez le lien pour vérifier qu’il ouvre bien votre page de réservation.',
    ],
    problems: [
      {
        q: 'Pourquoi mes heures libres ne s’affichent pas dans Google ?',
        a: 'Saloqo n’a pas Reserve with Google. Google affiche votre lien ; le client le touche et choisit une heure sur votre page de réservation Saloqo.',
      },
      {
        q: 'Pourquoi le lien n’apparaît pas encore sur Google ?',
        a: 'Google peut mettre un peu de temps à vérifier et afficher une modification de votre fiche.',
      },
    ],
    searchWords: [
      'google maps',
      'fiche google',
      'google business',
      'google my business',
      'bouton reserver',
      'reserve with google',
      'reservation google',
      'lien de rendez-vous',
    ],
  },
  'new-booking': {
    title: 'Prendre une réservation',
    short:
      'Les réservations se font dans File d’attente : touchez Nouveau, choisissez Rendez-vous, puis le client, les services, le membre de l’équipe, le jour et l’heure, et touchez Réserver.',
    steps: [
      'Ouvrez [[tabs.queue]] et touchez [[queue.new]].',
      'Touchez [[queue.appointment]] en haut.',
      'Sous [[sale.customer]], trouvez le client ou ajoutez-en un nouveau.',
      'Sous [[queue.services]], touchez un ou plusieurs services. Ils sont groupés, et une longue liste a un champ de recherche.',
      'Touchez le membre de l’équipe, ou laissez « N’importe qui ».',
      'Choisissez la [[queue.date]] et une [[queue.time]] libre.',
      'Si le client a versé un acompte, tapez-le sous [[queue.deposit]] et choisissez comment il a été payé.',
      'Touchez [[queue.book]]. Vous pouvez ensuite envoyer l’heure au client sur WhatsApp.',
    ],
    problems: [
      {
        q: 'Pourquoi je ne peux pas toucher Réserver ?',
        a: 'Une réservation demande au moins un service et une heure libre. Si le membre de l’équipe est en congé, choisissez quelqu’un d’autre.',
      },
      {
        q: 'Pourquoi il n’y a aucune heure libre ?',
        a: 'Ce jour-là, il n’y a pas d’heure libre pour ces services et cette personne. Essayez un autre jour ou un autre membre de l’équipe.',
      },
      {
        q: 'Pourquoi un membre de l’équipe ne peut pas prendre de réservations ?',
        a: 'L’équipe ne réserve que pour elle-même, et seulement si le propriétaire l’autorise dans Plus → [[more.rows.settings]] → [[more.rows.controls]].',
      },
      {
        q: 'Comment prendre rendez-vous dans un salon de toilettage ?',
        a: 'Choisissez le [[pets.parent]], puis les animaux qui viennent, chacun avec ses services. Plusieurs animaux vont dans un seul rendez-vous.',
      },
      {
        q: 'Puis-je réserver pour un groupe, ou la même visite toutes les quelques semaines ?',
        a: 'Oui. Touchez [[groups.title]] pour plusieurs invités. Activez [[repeat.title]] pour refaire la même visite.',
      },
    ],
    searchWords: [
      'rendez-vous',
      'rdv',
      'prendre rdv',
      'prendre un rendez vous',
      'reserver un client',
      'ajouter une reservation',
      'reserver pour plus tard',
      'agenda',
      'planning',
    ],
  },
  'walk-in': {
    title: 'Ajouter un client sans RDV à la file d’attente',
    short:
      'Quand un client arrive sans réservation, ajoutez-le sans RDV : File d’attente → Nouveau → Ajouter à la file d’attente. Il attend dans la file jusqu’à ce qu’un membre de l’équipe commence.',
    steps: [
      'Ouvrez [[tabs.queue]] et touchez [[queue.new]].',
      'Laissez [[queue.walkIn]] choisi en haut.',
      'Sous [[sale.customer]], trouvez le client ou tapez un nom d’invité.',
      'Touchez les services voulus (vous pouvez aussi les ajouter plus tard à l’encaissement). Ils sont groupés, et une longue liste a un champ de recherche.',
      'Touchez le membre de l’équipe voulu, ou laissez « N’importe qui ».',
      'Touchez [[queue.addToQueue]].',
    ],
    problems: [
      {
        q: 'Comment voir depuis combien de temps les gens attendent ?',
        a: 'Le haut de [[tabs.queue]] indique combien de personnes attendent et la plus longue attente. Chaque ligne affiche son propre temps d’attente.',
      },
      {
        q: 'Pourquoi je ne peux pas ajouter quelqu’un avec un membre de l’équipe ?',
        a: 'Cette personne est en congé en ce moment. Choisissez quelqu’un d’autre.',
      },
    ],
    searchWords: [
      'sans rendez-vous',
      'sans rdv',
      'client de passage',
      'liste d’attente',
      'mettre en attente',
      'ajouter a la file',
      'passage',
      'walk in',
      'arrive sans reserver',
    ],
  },
  queue: {
    title: 'Utiliser la file d’attente : commencer, terminer, absent',
    short:
      'Chaque visite avance dans la file : Marquer l’arrivée quand le client arrive, Commencer quand la prestation débute, Terminer pour encaisser. Un client qui ne vient pas est marqué absent.',
    steps: [
      'Ouvrez [[tabs.queue]]. Utilisez [[queue.days.today]], [[queue.days.tomorrow]] ou [[queue.days.week]] pour choisir le jour.',
      'Quand un client avec réservation arrive, touchez [[queue.actions.checkIn]] sur sa ligne.',
      'Quand la prestation commence, touchez [[queue.actions.start]].',
      'Quand c’est fini, touchez [[queue.actions.complete]]. L’encaissement s’ouvre avec les services et le client déjà remplis, aux prix affichés lors de la réservation.',
      'Si un client avec réservation ne vient pas, touchez le bouton … sur sa ligne, puis [[queue.actions.noShow]].',
      'Pour annuler une réservation, touchez le bouton …, puis [[queue.actions.cancel]], écrivez un motif et touchez [[queue.confirmCancel]].',
    ],
    problems: [
      {
        q: 'J’ai marqué un client absent par erreur. Comment annuler ?',
        a: 'Le jour même, touchez le bouton … sur la ligne et touchez [[queue.actions.undoNoShow]]. Plus tard, seuls le propriétaire et les managers peuvent le faire, sur la page du client ou dans le calendrier, avec un motif. La visite est alors dans [[notClosed.heading]].',
      },
      {
        q: 'J’ai touché [[queue.actions.start]] par erreur. Que faire\u00a0?',
        a: 'Le propriétaire ou un gérant touche le bouton … de cette visite. [[queue.actions.putBack]] la remet comme avant le début. [[queue.actions.cancelVisit]] l’annule avec un motif, et c’est définitif. Une visite avec un acompte\u00a0: on annule d’abord le début, puis la visite. Une fois la note créée, seul un remboursement est possible.',
      },
      {
        q: 'Pourquoi je ne peux pas marquer absent ou annuler ?',
        a: 'Seuls le propriétaire, les gérants et la réception peuvent marquer un absent ou annuler une réservation.',
      },
      {
        q: 'Pourquoi un prix à l’encaissement est différent de ma liste de prix ?',
        a: 'Un service réservé garde le prix qu’il avait au moment de la réservation, même si le prix a changé depuis. Les services ajoutés à l’encaissement sont au prix du jour.',
      },
      {
        q: 'Pourquoi je ne vois pas Terminer ?',
        a: 'Terminer ouvre l’encaissement : il n’apparaît donc qu’aux personnes qui peuvent encaisser. L’équipe encaisse seulement si le propriétaire l’autorise dans Plus → [[more.rows.settings]] → [[more.rows.controls]].',
      },
      {
        q: 'Que sont [[pets.steps.ready]] et [[pets.steps.pickedUp]] ?',
        a: 'Dans un salon de toilettage, ils viennent après le début : d’abord l’animal est prêt et vous pouvez prévenir son maître, puis il rentre chez lui.',
      },
      {
        q: 'Une visite est revenue en arrière après avoir touché [[queue.actions.start]]. Pourquoi ?',
        a: 'Le changement s’affiche aussitôt, mais il n’a pas pu être enregistré, par exemple sans internet. Le message dit pourquoi. Touchez le bouton de nouveau.',
      },
      {
        q: 'Pourquoi certaines réservations affichent [[requests.badge]] ?',
        a: 'Le propriétaire a activé [[bookingRules.approve]]. Touchez [[requests.confirm]] ou [[requests.decline]] avant l’heure affichée.',
      },
      {
        q: 'Comment voir tout le monde dans le calendrier ?',
        a: 'Dans la file, touchez [[queue.view.calendar]]. Sur un téléphone, une personne s’affiche à la fois : touchez un nom ou balayez. Le chiffre à côté du nom est le nombre de ses réservations ce jour-là, et les personnes qui en ont viennent d’abord. Une flèche ronde au bord indique qu’il y a d’autres noms. Les flèches à côté de la date changent le jour et gardent la personne.',
      },
      {
        q: 'Que veut dire [[notClosed.heading]] ?',
        a: 'Ce sont des visites des jours passés que personne n’a terminées. Pour une réservation, touchez [[notClosed.bill]], [[queue.actions.noShow]] ou [[queue.actions.cancel]]. Pour une arrivée sans rendez-vous, touchez [[notClosed.bill]] ou [[notClosed.left]]. La facture porte la date du jour et montre aussi le jour de la visite. Le propriétaire et les managers peuvent aussi toucher [[notClosed.noBill]] et écrire un motif, sauf si la visite a un acompte. Elle compte le jour de la visite et ce n’est pas une vente. Le client a payé ? Alors faites toujours la facture, sinon l’argent manquera dans vos ventes et votre caisse. Le rapport mensuel montre au propriétaire combien de visites ont été terminées sans facture, et l’historique montre chaque motif. Saloqo ne clôture jamais une visite et ne compte jamais une absence tout seul.',
      },
      {
        q: 'Mon salon doit annuler. Le client récupère-t-il son acompte ?',
        a: 'Oui, toujours en entier. Touchez le bouton … de la visite, touchez [[queue.actions.cancel]] et choisissez [[queue.whoCancels.salon]]. Rendez ensuite l’argent comme il a été payé. S’il était trop tard pour une annulation gratuite, le propriétaire reçoit une alerte. Si le client annule, vos heures d’annulation gratuite dans les réglages de l’établissement décident. Nous suggérons 24 heures.',
      },
    ],
    searchWords: [
      'calendrier',
      'autre coiffeur dans le calendrier',
      'non clôturées',
      'ancienne réservation encore ouverte',
      'commencé par erreur',
      'arrivee du client',
      'commencer la prestation',
      'terminer la visite',
      'absence',
      'pas venu',
      'lapin',
      'annuler un rendez-vous',
      'annuler un rdv',
      'file',
      'accueil',
      'le salon annule',
      'rendre l’acompte',
    ],
  },
  'online-booking-alerts': {
    title: 'Qui reçoit les alertes de réservation en ligne',
    short:
      'Quand un client réserve, déplace ou annule sur votre page de réservation, les gérants et la réception de l’établissement reçoivent une alerte, ainsi que le membre de l’équipe réservé. Le propriétaire reçoit toutes les alertes de réservation, y compris pour celles faites dans l’app. Chaque personne reçoit une seule alerte, et aucune pour ce qu’elle a fait elle-même.',
    steps: [
      'Vérifiez que chaque personne qui doit recevoir les alertes a son propre accès dans cet établissement.',
      'Pour recevoir aussi les alertes sur cet appareil, touchez [[webPush.card.turnOn]] sur la carte [[webPush.card.title]] dans [[tabs.home]].',
      'Ou ouvrez [[tabs.more]] → [[more.yourAccount]], touchez [[webPush.title]] et activez les alertes.',
      'Touchez la cloche dans [[tabs.home]] pour voir les alertes déjà reçues.',
    ],
    problems: [
      {
        q: 'Comment couper seulement le son ?',
        a: 'Sur iPhone : Réglages → Notifications → Saloqo, puis désactivez Sons. Sur Android : appuyez longuement sur une alerte Saloqo et choisissez Silencieux, ou ouvrez Chrome → Paramètres → Notifications → saloqo.com. La cloche affiche toujours toutes les alertes.',
      },
      {
        q: 'Combien de temps une alerte reste-t-elle, et pourquoi en ai-je reçu deux ?',
        a: 'Une alerte de réservation reste sous la cloche 30 jours, même après la visite. « [[notifications.moved]] » ou « [[status.cancelled]] » indique ce qu’est devenue la réservation. Si un téléphone affiche chaque alerte deux fois, les alertes y sont activées dans deux navigateurs : désactivez-les dans l’un des deux.',
      },
      {
        q: 'Pourquoi mon téléphone n’a pas affiché l’alerte ?',
        a: 'Activez les alertes sur cet appareil dans Plus → [[more.yourAccount]] → [[webPush.title]]. Sur iPhone, les alertes fonctionnent une fois Saloqo ajouté à votre écran d’accueil.',
      },
      {
        q: 'Qui est prévenu des réservations faites dans l’app ?',
        a: 'Le membre de l’équipe réservé et le propriétaire. Un client qui vient sans réservation n’envoie pas d’alerte au propriétaire.',
      },
    ],
    searchWords: [
      'alerte nouvelle reservation',
      'qui est prevenu',
      'message de reservation en ligne',
      'notification',
      'notif',
      'pas recu d’alerte',
      'avertir',
      'sonnerie',
      'succursale',
      'accueil',
    ],
  },
  'booking-notes': {
    title: 'Notes de réservation',
    short:
      'Une réservation peut porter une courte note : vous la tapez en prenant la réservation, et les clients peuvent en laisser une sur votre page de réservation. Le propriétaire peut aussi ajouter une note de rappel à la fin de chaque message de réservation.',
    steps: [
      'Quand vous prenez une réservation ou ajoutez un client sans RDV, tapez la note dans [[queue.notes]] avant de toucher [[queue.book]].',
      'Les clients qui réservent en ligne peuvent écrire une [[booking.fields.notes]] (jusqu’à 300 caractères).',
      'Pour lire une note sur une tablette ou un ordinateur, ouvrez [[tabs.queue]] et touchez la visite : la note s’affiche sous [[queue.notes]].',
      'Pour une note à la fin de chaque message de réservation (par exemple où se garer), le propriétaire ouvre [[tabs.more]] → [[more.rows.settings]] → [[more.rows.branch]], la tape dans [[branch.fields.reminderNote]], puis touche [[common.save]].',
    ],
    problems: [
      {
        q: 'Où est la note du client ?',
        a: 'Elle est gardée avec la réservation. Ouvrez [[tabs.queue]] sur une tablette ou un ordinateur et touchez la visite pour la lire.',
      },
      {
        q: 'Pourquoi je ne peux pas modifier la note de rappel ?',
        a: 'Seul le propriétaire modifie les Paramètres de l’établissement.',
      },
    ],
    searchWords: [
      'demande speciale',
      'message du client',
      'note de rappel',
      'parking',
      'stationnement',
      'commentaire',
      'remarque',
      'consigne',
      'succursale',
    ],
  },
  'home-service-setup': {
    title: 'Configurer le service à domicile : zones et frais',
    short:
      'Activez le service à domicile, placez le repère du salon sur la carte, ajoutez les zones où vous allez avec leurs frais de déplacement, et choisissez les prestations faites à domicile. Les clients peuvent alors réserver une visite chez eux.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.homeService]].',
      'Activez [[homeVisits.setup.on]].',
      'Sous [[homeVisits.setup.place]], touchez l’emplacement du salon sur la carte, puis [[common.save]].',
      'Touchez [[homeVisits.areas.add]]. Donnez un nom, choisissez [[homeVisits.areas.radius]] ou [[homeVisits.areas.drawn]], et saisissez les frais : fixes ou selon la distance.',
      'Si vous voulez, saisissez la [[homeVisits.areas.minOrder]] de cette zone.',
      'Touchez [[homeVisits.setup.servicesRow]] et mettez chaque prestation faite à domicile sur [[homeVisits.places.home]] ou [[homeVisits.places.both]]. Elle peut avoir son propre prix à domicile.',
      'Indiquez les minutes de trajet habituelles, la taxe sur les frais et si les stylistes peuvent encaisser, puis touchez [[common.save]].',
    ],
    problems: [
      {
        q: 'Comment la distance est-elle mesurée ?',
        a: 'À vol d’oiseau, du repère du salon à celui du client, pas par la route.',
      },
      {
        q: 'Deux zones se recoupent. Quels frais s’appliquent ?',
        a: 'Les plus bas.',
      },
      {
        q: 'Pourquoi les clients ne peuvent-ils pas réserver à domicile en ligne ?',
        a: 'La page a besoin de quatre choses : le service à domicile activé, le repère du salon, au moins une zone et au moins une prestation à domicile. L’écran montre ce qui manque.',
      },
      {
        q: 'Un salon de toilettage peut-il utiliser le service à domicile ?',
        a: 'Oui, avec un camion de toilettage ou en voiture. Une visite peut être pour plusieurs animaux d’une famille, et une seule personne s’occupe de tous.',
      },
    ],
    searchWords: [
      'service a domicile',
      'salon mobile',
      'frais de deplacement',
      'zone desservie',
      'visite a domicile',
      'tarif au km',
      'aller chez le client',
      'configurer domicile',
    ],
  },
  'home-booking': {
    title: 'Réserver une visite chez le client',
    short:
      'Faites la réservation comme d’habitude et choisissez À domicile. Les frais de déplacement sont calculés à partir du repère du client sur la carte, ou saisis par vous. Ils ont leur propre ligne sur la note.',
    steps: [
      'Ouvrez [[tabs.queue]], touchez [[queue.new]] puis [[queue.appointment]].',
      'Choisissez [[homeVisits.places.home]] en haut. Seules les prestations faites à domicile s’affichent, à leur prix à domicile.',
      'Choisissez le client. Touchez une adresse enregistrée, ou remplissez-en une nouvelle et placez le repère sur la carte.',
      'Regardez les frais de déplacement. Pour un autre montant, activez [[homeVisits.quote.typeFee]].',
      'Vérifiez les minutes de trajet, puis choisissez les prestations, la personne, le jour et une heure libre.',
      'Touchez [[queue.book]].',
    ],
    problems: [
      {
        q: 'L’adresse est hors de nos zones. Puis-je quand même réserver ?',
        a: 'Oui, la réception le peut : saisissez les frais. Les stylistes et les clients en ligne ne le peuvent pas.',
      },
      {
        q: 'Les frais de déplacement changent-ils ensuite ?',
        a: 'Non, ils restent comme à la réservation. Ils sont recalculés seulement si la réception change l’adresse avant l’arrivée du styliste.',
      },
      {
        q: 'Un client peut-il réserver seul une visite à domicile ?',
        a: 'Oui, sur votre page de réservation, dans vos zones. Elle est confirmée tout de suite.',
      },
    ],
    searchWords: [
      'reserver a domicile',
      'visite chez le client',
      'adresse du client',
      'changer adresse',
      'rendez-vous a domicile',
      'reservation a domicile',
    ],
  },
  'home-visits': {
    title: 'Vos visites à domicile : trajet, En route, paiement',
    short:
      'Visites à domicile montre les visites du jour dans l’ordre, avec l’adresse et la note. Ouvrez l’itinéraire, prévenez le client que vous arrivez, puis marquez l’arrivée et la fin.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.homeVisits]].',
      'Lisez l’adresse et la note. Touchez [[homeVisits.directions.google]] ou [[homeVisits.directions.apple]] pour l’itinéraire.',
      'En partant, touchez [[homeVisits.steps.on_my_way]]. Vous pouvez ensuite envoyer le message prêt sur WhatsApp.',
      'À la porte, touchez [[homeVisits.steps.arrived]].',
      'Si vous pouvez encaisser, touchez [[homeVisits.steps.pay]]. Les frais de déplacement sont déjà sur la note.',
      'Sinon, touchez [[homeVisits.steps.done]] à la fin, et la réception enregistre le paiement.',
    ],
    problems: [
      {
        q: 'Pourquoi n’y a-t-il pas de message après « En route » ?',
        a: 'Le message a besoin du numéro du client. Le propriétaire permet de le voir dans [[tabs.more]] → [[more.rows.settings]] → [[more.rows.controls]].',
      },
      {
        q: 'Pourquoi ne vois-je pas Encaisser ?',
        a: 'Le propriétaire le décide dans Plus → [[more.rows.settings]] → [[more.rows.homeService]]. Cela ne marche que pour vos propres visites.',
      },
      {
        q: 'Pourquoi l’adresse a-t-elle disparu ?',
        a: 'Les stylistes voient seulement les adresses de leurs visites, pendant 30 jours. Une visite annulée n’en montre pas.',
      },
      {
        q: 'Saloqo envoie-t-il le message à ma place ?',
        a: 'Non. WhatsApp s’ouvre avec le texte prêt, et vous l’envoyez.',
      },
    ],
    searchWords: [
      'en route',
      'itineraire client',
      'arrive',
      'visites du jour',
      'encaisser a domicile',
      'position du client',
      'google maps',
    ],
  },
};
