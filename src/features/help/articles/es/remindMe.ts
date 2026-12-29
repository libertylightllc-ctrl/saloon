/** Help articles in Spanish: Send Booking Link and Remind Me (Release 7 B-1). */
import type { HelpTexts } from '../../model';

export const ES_REMIND: HelpTexts = {
  'send-booking-link': {
    title: 'Enviar un enlace de reserva a un cliente por WhatsApp',
    short: 'Elige los servicios y la persona, y WhatsApp se abre con un mensaje listo en el idioma del cliente. El cliente abre tu página de reservas con tu elección hecha y escoge la hora.',
    steps: [
      'Abre [[tabs.customers]] y toca al cliente.',
      'Toca [[customers.selling]] → [[bookLink.title]].',
      'Elige servicios y, si quieres, una persona. También puedes dejar ambos sin elegir.',
      'Toca [[sale.sendWhatsApp]] y envía el mensaje en WhatsApp. O toca [[bookingMessage.copy]].',
    ],
    problems: [
      {
        q: '¿Por qué no hay botón [[bookLink.title]]?',
        a: 'Las reservas online están apagadas en esta sucursal. El dueño las activa en [[more.rows.branch]], en [[booking.owner.title]].',
      },
      {
        q: '¿El enlace muestra el nombre o el número del cliente?',
        a: 'No. Solo lleva tu página de reservas, los servicios y la persona.',
      },
      {
        q: '¿El cliente puede cambiar los servicios?',
        a: 'Sí. Tu elección es solo el comienzo.',
      },
      {
        q: '¿Y si un servicio ya no está en la página?',
        a: 'La página se abre sin él y el cliente elige de nuevo.',
      },
      {
        q: '¿Puedo enviarlo a un cliente bloqueado?',
        a: 'Sí, pero la página le pedirá que te llame.',
      },
      {
        q: '¿Está en todos los planes?',
        a: 'Sí.',
      },
    ],
    searchWords: [
      'mandar enlace al cliente',
      'enviar enlace de reserva',
      'invitar a reservar',
      'enlace por whatsapp',
      'que el cliente reserve online',
    ],
  },
  'customer-reminders': {
    title: 'Recordármelo: tus clientes reciben un recordatorio en su teléfono',
    short: 'El cliente puede tocar [[remind.title]] en la página de su propia reserva. Su teléfono u ordenador muestra un aviso un día y 2 horas antes de la visita. Es gratis y no necesita app ni cuenta.',
    steps: [
      'El cliente reserva online o abre el enlace de reserva que le enviaste.',
      'En la página de su reserva toca [[remind.title]] y permite los avisos.',
      'En un iPhone, primero añade la página a la pantalla de inicio, la abre desde ahí y toca [[remind.title]]. La página muestra los pasos.',
      'Para pararlo, toca [[remind.off]] en la misma página.',
    ],
    problems: [
      {
        q: '¿Cuándo llega?',
        a: 'Un día antes y 2 horas antes. Entre las 21:00 y las 8:00 no suena: ese recordatorio llega a las 21:00 de la noche anterior.',
      },
      {
        q: '¿Y si la visita se mueve o se cancela?',
        a: 'Si se mueve, el recordatorio llega según la hora nueva. Si se cancela, no llega ninguno.',
      },
      {
        q: '¿Qué dice el aviso?',
        a: 'El nombre de tu salón, el día y la hora. No lleva el nombre del cliente ni el servicio, porque otros pueden ver la pantalla.',
      },
      {
        q: '¿Puedo ver quién lo activó?',
        a: 'No. Saloqo guarda la dirección del dispositivo solo para esa reserva y la borra un día después de la visita.',
      },
      {
        q: '¿Envío también mi propio recordatorio?',
        a: 'Sí, si la visita es importante. Un teléfono apagado o con avisos bloqueados puede no mostrarlo.',
      },
      {
        q: '¿Está en todos los planes?',
        a: 'Sí.',
      },
    ],
    searchWords: [
      'olvida su reserva',
      'recordatorio para clientes',
      'aviso antes de la cita',
      'clientes que olvidan la cita',
      'recordatorio automático',
    ],
  },
};
