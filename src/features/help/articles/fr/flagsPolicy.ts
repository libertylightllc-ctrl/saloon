/** Help articles in French: Booking Flags and the cancellation policy (Release 7 C-1). */
import type { HelpTexts } from '../../model';

export const FR_FLAGS: HelpTexts = {
  'customer-flags': {
    title: 'Signalements : demander un acompte à un client ou bloquer ses réservations en ligne',
    short: 'Le propriétaire ou un gérant peut signaler un client qui manque ses réservations. La réception voit le signalement, mais pas le motif. Il reste jusqu’à ce que quelqu’un le retire.',
    steps: [
      'Ouvrez [[tabs.customers]] et touchez le client.',
      'Sous [[customers.selling]] → [[flags.title]], touchez [[flags.set.deposit]] ou [[flags.set.blocked]].',
      'Écrivez un motif court et enregistrez.',
      'Pour le retirer, ouvrez de nouveau le client et touchez [[common.remove]].',
    ],
    problems: [
      {
        q: 'Que voit un client bloqué ?',
        a: 'La page de réservation dit : “[[errors.please_call]]” Elle ne dit jamais qu’il est bloqué. Une personne qui a déjà trop de réservations à venir voit la même phrase.',
      },
      {
        q: 'Mon équipe peut-elle encore réserver pour un client bloqué ?',
        a: 'Oui. Le signalement ne concerne que votre page de réservation. Les réservations déjà faites restent aussi.',
      },
      {
        q: 'Qui voit le motif ?',
        a: 'Seuls le propriétaire et les gérants. N’écrivez que des faits, car le client peut demander à lire ce que vous gardez sur lui.',
      },
      {
        q: 'Que fait [[flags.deposit]] ?',
        a: 'Votre équipe voit une note quand elle réserve pour ce client, et prend donc un acompte d’abord. Votre page de réservation ne demande pas d’acompte.',
      },
      {
        q: 'Pourquoi un blocage ne marche-t-il pas ?',
        a: 'Il faut un numéro de téléphone valide sur la page du client. La page de réservation ne connaît que le numéro saisi : un autre numéro n’est donc pas bloqué.',
      },
      {
        q: 'Un signalement se termine-t-il tout seul ?',
        a: 'Non. La page du client montre depuis quand il est là, pour que vous décidiez.',
      },
      {
        q: 'Est-ce dans toutes les formules ?',
        a: 'Oui.',
      },
    ],
    searchWords: [
      'bloquer un client',
      'liste noire',
      'client souvent absent',
      'absences répétées',
      'empêcher de réserver en ligne',
      'demander un acompte',
      'débloquer un client',
    ],
  },
  'cancellation-policy': {
    title: 'Politique d’annulation : vos clients acceptent votre texte avant de réserver en ligne',
    short: 'Écrivez votre propre politique d’annulation. Sur votre page de réservation, le client la lit et coche une case avant de réserver. La réservation garde le texte de ce jour-là et l’heure de l’accord.',
    steps: [
      'Ouvrez [[tabs.more]] → [[more.rows.settings]] et touchez [[more.rows.branch]].',
      'Sous [[booking.owner.title]], touchez [[bookingRules.title]].',
      'Activez [[policy.title]].',
      'Choisissez une langue et écrivez votre texte. Faites de même pour d’autres langues si vous voulez.',
      'Touchez [[common.save]].',
    ],
    problems: [
      {
        q: 'Où voir qu’un client a accepté ?',
        a: 'Ouvrez la réservation dans la file. Sous [[policy.title]], vous voyez quand il l’a acceptée, et le texte.',
      },
      {
        q: 'Et si je change le texte plus tard ?',
        a: 'Les nouvelles réservations utilisent le nouveau texte. Celles déjà faites gardent le leur.',
      },
      {
        q: 'Et les réservations faites par mon équipe ?',
        a: 'Elles gardent aussi la politique, mais sans case cochée, car le client ne l’a pas cochée.',
      },
      {
        q: 'Que voit un client dans une autre langue ?',
        a: 'Votre texte dans sa langue, si vous l’avez écrit. Sinon l’anglais, ou la première langue écrite.',
      },
      {
        q: 'Saloqo vérifie-t-il ma politique ou fait-il payer mes clients ?',
        a: 'Non. Le texte est le vôtre, et Saloqo ne fait jamais payer vos clients. Demandez à un conseiller local si vous n’êtes pas sûr de ce que vous pouvez demander.',
      },
      {
        q: 'Est-ce dans toutes les formules ?',
        a: 'Oui. Elle est désactivée jusqu’à ce que le propriétaire l’active.',
      },
    ],
    searchWords: [
      'conditions générales',
      'annulation tardive',
      'règles d’annulation',
      'le client accepte',
      'case à cocher',
      'sans remboursement',
      'politique sur la page de réservation',
    ],
  },
};
