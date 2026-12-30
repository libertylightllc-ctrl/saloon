/** Spanish text of the "pets" help articles (Release 6A): the English articles in ../pets.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_PETS: HelpTexts = {
  'pet-records': {
    title: 'Agrega una mascota y sus vacunas',
    short:
      'En un salón de mascotas, la página de cada tutor muestra sus mascotas: nombre, raza, peso, tamaño, pelaje, alergias, avisos y vacunas.',
    steps: [
      'Abre [[tabs.customers]] (en un salón de mascotas se llama [[pets.parents]]) y toca a la persona.',
      'En [[pets.title]], toca [[pets.add]].',
      'Escribe el nombre y la raza, y el peso si lo sabes. En los perros, el tamaño sale del peso; toca otro tamaño para cambiarlo.',
      'Añade el pelaje, las alergias, los avisos y las notas, y toca [[common.save]].',
      'En la ficha de la mascota, toca [[pets.vaccines.title]] y luego [[pets.vaccines.add]]. Elige la vacuna y la fecha hasta la que es válida.',
    ],
    problems: [
      {
        q: '¿Dónde están las visitas anteriores de una mascota?',
        a: 'En su ficha: la fecha del último servicio y un botón que abre todas las visitas, con el día, los servicios y quién los hizo.',
      },
      {
        q: '¿Quién ve los avisos y las notas?',
        a: 'Solo tu equipo. Nunca salen en la página de reservas, en los mensajes ni en los recibos.',
      },
      {
        q: 'Una mascota murió o se mudó. ¿Qué hago?',
        a: 'Toca el lápiz de la mascota y luego [[pets.gone.button]]. Sale de las listas y no recibe recordatorios; sus visitas pasadas se quedan. [[pets.gone.back]] lo deshace.',
      },
      {
        q: '¿Puedo añadir una foto de la mascota o de su cartilla?',
        a: 'Todavía no. Por ahora se guardan el nombre de la vacuna y sus fechas.',
      },
    ],
    searchWords: [
      'agregar mascota',
      'perro nuevo',
      'gato',
      'ficha de mascota',
      'cartilla de vacunas',
      'rabia',
      'raza',
      'peso del perro',
      'alergia mascota',
    ],
  },
  'pet-prices': {
    title: 'Pon precios por tamaño y pelaje',
    short:
      'Un servicio para mascotas puede tener su precio y sus minutos para cada tamaño, y un extra según el pelaje. Las reservas, la página de reservas y Venta usan solas el precio correcto.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.services]] y toca el servicio.',
      'Comprueba que [[pets.prices.forPets]] está activado.',
      'En [[pets.prices.title]], escribe el precio y los minutos de cada tamaño.',
      'Si un pelaje da más trabajo, escribe el extra en [[pets.prices.coatTitle]].',
      'Toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Y si dejo un tamaño vacío?',
        a: 'Ese tamaño cuesta el precio habitual y dura los minutos habituales.',
      },
      {
        q: '¿Cambian las reservas ya hechas?',
        a: 'No. Mantienen el precio con el que se reservaron.',
      },
      {
        q: '¿Puedo vender algo que no es para una mascota?',
        a: 'Sí. Desactiva [[pets.prices.forPets]]: el servicio tiene entonces un solo precio y se vende sin mascota.',
      },
    ],
    searchWords: [
      'precio por tamaño',
      'precio perro grande',
      'perro pequeño',
      'extra por pelaje',
      'lista de precios perros',
      'precio peluquería canina',
    ],
  },
  'pet-settings': {
    title: 'Ajustes de mascotas: tamaños y vacunas obligatorias',
    short:
      'El dueño decide hasta qué peso llega cada tamaño de perro, qué vacunas pides y si se puede registrar la llegada de una mascota sin ellas.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.petSettings]].',
      'Elige kilos o libras y escribe el peso máximo de pequeño, mediano y grande. [[pets.settings.giant]]',
      'En [[pets.settings.requiredDog]] y [[pets.settings.requiredCat]], toca las vacunas que pides o escribe otra.',
      'Si quieres, activa [[pets.settings.block]].',
      'Toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Qué vacunas son obligatorias al principio?',
        a: 'Las habituales: Rabies, DHPP y Bordetella para perros, Rabies y FVRCP para gatos, hasta que guardes tu propia lista. Una mascota sin ellas muestra [[pets.vaccines.missingShort]], aunque no se detenga nada.',
      },
      {
        q: '¿Qué bloquea ese interruptor?',
        a: 'Solo registrar la llegada y empezar, si a la mascota le falta una vacuna obligatoria o está vencida. La reserva y el pago nunca se bloquean.',
      },
      {
        q: '¿Se puede dejar entrar a la mascota igualmente?',
        a: 'Sí. Un gerente o el dueño escribe un motivo, que queda guardado con la visita.',
      },
      {
        q: '¿Cambia el tamaño de las mascotas guardadas si cambio los pesos?',
        a: 'No. Una mascota guardada conserva su tamaño hasta que alguien cambie su peso o su tamaño.',
      },
    ],
    searchWords: [
      'tamaños de perro',
      'límites de peso',
      'vacuna obligatoria',
      'rabia',
      'bloquear llegada',
      'libras',
      'kilos',
    ],
  },
  'pet-booking': {
    title: 'Reserva para una o más mascotas',
    short:
      'En un salón de mascotas la reserva se hace para las mascotas, no solo para la persona. Varias mascotas de una familia van en una reserva, a la vez o una tras otra.',
    steps: [
      'Abre [[tabs.queue]], toca [[queue.new]] y elige [[queue.appointment]].',
      'Elige al [[pets.parent]] y toca las mascotas que vienen.',
      'Revisa el tamaño de cada mascota y elige sus servicios. El precio y el tiempo dependen del tamaño y del pelaje.',
      'Con más de una mascota, elige [[pets.visit.after]] o [[pets.visit.together]].',
      'Elige el día y una hora libre, añade el anticipo si lo pagaron y toca [[queue.book]].',
    ],
    problems: [
      {
        q: '¿Cuántos anticipos paga una familia?',
        a: 'Uno, para todas las mascotas. Se descuenta de la cuenta al pagar.',
      },
      {
        q: '¿Cómo muevo o cancelo todas las mascotas a la vez?',
        a: 'Toca el botón … de una de ellas y elige [[pets.group.move]] o [[pets.group.cancel]]. También puedes mover o cancelar solo una.',
      },
      {
        q: '¿Los clientes pueden reservar varias mascotas en línea?',
        a: 'Sí, hasta 6, en tu página de reservas. Su enlace privado muestra cada mascota y desde ahí pueden elegir las mismas otra vez.',
      },
    ],
    searchWords: [
      'reservar dos perros',
      'varias mascotas',
      'reserva familiar',
      'mascotas juntas',
      'reservar perro',
      'cita peluquería canina',
    ],
  },
  'pet-visit': {
    title: 'La visita de la mascota: llegada, lista, recogida y una sola cuenta',
    short:
      'Cuando llegan las mascotas confirmas su tamaño y ves sus vacunas. Al terminar, avisa al tutor de que está lista, cobra una sola vez por todas y marca la recogida.',
    steps: [
      'Abre [[tabs.queue]] y toca [[queue.actions.checkIn]] en una mascota. Se ven juntas todas las de la familia.',
      'Confirma el tamaño y el pelaje. Si cambia el precio ves el anterior y el nuevo, y puedes mantener el anterior.',
      'Al empezar el trabajo, toca [[queue.actions.start]].',
      'Cuando una mascota esté terminada, toca [[pets.steps.ready]]. Puedes escribir un informe de la visita y luego enviar el mensaje de aviso por WhatsApp.',
      'Toca [[queue.actions.complete]] para cobrar. Todas las mascotas que han llegado van en una cuenta; desactiva [[pets.sale.together]] para cobrar solo una.',
      'Cuando la mascota se vaya, toca [[pets.steps.pickedUp]].',
    ],
    problems: [
      {
        q: '¿Por qué la app pregunta quién atiende a la mascota?',
        a: 'No se eligió a nadie para la visita. La venta y su comisión van a la persona que elijas. En [[queue.actions.start]] puedes elegir después; al cobrar hace falta un nombre.',
      },
      {
        q: 'Dos mascotas de una familia están listas. ¿Toco dos veces?',
        a: 'No. Un toque en [[pets.steps.ready]] o [[pets.steps.pickedUp]] vale para todas las mascotas de la cita que estén en ese punto, con un solo mensaje. Para una sola, toca el botón ….',
      },
      {
        q: '¿Por qué no puedo registrar la llegada de una mascota?',
        a: 'Falta una vacuna obligatoria o está vencida, y el dueño activó [[pets.settings.block]]. Un gerente o el dueño puede dejarla entrar con un motivo.',
      },
      {
        q: 'Toqué «lista» por error.',
        a: 'Toca el botón … de la mascota y elige [[pets.steps.undo.ready]]. [[pets.steps.undo.pickedUp]] funciona igual.',
      },
      {
        q: '¿Tienen que pagar antes de recogerla?',
        a: 'No. Se puede pagar antes o después, como prefieras.',
      },
      {
        q: '¿Qué nombre sale en el recibo?',
        a: 'El del tutor, y cada servicio muestra el nombre de la mascota.',
      },
    ],
    searchWords: [
      'mascota lista',
      'el perro está listo',
      'recogida',
      'llegó la mascota',
      'cambió el tamaño',
      'pagar dos perros',
      'una sola cuenta',
    ],
  },
  'pet-reminders': {
    title: 'Recuerda las vacunas a los tutores',
    short:
      'La lista muestra las mascotas cuyas vacunas vencen este mes o el próximo. Envía a cada tutor un mensaje listo desde tu propio WhatsApp.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.vaccinations]].',
      'Elige [[pets.due.thisMonth]] o [[pets.due.nextMonth]].',
      'Toca [[pets.due.send]] junto a una mascota. WhatsApp se abre con el mensaje listo; lo envías tú.',
      'Cuando traigan la nueva cartilla, abre la mascota y añade la nueva fecha en [[pets.vaccines.title]]. Entonces sale de la lista.',
    ],
    problems: [
      {
        q: '¿Saloqo envía los recordatorios solo?',
        a: 'No. Una vez al mes el dueño y los gerentes reciben un aviso en la app de que hay vacunas por vencer. Cada mensaje lo envías tú.',
      },
      {
        q: '¿Por qué una mascota no está en la lista?',
        a: 'No tiene guardada la fecha de vencimiento, o está marcada como [[pets.gone.button]].',
      },
      {
        q: '¿Cómo sé si ya se avisó a alguien?',
        a: 'La lista muestra la fecha en que se abrió el mensaje.',
      },
    ],
    searchWords: [
      'recordatorio de vacuna',
      'vacuna vencida',
      'vacunas por vencer',
      'recordar por whatsapp',
      'próxima vacuna',
    ],
  },
};
