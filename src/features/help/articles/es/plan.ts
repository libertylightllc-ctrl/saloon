/** Spanish text of the "plan" help articles (Help A to Z, Part 3): the English articles in ../plan.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_PLAN: HelpTexts = {
  'plan-billing': {
    title: 'Tu plan y cómo pagarlo',
    short:
      'El dueño ve el plan, lo paga y descarga las facturas en Más → Plan y facturación. Cada sucursal tiene un precio mensual que incluye un número de personas que inician sesión.',
    steps: [
      'En la web (www.saloqo.com), abre [[tabs.more]] y toca [[more.rows.plan]].',
      'Revisa tu plan y hasta cuándo dura, en [[plan.name]].',
      'Elige 1, 6 o 12 meses.',
      'Para pagar con tarjeta, toca [[plan.card.action]]. El plan se activa en cuanto se procesa el pago.',
      'Para pagar por transferencia bancaria, envía el dinero con el código de tu salón como referencia y toca [[plan.requestAction]]. El plan se activa cuando llega el pago.',
      'Descarga la factura de cada pago en [[plan.invoices.title]] → [[plan.invoices.download]].',
    ],
    problems: [
      {
        q: '¿Por qué no puedo tocar los botones de pago?',
        a: 'Confirma primero tu correo electrónico: abre el enlace que te enviamos. Si ya pediste un plan, no hay nada que enviar otra vez; se activa cuando llega el pago.',
      },
      {
        q: '¿Cuenta el personal que nunca inicia sesión?',
        a: 'No. Solo cuentan las personas con acceso. El personal sin acceso es gratis.',
      },
    ],
    searchWords: [
      'suscripcion',
      'pagar',
      'precio',
      'cuanto cuesta',
      'factura',
      'facturacion',
      'renovar',
      'codigo piloto',
      'pago',
      'mensualidad',
    ],
  },
  'plan-inactive': {
    title: 'La app dice que el plan no está activo',
    short:
      'Cuando termina el tiempo gratis o el plan no está pagado, no se puede guardar nada nuevo. Todo lo guardado se queda y se puede seguir viendo. Solo el dueño puede activar el plan.',
    steps: [
      'Si no eres el dueño, pídele al dueño que active el plan.',
      'Dueño: abre www.saloqo.com y luego [[tabs.more]] → [[more.rows.plan]].',
      'Elige cuántos meses y paga con tarjeta o por transferencia bancaria.',
      'Si ya pagaste y sigue sin estar activo, abre [[tabs.more]] → [[support.title]] y escríbenos.',
    ],
    problems: [
      {
        q: '¿Se perdieron mis datos?',
        a: 'No. Todo lo que guardaste se queda, y puedes seguir viéndolo. Solo el trabajo nuevo no se puede guardar hasta que el plan esté activo.',
      },
      {
        q: 'Dice [[plan.grace.line]]',
        a: 'Un pago con tarjeta se reclamó ante el banco. El salón sigue abierto hasta esa fecha. El dueño puede pagar otra vez en [[more.rows.plan]].',
      },
    ],
    searchWords: [
      'no puedo guardar',
      'bloqueado',
      'vencido',
      'caducado',
      'prueba terminada',
      'fin de la prueba',
      'tiempo gratis terminado',
      'inactivo',
      'suscripcion vencida',
      'plan vencido',
    ],
  },
  'sign-in-problems': {
    title: 'No puedo iniciar sesión / olvidé mi contraseña',
    short:
      'Los dueños inician sesión con su correo y pueden restablecer la contraseña por correo. El personal inicia sesión con el código del salón y su usuario; el dueño o un gerente le pone una nueva contraseña.',
    steps: [
      'Dueño: en la página de inicio de sesión, toca [[auth.signIn.owner]] y luego [[auth.signIn.forgot]].',
      'Escribe tu correo y toca [[auth.forgot.send]].',
      'Escribe el [[auth.fields.code]], tu [[auth.fields.newPassword]] dos veces, y toca [[auth.forgot.reset]].',
      'Personal: toca [[auth.signIn.staff]] y escribe [[auth.fields.salonCode]], [[auth.fields.username]] y [[auth.fields.password]].',
      'Personal que olvidó su contraseña: pide al dueño o a tu gerente que te ponga una nueva.',
      '¿Ya iniciaste sesión? Cambia tu propia contraseña en [[tabs.more]] → tu nombre → [[profile.password]].',
    ],
    problems: [
      {
        q: 'Dice [[errors.wrong_password]]',
        a: 'Comprueba que elegiste bien [[auth.signIn.owner]] o [[auth.signIn.staff]]. El personal también necesita el código del salón correcto.',
      },
      {
        q: 'Dice [[errors.disabled]]',
        a: 'El dueño desactivó tu acceso o te quitó del personal. Pregúntale al dueño.',
      },
      {
        q: 'Dice [[errors.unknown_salon]]',
        a: 'Confirma el código del salón con el dueño. Puede que el dueño lo haya cambiado; tu usuario y tu contraseña siguen igual.',
      },
    ],
    searchWords: [
      'login',
      'entrar',
      'acceder',
      'olvide la contrasena',
      'olvide mi clave',
      'restablecer contrasena',
      'recuperar contrasena',
      'bloqueado',
      'codigo del salon',
      'no puedo entrar',
    ],
  },
  'delete-account': {
    title: 'Elimina tu salón o tu cuenta',
    short:
      'Solo el dueño puede eliminar la cuenta. Eso cierra el salón: todos los accesos dejan de funcionar, también los de tu equipo. Los registros que exige la ley fiscal se guardan al menos cinco años.',
    steps: [
      'Abre [[tabs.more]].',
      'En [[more.account]], toca [[account.delete.row]].',
      'Lee lo que pasa. Para guardar una copia de tus datos, toca primero [[account.delete.backupFirst]].',
      'Escribe [[account.delete.word]] en la casilla.',
      'Toca [[account.delete.action]].',
    ],
    problems: [
      {
        q: '¿Por qué no veo Eliminar mi cuenta?',
        a: 'Solo el dueño puede eliminar la cuenta. Para que un empleado no pueda iniciar sesión, mira "Un empleado se va".',
      },
      {
        q: '¿Puedo volver a abrir el salón más adelante?',
        a: 'No. Cuando el dueño elimina la cuenta, el salón no se puede volver a abrir.',
      },
    ],
    searchWords: [
      'cerrar cuenta',
      'borrar salon',
      'eliminar salon',
      'quitar cuenta',
      'cancelar',
      'darme de baja',
      'cerrar el negocio',
      'borrar datos',
      'borrar cuenta',
    ],
  },
  help: {
    title: 'Ayuda: el botón "?", buscar en la ayuda y hablar con el equipo',
    short:
      'Cada pantalla tiene un "?" con ayuda para esa pantalla. Puedes buscar en toda la ayuda y, si sigues con dudas, escribir al equipo de Saloqo en Ayuda y soporte.',
    steps: [
      'Toca el "?" arriba en la pantalla. Primero ves la ayuda [[help.forThisScreen]].',
      'Para buscar otra cosa, escribe en [[help.search]].',
      'En un artículo, toca [[help.takeMeThere]] para abrir la pantalla correcta. Si aparece [[help.inYourSalon]], muestra lo que aún falta configurar en tu salón; [[help.checkFix]] lo abre.',
      '¿Sigues con dudas? Toca [[help.askTeam]], o abre [[tabs.more]] → [[support.title]].',
      'Escribe tu pregunta en [[support.message]] y toca [[support.send]]. Nuestro asistente responde al momento, y una persona del equipo interviene cuando hace falta.',
      'También puedes tocar [[support.whatsapp]].',
    ],
    problems: [
      {
        q: '¿Dónde veo la respuesta?',
        a: 'En Más → [[support.title]]. También recibes una notificación por cada respuesta.',
      },
      {
        q: 'Dice que la conversación se cerró',
        a: 'Escribe otra vez y se vuelve a abrir.',
      },
    ],
    searchWords: [
      'soporte',
      'contacto',
      'contactar',
      'pregunta',
      'problema',
      'chat',
      'whatsapp',
      'atencion al cliente',
      'servicio al cliente',
      'ayudame',
    ],
  },
};
