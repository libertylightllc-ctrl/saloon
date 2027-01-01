/** Spanish text of the "bookings" help articles (Help A to Z, Part 3): the English articles in ../bookings.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_BOOKINGS: HelpTexts = {
  'booking-page': {
    title: 'Tu página de reservas: actívala y comparte el enlace',
    short:
      'Cada sucursal puede tener su propia página de reservas gratis, donde los clientes ven tus servicios, precios y horas libres, y reservan. El dueño la activa en Ajustes de la sucursal y comparte el enlace. No hay comisión.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branch]].',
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
      {
        q: '¿Pueden los clientes reservar una visita en su casa?',
        a: 'Sí, con [[more.rows.homeService]] configurado. La página pregunta entonces salón o domicilio, pide la dirección y el marcador, y muestra la tarifa antes de las horas.',
      },
      {
        q: '¿Cómo reserva un cliente para sus mascotas?',
        a: 'En un salón de mascotas la página pregunta por cada una: nombre, tipo, tamaño y servicios, hasta 6 mascotas. Los precios dependen del tamaño. Las mascotas que ya conoces solo salen con el enlace de reserva propio del cliente.',
      },
      {
        q: '¿Por qué mi página no muestra los días de apertura?',
        a: 'El horario habitual aún no está definido. Abre [[more.rows.branch]] → [[hours.usual.title]]. Hasta entonces se puede reservar de 09:00 a 23:30.',
      },
      {
        q: '¿Puedo decidir hasta cuándo se reserva, o revisar antes cada reserva?',
        a: 'Sí. Toca [[bookingRules.title]] en la misma tarjeta.',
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
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branch]].',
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
      'En [[queue.services]], toca uno o más servicios. Están en grupos y las listas largas tienen un buscador.',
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
        a: 'Los empleados solo reservan para sí mismos, y solo cuando el dueño lo permite en Más → [[more.rows.settings]] → [[more.rows.controls]].',
      },
      {
        q: '¿Cómo reservo en un salón de mascotas?',
        a: 'Eliges al [[pets.parent]] y luego las mascotas que vienen, cada una con sus servicios. Varias mascotas van en una reserva.',
      },
      {
        q: '¿Puedo reservar para un grupo, o la misma visita cada pocas semanas?',
        a: 'Sí. Toca [[groups.title]] para varios invitados. Activa [[repeat.title]] para la misma visita otra vez.',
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
      'Toca los servicios que quiere (también puedes añadirlos después al cobrar). Están en grupos y las listas largas tienen un buscador.',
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
        a: 'El mismo día, toca el botón … en la fila y toca [[queue.actions.undoNoShow]]. Más tarde solo pueden hacerlo el dueño y los gerentes, en la página del cliente o en el calendario, con un motivo. La visita queda entonces en [[notClosed.heading]].',
      },
      {
        q: 'Toqué [[queue.actions.start]] por error. ¿Qué hago?',
        a: 'El dueño o un gerente toca el botón … de esa visita. [[queue.actions.putBack]] la deja como estaba antes de empezar. [[queue.actions.cancelVisit]] la cancela con un motivo y no se puede deshacer. Si la visita tiene un anticipo, primero se deshace el inicio y luego se cancela. Cuando ya hay un recibo, solo queda el reembolso.',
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
        a: 'Terminar abre el cobro, así que solo lo ven quienes pueden cobrar. Los empleados solo cobran cuando el dueño lo permite en Más → [[more.rows.settings]] → [[more.rows.controls]].',
      },
      {
        q: '¿Qué son [[pets.steps.ready]] y [[pets.steps.pickedUp]]?',
        a: 'En un salón de mascotas vienen después de empezar: primero la mascota está lista y puedes avisar al tutor, y luego se va a casa.',
      },
      {
        q: 'Una visita volvió atrás sola después de tocar [[queue.actions.start]]. ¿Por qué?',
        a: 'El cambio se ve al momento, pero no se pudo guardar, por ejemplo sin internet. El mensaje dice por qué. Toca el botón otra vez.',
      },
      {
        q: '¿Por qué algunas reservas dicen [[requests.badge]]?',
        a: 'El dueño activó [[bookingRules.approve]]. Toca [[requests.confirm]] o [[requests.decline]] antes de la hora que se ve.',
      },
      {
        q: '¿Cómo veo a todos en el calendario?',
        a: 'En la cola, toca [[queue.view.calendar]]. En el teléfono se ve una persona a la vez: toca un nombre o desliza. El número junto al nombre son sus reservas de ese día, y quienes tienen reservas van primero. Una flecha redonda en el borde indica que hay más nombres. Las flechas junto a la fecha cambian el día y mantienen a la persona.',
      },
      {
        q: '¿Qué es [[notClosed.heading]]?',
        a: 'Son visitas de días anteriores que nadie terminó. Para una reserva, toca [[notClosed.bill]], [[queue.actions.noShow]] o [[queue.actions.cancel]]. Para alguien que llegó sin cita, toca [[notClosed.bill]] o [[notClosed.left]]. La cuenta lleva la fecha de hoy y muestra también el día de la visita. El dueño y los gerentes también pueden tocar [[notClosed.noBill]] y escribir un motivo, salvo si la visita tiene un anticipo. Cuenta en el día de la visita y no es una venta. ¿El cliente pagó? Entonces haz siempre la cuenta, o el dinero faltará en tus ventas y en la caja. El informe mensual muestra al dueño cuántas visitas se terminaron sin cuenta, y el historial muestra cada motivo. Saloqo nunca cierra una visita ni cuenta una ausencia por su cuenta.',
      },
      {
        q: 'Mi salón tiene que cancelar. ¿Se le devuelve el anticipo al cliente?',
        a: 'Sí, siempre completo. Toca el botón … de la visita, toca [[queue.actions.cancel]] y elige [[queue.whoCancels.salon]]. Luego devuelve el dinero como se pagó. Si ya era tarde para cancelar gratis, el dueño recibe un aviso. Si cancela el cliente, deciden tus horas de cancelación gratis en los ajustes de la sucursal. Sugerimos 24 horas.',
      },
    ],
    searchWords: [
      'calendario',
      'otro estilista en el calendario',
      'sin cerrar',
      'reserva antigua sigue abierta',
      'empecé por error',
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
      'el salón cancela',
      'devolver el anticipo',
    ],
  },
  'online-booking-alerts': {
    title: 'Quién recibe los avisos de reservas online',
    short:
      'Cuando un cliente reserva, cambia o cancela en tu página de reservas, los gerentes y la recepción de la sucursal reciben un aviso, y también el empleado reservado. El dueño recibe todos los avisos de reservas, también de las hechas en la app. Cada persona recibe un aviso, y ninguno por lo que hizo ella misma.',
    steps: [
      'Comprueba que todos los que deben recibir avisos tengan su propio acceso en esa sucursal.',
      'Para recibir los avisos también en este dispositivo, toca [[webPush.card.turnOn]] en la tarjeta [[webPush.card.title]] de [[tabs.home]].',
      'O abre [[tabs.more]] → [[more.yourAccount]], toca [[webPush.title]] y activa los avisos.',
      'Toca la campana en [[tabs.home]] para ver los avisos que ya tienes.',
    ],
    problems: [
      {
        q: '¿Cómo quito solo el sonido?',
        a: 'En iPhone: Ajustes → Notificaciones → Saloqo y desactiva Sonidos. En Android: mantén pulsado un aviso de Saloqo y elige Silencio, o abre Chrome → Configuración → Notificaciones → saloqo.com. La campana sigue mostrando todos los avisos.',
      },
      {
        q: '¿Cuánto tiempo se queda un aviso y por qué recibí dos?',
        a: 'Un aviso de reserva se queda en la campana 30 días, también después de la visita. «[[notifications.moved]]» o «[[status.cancelled]]» muestra qué pasó con la reserva. Si un teléfono muestra cada aviso dos veces, tiene los avisos activados en dos navegadores: desactívalos en uno.',
      },
      {
        q: '¿Por qué mi teléfono no mostró el aviso?',
        a: 'Activa los avisos en ese dispositivo en Más → [[more.yourAccount]] → [[webPush.title]]. En iPhone, los avisos funcionan cuando Saloqo está en tu pantalla de inicio.',
      },
      {
        q: '¿Quién se entera de las reservas hechas en la app?',
        a: 'El empleado reservado y el dueño. Un cliente que llega sin reserva no genera un aviso para el dueño.',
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
      'Para una nota al final de cada mensaje de reserva (por ejemplo, dónde estacionarse), el dueño abre [[tabs.more]] → [[more.rows.settings]] → [[more.rows.branch]], la escribe en [[branch.fields.reminderNote]] y toca [[common.save]].',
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
  'home-service-setup': {
    title: 'Configurar el servicio a domicilio: zonas y tarifa',
    short:
      'Activa el servicio a domicilio, pon el marcador del salón en el mapa, añade las zonas a las que vas con su tarifa de desplazamiento y elige qué servicios haces a domicilio. Así los clientes pueden reservar una visita en su casa.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.homeService]].',
      'Activa [[homeVisits.setup.on]].',
      'En [[homeVisits.setup.place]], toca en el mapa el lugar del salón y luego [[common.save]].',
      'Toca [[homeVisits.areas.add]]. Ponle un nombre, elige [[homeVisits.areas.radius]] o [[homeVisits.areas.drawn]] y escribe la tarifa: fija o por distancia.',
      'Si quieres, escribe el [[homeVisits.areas.minOrder]] de esa zona.',
      'Toca [[homeVisits.setup.servicesRow]] y pon cada servicio que haces a domicilio en [[homeVisits.places.home]] o [[homeVisits.places.both]]. Puede tener su propio precio a domicilio.',
      'Indica los minutos habituales de desplazamiento, el impuesto de la tarifa y si los estilistas pueden cobrar, y toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Cómo se mide la distancia?',
        a: 'En línea recta, del marcador del salón al del cliente, no por carretera.',
      },
      {
        q: 'Dos zonas coinciden. ¿Qué tarifa se usa?',
        a: 'La más baja.',
      },
      {
        q: '¿Por qué los clientes no pueden reservar a domicilio en línea?',
        a: 'La página necesita cuatro cosas: el servicio a domicilio activado, el marcador del salón, al menos una zona y al menos un servicio a domicilio. La pantalla muestra lo que falta.',
      },
      {
        q: '¿Puede un salón de mascotas usar el servicio a domicilio?',
        a: 'Sí, con una furgoneta de peluquería o en coche. Una visita puede ser para varias mascotas de una familia, y una persona las atiende a todas.',
      },
    ],
    searchWords: [
      'servicio a domicilio',
      'salon movil',
      'tarifa de desplazamiento',
      'zona de servicio',
      'visita a domicilio',
      'cobrar por km',
      'ir a casa del cliente',
      'configurar domicilio',
    ],
  },
  'home-booking': {
    title: 'Reservar una visita en casa del cliente',
    short:
      'Haz la reserva como siempre y elige A domicilio. La tarifa de desplazamiento se calcula con el marcador del cliente en el mapa, o la escribes tú. Sale en su propia línea de la cuenta.',
    steps: [
      'Abre [[tabs.queue]], toca [[queue.new]] y luego [[queue.appointment]].',
      'Elige [[homeVisits.places.home]] arriba. Solo salen los servicios que haces a domicilio, con su precio a domicilio.',
      'Elige al cliente. Toca una dirección guardada, o completa una nueva y pon el marcador en el mapa.',
      'Mira la tarifa de desplazamiento. Para usar otro importe, activa [[homeVisits.quote.typeFee]].',
      'Revisa los minutos de desplazamiento y elige los servicios, la persona, el día y una hora libre.',
      'Toca [[queue.book]].',
    ],
    problems: [
      {
        q: 'La dirección está fuera de nuestras zonas. ¿Puedo reservar igual?',
        a: 'Sí, recepción puede: escribe la tarifa. Los estilistas y los clientes en línea no pueden.',
      },
      {
        q: '¿Cambia después la tarifa de desplazamiento?',
        a: 'No, se queda como se reservó. Solo se recalcula si recepción cambia la dirección antes de que llegue el estilista.',
      },
      {
        q: '¿Puede el cliente reservar solo una visita a domicilio?',
        a: 'Sí, en tu página de reservas, dentro de tus zonas. Queda confirmada al momento.',
      },
    ],
    searchWords: [
      'reservar a domicilio',
      'visita en casa',
      'direccion del cliente',
      'cambiar direccion',
      'cita en casa',
      'reserva a domicilio',
    ],
  },
  'home-visits': {
    title: 'Tus visitas a domicilio: ruta, En camino y cobro',
    short:
      'Visitas a domicilio muestra las visitas del día en orden, con la dirección y la nota. Abre la ruta, avisa al cliente de que vas en camino y marca la llegada y el final.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.homeVisits]].',
      'Lee la dirección y la nota. Toca [[homeVisits.directions.google]] o [[homeVisits.directions.apple]] para ver la ruta.',
      'Al salir, toca [[homeVisits.steps.on_my_way]]. Después puedes enviar el mensaje listo por WhatsApp.',
      'En la puerta, toca [[homeVisits.steps.arrived]].',
      'Si puedes cobrar, toca [[homeVisits.steps.pay]]. La tarifa de desplazamiento ya está en la cuenta.',
      'Si no, toca [[homeVisits.steps.done]] al acabar, y recepción registra el cobro.',
    ],
    problems: [
      {
        q: '¿Por qué no aparece el mensaje después de «En camino»?',
        a: 'El mensaje necesita el número del cliente. El dueño permite verlo en [[tabs.more]] → [[more.rows.settings]] → [[more.rows.controls]].',
      },
      {
        q: '¿Por qué no veo Cobrar?',
        a: 'Lo decide el dueño en Más → [[more.rows.settings]] → [[more.rows.homeService]]. Solo funciona en tus propias visitas.',
      },
      {
        q: '¿Por qué ya no está la dirección?',
        a: 'Los estilistas ven solo las direcciones de sus visitas, durante 30 días. Una visita cancelada no muestra ninguna.',
      },
      {
        q: '¿Saloqo envía el mensaje por mí?',
        a: 'No. Abre WhatsApp con el texto listo y tú lo envías.',
      },
    ],
    searchWords: [
      'en camino',
      'como llegar al cliente',
      'he llegado',
      'visitas de hoy',
      'cobrar a domicilio',
      'ubicacion del cliente',
      'google maps',
    ],
  },
};
