/** Help articles in Spanish: Booking Flags and the cancellation policy (Release 7 C-1). */
import type { HelpTexts } from '../../model';

export const ES_FLAGS: HelpTexts = {
  'customer-flags': {
    title: 'Avisos de reserva: pedir un anticipo a un cliente o parar sus reservas online',
    short: 'El dueño o un gerente puede marcar a un cliente que falta a sus reservas. Recepción ve el aviso, pero no el motivo. El aviso se queda hasta que alguien lo quita.',
    steps: [
      'Abre [[tabs.customers]] y toca al cliente.',
      'En [[customers.selling]] → [[flags.title]], toca [[flags.set.deposit]] o [[flags.set.blocked]].',
      'Escribe un motivo corto y guarda.',
      'Para quitarlo, abre otra vez al cliente y toca [[common.remove]].',
    ],
    problems: [
      {
        q: '¿Qué ve un cliente bloqueado?',
        a: 'La página de reservas dice: “[[errors.please_call]]” Nunca dice que está bloqueado. Quien ya tiene demasiadas reservas próximas ve lo mismo.',
      },
      {
        q: '¿Mi equipo puede reservar a un cliente bloqueado?',
        a: 'Sí. El aviso es solo para tu página de reservas. Las reservas ya hechas también se quedan.',
      },
      {
        q: '¿Quién ve el motivo?',
        a: 'Solo el dueño y los gerentes. Escribe solo hechos, porque el cliente puede pedir leer lo que guardas.',
      },
      {
        q: '¿Qué hace [[flags.deposit]]?',
        a: 'Tu equipo ve una nota al reservar para este cliente, y así cobra antes un anticipo. Tu página de reservas no pide anticipo.',
      },
      {
        q: '¿Por qué no funciona un bloqueo?',
        a: 'El cliente necesita un número de teléfono válido en su página. La página de reservas solo conoce el número que se escribe, así que otro número no queda bloqueado.',
      },
      {
        q: '¿El aviso termina solo?',
        a: 'No. La página del cliente muestra desde cuándo está, para que tú decidas.',
      },
      {
        q: '¿Está en todos los planes?',
        a: 'Sí.',
      },
    ],
    searchWords: [
      'bloquear un cliente',
      'lista negra',
      'cliente que no viene',
      'faltas repetidas',
      'impedir reservas online',
      'pedir anticipo',
      'desbloquear cliente',
    ],
  },
  'cancellation-policy': {
    title: 'Política de cancelación: los clientes aceptan tu texto antes de reservar online',
    short: 'Escribe tu propia política de cancelación. En tu página de reservas el cliente la lee y marca una casilla antes de reservar. La reserva guarda el texto de ese día y la hora en que se aceptó.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branch]].',
      'En [[booking.owner.title]], toca [[bookingRules.title]].',
      'Activa [[policy.title]].',
      'Elige un idioma y escribe tu texto. Haz lo mismo con otros idiomas si quieres.',
      'Toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Dónde veo que un cliente aceptó?',
        a: 'Abre la reserva en la fila. En [[policy.title]] ves cuándo la aceptó y el texto.',
      },
      {
        q: '¿Y si cambio el texto después?',
        a: 'Las reservas nuevas usan el texto nuevo. Las ya hechas conservan el suyo.',
      },
      {
        q: '¿Y las reservas que hace mi equipo?',
        a: 'También guardan la política, pero sin casilla, porque el cliente no la marcó.',
      },
      {
        q: '¿Qué ve un cliente en otro idioma?',
        a: 'Tu texto en su idioma, si lo escribiste. Si no, el inglés o el primer idioma que escribiste.',
      },
      {
        q: '¿Saloqo revisa mi política o cobra a mis clientes?',
        a: 'No. El texto es tuyo y Saloqo nunca cobra a tus clientes. Pregunta a un asesor local si no sabes qué puedes pedir.',
      },
      {
        q: '¿Está en todos los planes?',
        a: 'Sí. Está apagada hasta que el dueño la activa.',
      },
    ],
    searchWords: [
      'términos y condiciones',
      'cancelación tardía',
      'reglas de cancelación',
      'el cliente acepta',
      'casilla',
      'sin devolución',
      'política en la página de reservas',
    ],
  },
};
