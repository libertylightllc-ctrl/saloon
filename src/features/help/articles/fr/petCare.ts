/** French text of the "petCare" help articles (Release 6B): the English articles in ../petCare.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const FR_PET_CARE: HelpTexts = {
  'bather-groomer': {
    title: 'Baigneur et toiletteur : deux personnes pour un animal',
    short:
      'Une personne peut donner le bain et une autre faire le toilettage. Chacune a sa part du temps dans le calendrier et sa part de la commission. Le client voit toujours une seule heure et un seul prix.',
    steps: [
      'Le propriétaire ouvre [[tabs.more]] → [[more.rows.services]], touche la prestation, active [[pets.pair.title]] et tape la part du bain dans le temps et dans le prix. Un exemple montre ce que chacun reçoit.',
      'Dans un nouveau rendez-vous, choisissez qui fait chaque partie, ou touchez [[pets.pair.one]]. Si vous ne choisissez personne, Saloqo prend deux personnes libres et affiche leurs noms avec l’heure.',
      'Le jour même, le baigneur touche [[pets.steps.startBath]] puis [[pets.steps.bathFinished]], et le toiletteur touche [[pets.steps.startGroom]]. Chaque geste enregistre qui et quand.',
      'À l’encaissement, vérifiez les deux noms. Si personne n’était choisi pour le toilettage, indiquez la personne sous [[pets.sale.whoGroomed]] ; sans cela, la vente ne peut pas être enregistrée.',
      'S’il y a un pourboire, choisissez pour qui : le toiletteur, le baigneur, ou [[pets.tip.split]].',
    ],
    problems: [
      {
        q: 'Comment la commission est-elle partagée ?',
        a: 'Selon la part du bain dans le prix. Pour une prestation de 200 avec 40 % pour le bain, la commission du baigneur est calculée sur 80 et celle du toiletteur sur 120, chacune à son propre taux.',
      },
      {
        q: 'Puis-je changer le partage pour une seule vente ?',
        a: 'Un responsable ou le propriétaire peut le faire à l’encaissement. La prestation reste comme elle est.',
      },
      {
        q: 'Peut-on changer le pourboire après la vente ?',
        a: 'Oui, un responsable ou le propriétaire : ouvrez la vente et touchez [[pets.tip.change]]. Plus une fois qu’il a été rendu ou versé.',
      },
      {
        q: 'Une autre personne peut-elle faire le toilettage une fois le bain commencé ?',
        a: 'Oui, tant que le toilettage n’a pas commencé. Un responsable ou le propriétaire touche le bouton … de l’animal, puis [[pets.pair.change]], et choisit la personne. Le bain reste au nom de celui qui l’a fait, et le changement est dans l’historique.',
      },
      {
        q: 'Et si le bain prend du retard ?',
        a: 'La file d’attente et l’accueil vous préviennent quand le rendez-vous suivant devra attendre. Rien n’est déplacé automatiquement.',
      },
      {
        q: 'Deux personnes vont-elles chez le client ?',
        a: 'Non. À domicile, une seule personne fait tout.',
      },
    ],
    searchWords: [
      'baigneur',
      'qui a donné le bain',
      'deux personnes un chien',
      'partager la commission',
      'bain et toilettage',
      'commencer le bain',
      'bain terminé',
      'partager le pourboire',
    ],
  },
  'pet-report-card': {
    title: 'Écrire un bilan de visite pour le maître',
    short:
      'Quand l’animal est prêt, vous pouvez écrire une courte note et conseiller la prochaine date. Le maître reçoit un lien privé dans le message WhatsApp. C’est facultatif.',
    steps: [
      'Ouvrez [[tabs.queue]] et touchez [[pets.steps.ready]] sur l’animal.',
      'Écrivez la note sous [[pets.card.note]]. Vérifiez la date sous [[pets.card.next]], ou retirez-la.',
      'Touchez [[pets.card.save]]. S’il y a plusieurs animaux d’une même famille, chacun a son bilan.',
      'Envoyez le message sur WhatsApp. Le lien est dedans, et c’est vous qui l’envoyez.',
      'Pour le modifier plus tard, touchez le bouton … de l’animal et choisissez [[pets.card.button]].',
    ],
    problems: [
      {
        q: 'Que voit le maître ?',
        a: 'Le nom de l’animal, votre salon, la note, la prochaine date et un bouton pour réserver à nouveau. Ni téléphone, ni prix, ni nom de famille, et jamais les notes ou alertes de votre équipe.',
      },
      {
        q: 'Combien de temps le lien fonctionne-t-il ?',
        a: '30 jours. Enregistrer le bilan à nouveau donne 30 jours de plus.',
      },
      {
        q: 'La prochaine date crée-t-elle un rendez-vous ?',
        a: 'Non. C’est une simple suggestion. Le maître réserve sur votre page de réservation, ou vous le faites.',
      },
      {
        q: 'Puis-je ajouter une photo ?',
        a: 'Pas encore. Pour l’instant, le bilan est une note et une date.',
      },
    ],
    searchWords: [
      'bilan de visite',
      'note pour le maître du chien',
      'compte rendu toilettage',
      'date prochaine visite',
      'lien du bilan',
      'comment était mon chien',
    ],
  },
  'pets-due': {
    title: 'Animaux à revoir : inviter les maîtres à revenir',
    short:
      'Cette liste montre les animaux dont le délai habituel depuis la dernière visite est passé et qui n’ont pas de rendez-vous. Vous envoyez chaque rappel depuis votre propre WhatsApp.',
    steps: [
      'Ouvrez [[tabs.more]] et touchez [[more.rows.petsDue]], ou touchez-le sur l’accueil.',
      'Touchez [[pets.due.send]]. WhatsApp s’ouvre avec un seul message pour tous les animaux de cette personne, dans sa langue. C’est vous qui l’envoyez.',
      'Le rappel est noté avec votre nom et le jour, et ils quittent la liste pour deux semaines. [[pets.rebook.undo]] revient en arrière. Si vous avez téléphoné, touchez [[pets.rebook.mark]].',
      'Si quelqu’un ne veut pas de rappels, ouvrez sa page et activez [[pets.rebook.no]].',
      'Le propriétaire règle le délai habituel dans [[more.rows.petSettings]], sous [[pets.rebook.usual]]. Un animal peut avoir le sien dans sa fiche.',
    ],
    problems: [
      {
        q: 'Saloqo envoie-t-il quelque chose tout seul ?',
        a: 'Non. Chaque lundi matin, les responsables reçoivent une note dans l’application avec le nombre d’animaux à revoir. Vous envoyez chaque message vous-même.',
      },
      {
        q: 'Pourquoi un animal n’est-il pas dans la liste ?',
        a: 'Il a un rendez-vous, il a eu un rappel ces deux dernières semaines, son propre délai est 0, il est marqué [[pets.gone.button]], ou son maître a [[pets.rebook.no]] activé.',
      },
      {
        q: 'Quelles succursales est-ce que je vois ?',
        a: 'Le responsable et l’accueil voient leur succursale. Le propriétaire les voit toutes et peut en choisir une.',
      },
      {
        q: 'Les messages de rendez-vous fonctionnent-ils encore avec [[pets.rebook.no]] ?',
        a: 'Oui. Seuls ces rappels s’arrêtent.',
      },
    ],
    searchWords: [
      'animaux à revoir',
      'reprendre rendez-vous',
      'rappel nouveau rendez-vous',
      'prochain toilettage',
      'faire revenir',
      'sans rappel',
      'refuse les messages',
      'relancer',
    ],
  },
  'grooming-van': {
    title: 'Camion de toilettage : visiter les animaux chez eux',
    short:
      'Un salon de toilettage peut aussi utiliser le service à domicile. Une visite peut être pour plusieurs animaux d’une famille : une personne s’en occupe l’un après l’autre et le déplacement est facturé une seule fois.',
    steps: [
      'Le propriétaire l’active dans [[tabs.more]] → [[more.rows.settings]] → [[more.rows.homeService]] et ajoute les zones où vous allez.',
      'Dans chaque prestation pour animaux, choisissez où elle se fait. Chaque taille peut avoir son propre [[pets.prices.homePrice]] et ses [[pets.prices.homeMinutes]].',
      'Dans un nouveau rendez-vous, choisissez [[homeVisits.places.home]], puis les animaux, l’adresse, le jour et une heure libre. Les clients peuvent faire de même sur votre page de réservation.',
      'La personne qui conduit ouvre [[more.rows.homeVisits]]. [[homeVisits.steps.on_my_way]], [[homeVisits.steps.arrived]] et [[homeVisits.steps.done]] comptent pour tous les animaux de la visite.',
      'Pour envoyer quelqu’un d’autre, touchez [[pets.van.change]] avant le début de la visite.',
    ],
    problems: [
      {
        q: 'Deux personnes peuvent-elles partir avec le camion ?',
        a: 'Une visite est prévue pour une seule personne. [[pets.pair.title]] fonctionne uniquement au salon.',
      },
      {
        q: 'Une taille n’a pas de prix à domicile. Que facture-t-on ?',
        a: 'Le prix de cette taille au salon. Si la taille n’a aucun prix, le prix de la prestation à domicile.',
      },
      {
        q: 'Puis-je déplacer un seul animal de la visite ?',
        a: 'Non, les animaux d’une même visite bougent ensemble, avec un seul trajet et un seul déplacement facturé.',
      },
      {
        q: 'Est-ce dans toutes les formules ?',
        a: 'Le service à domicile fait partie d’Advanced et de Team.',
      },
    ],
    searchWords: [
      'camion de toilettage',
      'toilettage mobile',
      'toilettage a domicile',
      'laver le chien chez le client',
      'changer de conducteur',
      'plusieurs animaux a domicile',
      'van',
    ],
  },
  'pet-report': {
    title: 'Le rapport animaux : visites, tailles et animaux revenus',
    short:
      'Un mois de votre salon de toilettage : visites par type et par taille, combien d’animaux sont revenus, combien sont venus après un rappel et combien de vaccins expirent.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.reports]] et touchez [[reports.types.pets]] en haut.',
      'Choisissez le mois. Une visite, c’est un animal un jour donné, sur rendez-vous ou vendu au comptoir.',
      '[[reports.pets.cameBack]] compte les animaux déjà venus avant. [[reports.pets.afterReminder]] compte ceux qui sont venus dans les 30 jours après un rappel.',
      'Imprimez-le, partagez un PDF ou touchez [[reports.csv]] pour un tableur.',
    ],
    problems: [
      {
        q: 'Pourquoi y a-t-il un cadenas ?',
        a: 'Le rapport animaux fait partie d’Advanced et de Team.',
      },
      {
        q: 'Que veut dire [[reports.pets.noSize]] ?',
        a: 'Aucune taille n’est enregistrée pour ces animaux ; leurs visites sont comptées là.',
      },
      {
        q: '[[reports.pets.due]] concerne-t-il le mois choisi ?',
        a: 'Non. C’est la liste d’aujourd’hui.',
      },
    ],
    searchWords: [
      'rapport animaux',
      'combien de chiens',
      'visites par taille',
      'animaux revenus',
      'statistiques animaux',
      'rapport toilettage',
    ],
  },
};
