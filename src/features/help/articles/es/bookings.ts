/** Spanish text of the "bookings" help articles (Help A to Z, Part 3): the English articles in ../bookings.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_BOOKINGS: HelpTexts = {
  'booking-page': {
    title: 'Tu página de reservas: actívala y comparte el enlace',
    short:
      'Cada sucursal puede tener su propia página de reservas gratis, donde los clientes ven tus servicios, precios y horas libres, y reservan. El dueño la activa en Ajustes de la sucursal y comparte el enlace. No hay comisión.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.branch]].',
      'Baja hasta [[booking.owner.title]].',
      'Activa [[booking.owner.switch]]. Tu enlace aparece debajo.',
      'Toca [[booking.owner.copy]] (o [[booking.owner.share]] en un teléfono) y pega el enlace en Instagram, WhatsApp o Google.',
      'Toca [[booking.owner.open]] para ver la página como la ven tus clientes.',
      'Para elegir otro enlace, toca [[booking.owner.change]], escríbelo y toca [[booking.owner.saveLink]]. El enlace anterior sigue funcionando.',
      'Si quieres, añade una [[booking.owner.cover]] y tu Instagram en la misma tarjeta.',
    ],
    problems: [
      {
        q: '¿Adónde van las reservas online?',
        a: 'Directo a [[tabs.queue]], marcadas como [[queue.badges.online]]. El equipo recibe un aviso.',
      },
      {
        q: '¿Por qué mi página de reservas no muestra horas libres?',
        a: 'Solo ofrece horas en tus [[branch.fields.openDays]] y, cuando el personal tiene turnos, solo dentro de sus turnos. Revisa ambos en Ajustes de la sucursal y en el horario del personal. [[more.rows.hours]] y las pausas también detienen las reservas.',
      },
      {
        q: '¿Por qué no se guarda mi nuevo enlace?',
        a: 'Un enlace solo puede tener letras, números y guiones (de 3 a 40), y ningún otro salón puede tenerlo ya. Prueba otro.',
      },
    ],
    searchWords: [
      'reserva online',
      'reservas en linea',
      'enlace de reservas',
      'link de reservas',
      'reservar online',
      'agendar online',
      'pagina de citas',
      'compartir enlace',
      'reservas desde la web',
      'clientes reservan solos',
      'turnos online',
      'agenda online',
    ],
  },
  'booking-link-google': {
    title: 'Pon tu enlace de reservas en Google',
    short:
      'Copia el enlace de tu página de reservas en Saloqo y pégalo en el Perfil de Empresa de Google de tu salón como enlace de reservas o de sitio web. Es gratis. Saloqo no está conectado a las reservas propias de Google (Reserve with Google), así que los clientes tocan tu enlace y reservan en tu página de Saloqo.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.branch]].',
      'En [[booking.owner.title]], comprueba que [[booking.owner.switch]] esté activado.',
      'Toca [[booking.owner.copy]].',
      'Abre tu Perfil de Empresa de Google (busca el nombre de tu salón en Google con la sesión iniciada, o usa la app de Perfil de Empresa de Google).',
      'Toca para editar el perfil y busca el enlace de reservas (citas) o el enlace del sitio web.',
      'Pega ahí tu enlace de Saloqo y guárdalo en Google.',
      'Busca tu salón en Google y toca el enlace para comprobar que abre tu página de reservas.',
    ],
    problems: [
      {
        q: '¿Por qué mis horas libres no aparecen dentro de Google?',
        a: 'Saloqo no tiene Reserve with Google. Google muestra tu enlace; el cliente lo toca y elige una hora en tu página de reservas de Saloqo.',
      },
      {
        q: '¿Por qué el enlace todavía no aparece en Google?',
        a: 'Google puede tardar un tiempo en revisar y mostrar un cambio en tu perfil.',
      },
    ],
    searchWords: [
      'Google Maps',
      'Google Business',
      'perfil de empresa',
      'ficha de Google',
      'boton reservar',
      'Reserve with Google',
      'reservas en Google',
      'enlace de citas',
      'mapas',
    ],
  },
  'new-booking': {
    title: 'Haz una reserva',
    short:
      'Las reservas se hacen en Fila: toca Nuevo, elige Cita, luego el cliente, los servicios, el empleado, el día y la hora, y toca Reservar.',
    steps: [
      'Abre [[tabs.queue]] y toca [[queue.new]].',
      'Toca [[queue.appointment]] arriba.',
      'En [[sale.customer]], busca al cliente o agrega uno nuevo.',
      'En [[queue.services]], toca uno o más servicios.',
      'Toca al empleado, o déjalo en Cualquiera.',
      'Elige la [[queue.date]] y una [[queue.time]] libre.',
      'Si el cliente pagó un anticipo, escríbelo en [[queue.deposit]] y elige cómo se pagó.',
      'Toca [[queue.book]]. Luego puedes enviarle la hora al cliente por WhatsApp.',
    ],
    problems: [
      {
        q: '¿Por qué no puedo tocar Reservar?',
        a: 'Una reserva necesita al menos un servicio y una hora libre. Si el empleado está de permiso, elige a otra persona.',
      },
      {
        q: '¿Por qué no hay horas libres?',
        a: 'Ese día no hay horas libres para esos servicios y esa persona. Prueba otro día u otro empleado.',
      },
      {
        q: '¿Por qué un empleado no puede hacer reservas?',
        a: 'Los empleados solo reservan para sí mismos, y solo cuando el dueño lo permite en Más → [[more.rows.controls]].',
      },
    ],
    searchWords: [
      'cita',
      'citas',
      'turno',
      'agendar',
      'agenda',
      'reservar cliente',
      'nueva cita',
      'programar',
      'apartar hora',
      'agregar reserva',
      'reservar para despues',
    ],
  },
  'walk-in': {
    title: 'Agrega un cliente sin cita a la fila',
    short:
      'Cuando un cliente llega sin reserva, agrégalo como sin cita: Fila → Nuevo → Agregar a la fila. Espera en la fila hasta que un empleado empiece.',
    steps: [
      'Abre [[tabs.queue]] y toca [[queue.new]].',
      'Deja elegido [[queue.walkIn]] arriba.',
      'En [[sale.customer]], busca al cliente o escribe un nombre de invitado.',
      'Toca los servicios que quiere (también puedes añadirlos después al cobrar).',
      'Toca al empleado que quiere, o déjalo en Cualquiera.',
      'Toca [[queue.addToQueue]].',
    ],
    problems: [
      {
        q: '¿Cómo veo cuánto tiempo lleva esperando la gente?',
        a: 'Arriba en [[tabs.queue]] se ve cuántos esperan y la espera más larga. Cada fila muestra su propio tiempo de espera.',
      },
      {
        q: '¿Por qué no puedo agregar a alguien con un empleado?',
        a: 'Esa persona está de permiso ahora. Elige a otra.',
      },
    ],
    searchWords: [
      'walk in',
      'sin turno',
      'sin reserva',
      'llega sin cita',
      'lista de espera',
      'cola',
      'poner en cola',
      'cliente de paso',
      'espera',
    ],
  },
  queue: {
    title: 'Usa la fila: empezar, terminar, no se presentó',
    short:
      'Cada visita avanza por la fila: Registrar llegada cuando llega el cliente, Empezar cuando empieza el servicio, Terminar para cobrar. Un cliente que no viene se marca como "No se presentó".',
    steps: [
      'Abre [[tabs.queue]]. Usa [[queue.days.today]], [[queue.days.tomorrow]] o [[queue.days.week]] para elegir el día.',
      'Cuando llega un cliente con reserva, toca [[queue.actions.checkIn]] en su fila.',
      'Cuando empieza el servicio, toca [[queue.actions.start]].',
      'Cuando termina, toca [[queue.actions.complete]]. Se abre el cobro con los servicios y el cliente ya puestos, a los precios que mostraba la reserva.',
      'Si un cliente con reserva no viene, toca el botón … en su fila y luego [[queue.actions.noShow]].',
      'Para cancelar una reserva, toca el botón …, luego [[queue.actions.cancel]], escribe un motivo y toca [[queue.confirmCancel]].',
    ],
    problems: [
      {
        q: 'Marqué "No se presentó" por error. ¿Cómo lo deshago?',
        a: 'El mismo día, toca el botón … en la fila y toca [[queue.actions.undoNoShow]]. Después de ese día se queda así.',
      },
      {
        q: '¿Por qué no puedo marcar "No se presentó" ni cancelar?',
        a: 'Solo el dueño, los gerentes y la recepción pueden marcar "No se presentó" o cancelar una reserva.',
      },
      {
        q: '¿Por qué un precio al cobrar es distinto de mi lista de precios?',
        a: 'Un servicio reservado mantiene el precio que tenía al reservarse, aunque el precio haya cambiado. Los servicios añadidos al cobrar cuestan el precio de hoy.',
      },
      {
        q: '¿Por qué no veo Terminar?',
        a: 'Terminar abre el cobro, así que solo lo ven quienes pueden cobrar. Los empleados solo cobran cuando el dueño lo permite en Más → [[more.rows.controls]].',
      },
    ],
    searchWords: [
      'cola',
      'registrar llegada',
      'empezar servicio',
      'terminar',
      'finalizar visita',
      'no vino',
      'no asistio',
      'ausente',
      'cancelar cita',
      'cancelar reserva',
      'anular turno',
    ],
  },
  'online-booking-alerts': {
    title: 'Quién recibe los avisos de reservas online',
    short:
      'Cuando un cliente reserva, cambia o cancela en tu página de reservas, los gerentes y la recepción de la sucursal reciben un aviso, y también el empleado reservado. El dueño lo recibe solo cuando la sucursal no tiene ningún acceso de gerente ni de recepción. Cada persona recibe un aviso.',
    steps: [
      'Comprueba que todos los que deben recibir avisos tengan su propio acceso en esa sucursal.',
      'Para recibir los avisos también en este dispositivo, toca [[webPush.card.turnOn]] en la tarjeta [[webPush.card.title]] de [[tabs.home]].',
      'O abre [[tabs.more]], toca [[webPush.title]] y activa los avisos.',
      'Toca la campana en [[tabs.home]] para ver los avisos que ya tienes.',
    ],
    problems: [
      {
        q: '¿Por qué yo, el dueño, no recibo avisos de reservas online?',
        a: 'Cuando la sucursal tiene un acceso de gerente o de recepción, ellos reciben los avisos en lugar del dueño. Las nuevas reservas siguen apareciendo en [[tabs.queue]], marcadas como [[queue.badges.online]].',
      },
      {
        q: '¿Por qué mi teléfono no mostró el aviso?',
        a: 'Activa los avisos en ese dispositivo en Más → [[webPush.title]]. En iPhone, los avisos funcionan cuando Saloqo está en tu pantalla de inicio.',
      },
      {
        q: '¿Quién se entera de las reservas hechas en la app?',
        a: 'Una reserva hecha en la app avisa al empleado reservado. Los avisos de reservas online de arriba son solo para las reservas que hacen los propios clientes.',
      },
    ],
    searchWords: [
      'notificacion',
      'alerta',
      'aviso de nueva cita',
      'quien se entera',
      'push',
      'mensaje de reserva',
      'campana',
      'no me llegan avisos',
      'avisos',
    ],
  },
  'booking-notes': {
    title: 'Notas de las reservas',
    short:
      'Una reserva puede llevar una nota corta: la escribes al hacer la reserva, y los clientes pueden dejar una en tu página de reservas. El dueño también puede añadir una nota de recordatorio al final de cada mensaje de reserva.',
    steps: [
      'Cuando hagas una reserva o agregues un cliente sin cita, escribe la nota en [[queue.notes]] antes de tocar [[queue.book]].',
      'Los clientes que reservan online pueden escribir una [[booking.fields.notes]] (hasta 300 letras).',
      'Para leer una nota en una tablet o una computadora, abre [[tabs.queue]] y toca la visita: la nota aparece en [[queue.notes]].',
      'Para una nota al final de cada mensaje de reserva (por ejemplo, dónde estacionarse), el dueño abre [[tabs.more]] → [[more.rows.branch]], la escribe en [[branch.fields.reminderNote]] y toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Dónde está la nota del cliente?',
        a: 'Se guarda con la reserva. Abre [[tabs.queue]] en una tablet o una computadora y toca la visita para leerla.',
      },
      {
        q: '¿Por qué no puedo cambiar la nota del recordatorio?',
        a: 'Solo el dueño cambia Ajustes de la sucursal.',
      },
    ],
    searchWords: [
      'nota',
      'comentario',
      'pedido especial',
      'peticion especial',
      'mensaje del cliente',
      'nota de recordatorio',
      'estacionamiento',
      'aparcamiento',
      'observaciones',
    ],
  },
};
