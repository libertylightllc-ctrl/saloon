/** Help articles in Spanish: Booking Rules, Approve First, add-ons, a price by person and the waitlist (Release 7 A-1). */
import type { HelpTexts } from '../../model';

export const ES_RULES: HelpTexts = {
  'booking-rules': {
    title: 'Reglas de reserva: con cuánta antelación se puede reservar online',
    short:
      'El dueño decide hasta cuánto antes de la visita se puede reservar online y con cuántos días de antelación. Las reglas son solo para tu página de reservas: tu equipo siempre puede reservar a cualquier hora.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branch]].',
      'En [[booking.owner.title]], toca [[bookingRules.title]].',
      'Elige [[bookingRules.notice]]. Con 2 horas, un cliente a las 10:00 ve horas desde las 12:00.',
      'Elige [[bookingRules.ahead]], hasta 180 días.',
      'Si quieres, activa [[bookingRules.approve]] o [[bookingRules.waitlist]].',
      'Toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Cómo evito reservas con menos de 2 horas?',
        a: 'Pon [[bookingRules.notice]] en 2 horas. Tu página esconde todas las horas más cercanas.',
      },
      {
        q: '¿Qué pasa si no cambio nada?',
        a: 'Tu página sigue igual: 30 minutos de antelación, y nadie espera una respuesta.',
      },
      {
        q: '¿Las reglas frenan a mi equipo?',
        a: 'No. Recepción, encargados y personal pueden reservar cualquier hora libre.',
      },
      {
        q: '¿Cambian las reservas que ya tengo?',
        a: 'No. Las reglas son solo para reservas online nuevas.',
      },
      { q: '¿Cada sucursal tiene sus reglas?', a: 'Sí. Cambia a la otra sucursal y ponlas allí.' },
    ],
    searchWords: [
      'antelación mínima',
      'reservas de última hora',
      'cuántos días antes',
      'reservar con antelación',
      'menos de 2 horas',
      'límite de reservas',
      'reglas de reserva',
      'reserva tarde',
    ],
  },
  'approve-bookings': {
    title: 'Revisar cada reserva online antes de confirmarla',
    short:
      'Con [[bookingRules.approve]] activado, una reserva online espera hasta que tu equipo la confirma o la rechaza. Mientras tanto la hora queda reservada. Está apagado hasta que el dueño lo active.',
    steps: [
      'El dueño abre [[more.rows.branch]] → [[bookingRules.title]], activa [[bookingRules.approve]] y elige [[bookingRules.answer]].',
      'Cuando alguien reserva, recepción y los encargados reciben un aviso. El cliente ve “[[booking.approval.waiting]]”.',
      'Abre [[tabs.queue]]. Las reservas en espera están arriba, cada una con la hora límite para responder.',
      'Toca [[requests.confirm]] o [[requests.decline]]. Al rechazar puedes escribir un motivo que solo ve tu equipo.',
      'Envía al cliente el mensaje de WhatsApp ya preparado.',
    ],
    problems: [
      {
        q: '¿Y si nadie responde a tiempo?',
        a: 'La hora vuelve a quedar libre, tu equipo recibe un aviso y la página pide al cliente que te llame.',
      },
      {
        q: '¿Cuánto tiempo se guarda la hora?',
        a: '12 horas, o lo que pongas entre 1 y 48. Nunca más allá de una hora antes de la visita.',
      },
      {
        q: '¿Quién puede responder?',
        a: 'El dueño, los encargados y recepción. Un estilista ve la reserva pero no puede responderla.',
      },
      {
        q: '¿También esperan las reservas que hace mi equipo?',
        a: 'No. Solo las de tu página de reservas.',
      },
      {
        q: '¿Saloqo envía el mensaje solo?',
        a: 'No. Abre WhatsApp con el texto listo, y lo envías tú.',
      },
    ],
    searchWords: [
      'aprobar reservas',
      'confirmar reserva',
      'aceptar o rechazar reserva',
      'solicitud de reserva',
      'revisar una reserva antes de confirmarla',
      'rechazar una reserva',
      'reserva pendiente',
      'confirmación manual',
    ],
  },
  'add-ons': {
    title: 'Extras: cobrar más por pelo largo, lavado o tratamiento',
    short:
      'Un servicio puede tener extras, cada uno con su precio y sus minutos. Los clientes los eligen en tu página de reservas y tu equipo puede añadirlos al cobrar.',
    steps: [
      'Abre [[tabs.more]], toca [[more.rows.services]] y luego el servicio.',
      'En [[addOns.title]], toca [[addOns.addGroup]] y ponle un nombre, como Largo del pelo.',
      'Elige [[addOns.pickOne]] o [[addOns.pickAny]]. Activa [[addOns.required]] si el cliente tiene que elegir.',
      'Escribe cada extra con su [[addOns.extraPrice]] y sus [[addOns.extraMinutes]]. Toca [[addOns.addItem]] para más.',
      'Toca [[common.save]]. Tu página muestra el nuevo total y solo las horas con tiempo suficiente.',
      'Al cobrar, toca los extras debajo del servicio. Cada uno es una línea propia en el recibo.',
    ],
    problems: [
      {
        q: '¿Cómo cobro más por el pelo largo?',
        a: 'Haz un grupo llamado Largo del pelo con Corto a 0 y Largo con tu precio extra, y elige [[addOns.pickOne]].',
      },
      {
        q: '¿Un bono o una membresía paga los extras?',
        a: 'No. El servicio está cubierto y el extra se paga como siempre.',
      },
      {
        q: '¿Y si cambio el precio de un extra después?',
        a: 'Las reservas ya hechas mantienen su precio. Los recibos antiguos no cambian nunca.',
      },
      { q: '¿Puedo usar extras con mascotas y visitas a domicilio?', a: 'Sí, funcionan igual.' },
      { q: '¿Puedo devolver solo el extra?', a: 'Sí. Devuelve su importe en la venta.' },
    ],
    searchWords: [
      'extras',
      'pelo largo',
      'cobrar más',
      'precio extra',
      'largo del pelo',
      'servicio adicional',
      'suplemento',
      'opciones de un servicio',
    ],
  },
  'price-by-person': {
    title: 'Un precio o un tiempo distinto para cada persona',
    short:
      'Un estilista sénior puede costar más o tardar más. El dueño pone un precio y unos minutos para cada persona dentro del servicio. Vacío significa el precio habitual.',
    steps: [
      'Abre [[tabs.more]], toca [[more.rows.services]] y luego el servicio.',
      'Baja hasta [[staffPrices.title]].',
      'Junto a la persona, escribe su precio, sus minutos o los dos. Deja vacíos los demás.',
      'Toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Qué ven los clientes en mi página de reservas?',
        a: '“Desde” y el precio más bajo hasta que eligen a una persona; después, su precio y su tiempo exactos.',
      },
      {
        q: '¿Y si eligen a cualquiera?',
        a: 'Tienen el precio y el tiempo habituales. El precio se mantiene, haga quien haga el trabajo.',
      },
      {
        q: '¿Qué precio se usa al cobrar?',
        a: 'El de la persona que elijas para ese servicio. Un precio reservado se queda como se reservó.',
      },
      {
        q: '¿Sirve para servicios de mascotas?',
        a: 'No. Esos usan un precio por tamaño y pelaje.',
      },
      {
        q: '¿Está en todos los planes?',
        a: 'Es parte de Advanced y Team. Si pasas a Starter se quedan los precios guardados, pero no puedes añadir nuevos.',
      },
    ],
    searchWords: [
      'precio estilista sénior',
      'precio distinto por estilista',
      'estilista más caro',
      'precio del barbero',
      'precio por empleado',
      'barbero sénior',
      'precio por persona',
      'más tiempo',
    ],
  },
  waitlist: {
    title: 'La lista de espera: llenar una reserva cancelada',
    short:
      'Cuando un día está lleno, los clientes pueden apuntarse a la lista de espera. Si se cancela o se mueve una reserva y encaja con alguien, tu equipo recibe un aviso y ofrece la hora por WhatsApp.',
    steps: [
      'El dueño abre [[more.rows.branch]] → [[bookingRules.title]] y activa [[bookingRules.waitlist]].',
      'En un día lleno tu página muestra [[booking.waitlist.join]]. El cliente elige una parte del día.',
      'Para apuntar tú a alguien, abre [[tabs.more]] → [[more.rows.waitlist]] y toca [[waitlist.add]].',
      'Cuando se libera una hora recibes un aviso. Tócalo para abrir la lista.',
      'Toca [[waitlist.offer]], elige la hora y envía el mensaje.',
      'Cuando diga que sí, haz la reserva como siempre, o la hace el cliente en tu página.',
    ],
    problems: [
      {
        q: '¿La hora ofrecida queda reservada?',
        a: 'No. Es para quien reserve primero, y el mensaje lo dice.',
      },
      {
        q: 'Una clienta quiere el viernes pero está lleno. ¿Qué hago?',
        a: 'Apúntala a la lista de espera del viernes. Recibes un aviso cuando se libera una hora que encaja.',
      },
      {
        q: '¿Cuánto tiempo sigue alguien en la lista?',
        a: 'Hasta que reserva ese día, lo quitas, se sale o termina el día.',
      },
      {
        q: '¿Quién recibe el aviso?',
        a: 'Recepción y los encargados. El dueño lo recibe cuando no hay nadie más.',
      },
      {
        q: '¿Está en todos los planes?',
        a: 'Es parte de Advanced y Team. Funciona con mascotas, pero no con visitas a domicilio.',
      },
    ],
    searchWords: [
      'lista de espera',
      'día lleno',
      'no quedan horas',
      'todo reservado',
      'viernes lleno',
      'reserva cancelada',
      'llenar un hueco',
      'apuntarse',
      'han cancelado una cita',
    ],
  },
};
