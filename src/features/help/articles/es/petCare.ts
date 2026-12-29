/** Spanish text of the "petCare" help articles (Release 6B): the English articles in ../petCare.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_PET_CARE: HelpTexts = {
  'bather-groomer': {
    title: 'Asistente de baño y peluquero: dos personas para una mascota',
    short:
      'Una persona puede bañar a la mascota y otra hacerle la peluquería. Cada una tiene su parte del tiempo en el calendario y su parte de la comisión. El cliente sigue viendo una sola hora y un solo precio.',
    steps: [
      'El propietario abre [[tabs.more]] → [[more.rows.services]], toca el servicio, activa [[pets.pair.title]] y escribe la parte del baño en el tiempo y en el precio. Un ejemplo muestra lo que recibe cada uno.',
      'En una cita nueva, elige quién hace cada parte, o toca [[pets.pair.one]]. Si no eliges a nadie, Saloqo escoge a dos personas libres y muestra sus nombres junto a la hora.',
      'Ese día, quien baña toca [[pets.steps.startBath]] y luego [[pets.steps.bathFinished]], y quien hace la peluquería toca [[pets.steps.startGroom]]. Cada toque guarda quién y cuándo.',
      'Al cobrar, revisa los dos nombres. Si nadie estaba elegido para la peluquería, elige a la persona en [[pets.sale.whoGroomed]]; sin eso la venta no se puede guardar.',
      'Si hay propina, elige para quién es: quien hizo la peluquería, quien bañó, o [[pets.tip.split]].',
    ],
    problems: [
      {
        q: '¿Cómo se reparte la comisión?',
        a: 'Según la parte del baño en el precio. En un servicio de 200 con un 40% para el baño, la comisión de quien baña se calcula sobre 80 y la de quien hace la peluquería sobre 120, cada una con su propio porcentaje.',
      },
      {
        q: '¿Puedo cambiar el reparto en una sola venta?',
        a: 'Un encargado o el propietario puede hacerlo al cobrar. El servicio no cambia.',
      },
      {
        q: '¿Se puede cambiar la propina después de la venta?',
        a: 'Sí, un encargado o el propietario: abre la venta y toca [[pets.tip.change]]. No si ya se devolvió o se pagó.',
      },
      {
        q: '¿Puede otra persona hacer la peluquería cuando el baño ya empezó?',
        a: 'Sí, mientras la peluquería no haya empezado. Un encargado o el propietario toca el botón … de la mascota, luego [[pets.pair.change]], y elige a la persona. El baño queda a nombre de quien lo hizo, y el cambio queda en el historial.',
      },
      {
        q: '¿Y si el baño se retrasa?',
        a: 'La cola y el inicio avisan cuando la siguiente cita va a tener que esperar. Nada se mueve solo.',
      },
      {
        q: '¿Van dos personas a casa del cliente?',
        a: 'No. En una visita a domicilio una persona lo hace todo.',
      },
    ],
    searchWords: [
      'asistente de baño',
      'quien baño al perro',
      'dos personas un perro',
      'repartir comision',
      'baño y peluqueria',
      'empezar el baño',
      'baño terminado',
      'repartir propina',
    ],
  },
  'pet-report-card': {
    title: 'Escribe un informe de la visita para el tutor',
    short:
      'Cuando la mascota está lista puedes escribir una nota corta y sugerir la próxima fecha. El tutor recibe un enlace privado en el mensaje de WhatsApp. Es opcional.',
    steps: [
      'Abre [[tabs.queue]] y toca [[pets.steps.ready]] en la mascota.',
      'Escribe la nota en [[pets.card.note]]. Revisa la fecha en [[pets.card.next]], o quítala.',
      'Toca [[pets.card.save]]. Si hay varias mascotas de una familia, cada una tiene su informe.',
      'Envía el mensaje de aviso por WhatsApp. El enlace va dentro, y lo envías tú.',
      'Para cambiarlo después, toca el botón … de la mascota y elige [[pets.card.button]].',
    ],
    problems: [
      {
        q: '¿Qué ve el tutor?',
        a: 'El nombre de la mascota, tu salón, la nota, la próxima fecha y un botón para reservar de nuevo. Ni teléfono, ni precio, ni apellido, y nunca las notas o avisos de tu equipo.',
      },
      {
        q: '¿Cuánto tiempo funciona el enlace?',
        a: '30 días. Si guardas el informe otra vez, tiene 30 días más.',
      },
      {
        q: '¿La próxima fecha crea una cita?',
        a: 'No. Solo es una sugerencia. El tutor reserva en tu página de reservas, o lo haces tú.',
      },
      {
        q: '¿Puedo añadir una foto?',
        a: 'Todavía no. Por ahora el informe es una nota y una fecha.',
      },
    ],
    searchWords: [
      'informe de la visita',
      'nota para el dueño del perro',
      'informe de peluqueria',
      'fecha proxima visita',
      'enlace del informe',
      'como estuvo mi perro',
    ],
  },
  'pets-due': {
    title: 'Mascotas por volver: recuerda a los tutores que vuelvan',
    short:
      'Esta lista muestra las mascotas cuyo tiempo habitual desde la última visita ya pasó y que no tienen cita. Envías cada recordatorio desde tu propio WhatsApp.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.petsDue]], o tócalo en el inicio.',
      'Toca [[pets.due.send]]. WhatsApp se abre con un solo mensaje para todas las mascotas de esa persona, en su idioma. Lo envías tú.',
      'Quedan como recordadas, con tu nombre y el día, y salen de la lista durante dos semanas. [[pets.rebook.undo]] lo deshace. Si llamaste por teléfono, toca [[pets.rebook.mark]].',
      'Si alguien no quiere recordatorios, abre su página y activa [[pets.rebook.no]].',
      'El propietario pone el tiempo habitual en [[more.rows.petSettings]], en [[pets.rebook.usual]]. Una mascota puede tener el suyo en sus datos.',
    ],
    problems: [
      {
        q: '¿Saloqo envía algo por su cuenta?',
        a: 'No. Cada lunes por la mañana los encargados reciben un aviso en la app con cuántas mascotas hay. Tú envías cada mensaje.',
      },
      {
        q: '¿Por qué una mascota no está en la lista?',
        a: 'Tiene una cita, se le recordó en las últimas dos semanas, su propio tiempo es 0, está marcada como [[pets.gone.button]], o su tutor tiene activado [[pets.rebook.no]].',
      },
      {
        q: '¿Qué sucursales veo?',
        a: 'El encargado y la recepción ven su sucursal. El propietario las ve todas y puede elegir una.',
      },
      {
        q: '¿Siguen funcionando los mensajes de las citas con [[pets.rebook.no]]?',
        a: 'Sí. Solo se detienen estos recordatorios.',
      },
    ],
    searchWords: [
      'mascotas por volver',
      'volver a reservar',
      'recordatorio de cita nueva',
      'toca peluqueria',
      'que vuelva el cliente',
      'sin recordatorios',
      'no quiere mensajes',
      'recordar proxima visita',
    ],
  },
  'grooming-van': {
    title: 'Furgoneta de peluquería: visita a las mascotas en casa',
    short:
      'Un salón de mascotas también puede usar el servicio a domicilio. Una visita puede ser para varias mascotas de una familia: una persona las atiende una tras otra y el desplazamiento se cobra una vez.',
    steps: [
      'El propietario lo activa en [[tabs.more]] → [[more.rows.settings]] → [[more.rows.homeService]] y añade las zonas a las que vais.',
      'En cada servicio de mascotas, elige dónde se hace. Cada tamaño puede tener su propio [[pets.prices.homePrice]] y sus [[pets.prices.homeMinutes]].',
      'En una cita nueva elige [[homeVisits.places.home]], y luego las mascotas, la dirección, el día y una hora libre. Los clientes pueden hacer lo mismo en tu página de reservas.',
      'Quien conduce abre [[more.rows.homeVisits]]. [[homeVisits.steps.on_my_way]], [[homeVisits.steps.arrived]] y [[homeVisits.steps.done]] valen para todas las mascotas de la visita.',
      'Para enviar a otra persona, toca [[pets.van.change]] antes de que empiece la visita.',
    ],
    problems: [
      {
        q: '¿Pueden ir dos personas en la furgoneta?',
        a: 'La visita se planifica para una persona. [[pets.pair.title]] funciona solo en el salón.',
      },
      {
        q: 'Un tamaño no tiene precio a domicilio. ¿Qué se cobra?',
        a: 'El precio de ese tamaño en el salón. Si el tamaño no tiene ningún precio, el precio del servicio a domicilio.',
      },
      {
        q: '¿Puedo mover solo una mascota de la visita?',
        a: 'No, las mascotas de una visita se mueven juntas, con un viaje y un solo desplazamiento.',
      },
      {
        q: '¿Está en todos los planes?',
        a: 'El servicio a domicilio es parte de Advanced y Team.',
      },
    ],
    searchWords: [
      'furgoneta peluqueria canina',
      'peluqueria movil',
      'peluqueria a domicilio',
      'bañar perro en casa',
      'cambiar conductor',
      'varias mascotas a domicilio',
      'van',
    ],
  },
  'pet-report': {
    title: 'El informe de mascotas: visitas, tamaños y las que volvieron',
    short:
      'Un mes de tu salón de mascotas: visitas por tipo y tamaño, cuántas mascotas volvieron, cuántas vinieron tras un recordatorio y cuántas vacunas vencen.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.reports]] y toca [[reports.types.pets]] arriba.',
      'Elige el mes. Una visita es una mascota en un día, con cita o con venta en el mostrador.',
      '[[reports.pets.cameBack]] cuenta las mascotas que ya habían venido antes. [[reports.pets.afterReminder]] cuenta las que vinieron en los 30 días siguientes a un recordatorio.',
      'Imprímelo, comparte un PDF o toca [[reports.csv]] para una hoja de cálculo.',
    ],
    problems: [
      { q: '¿Por qué veo un candado?', a: 'El informe de mascotas es parte de Advanced y Team.' },
      {
        q: '¿Qué significa [[reports.pets.noSize]]?',
        a: 'No se guardó el tamaño de esas mascotas, así que sus visitas se cuentan ahí.',
      },
      { q: '¿[[reports.pets.due]] es del mes que elegí?', a: 'No. Es la lista de hoy.' },
    ],
    searchWords: [
      'informe de mascotas',
      'cuantos perros',
      'visitas por tamaño',
      'mascotas que volvieron',
      'estadisticas de mascotas',
      'reporte mascotas',
    ],
  },
};
