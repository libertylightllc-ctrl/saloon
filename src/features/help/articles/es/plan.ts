/** Spanish text of the "plan" help articles (Help A to Z, Part 3): the English articles in ../plan.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_PLAN: HelpTexts = {
  'plan-billing': {
    title: 'Tu plan y cómo pagarlo',
    short:
      'El dueño ve el plan, lo paga y descarga las facturas en Más → Ajustes → Plan y facturación. Cada sucursal tiene un precio mensual que incluye un número de personas que inician sesión. No se renueva de forma automática: el dueño recibe un aviso 14 días antes del final, 3 días antes y el último día.',
    steps: [
      'En la web (www.saloqo.com), abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.plan]].',
      'Revisa tu plan y hasta cuándo dura, en [[plan.name]].',
      'Elige tu plan y 3, 6 o 12 meses.',
      'Para pagar con tarjeta, toca [[plan.card.action]]. El plan se activa en cuanto se procesa el pago.',
      'Para pagar por transferencia bancaria, envía el dinero con el código de tu salón como referencia y toca [[plan.requestAction]]. El plan se activa cuando llega el pago.',
      'Descarga la factura de cada pago en [[plan.invoices.title]] → [[plan.invoices.download]].',
    ],
    problems: [
      {
        q: '¿Mi plan se renueva solo?',
        a: 'No. El dueño recibe un recordatorio 14 días antes del final, 3 días antes y el último día, en Inicio y con un aviso. Para seguir, elige de nuevo un plan en [[more.rows.plan]]. Si pagas antes, no pierdes ningún día.',
      },
      {
        q: '¿Puedo elegir un plan durante mi tiempo gratis?',
        a: 'Sí, cuando quieras. No pierdes ningún día gratis: el tiempo pagado empieza el día después de que termine el tiempo gratis.',
      },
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
      'renuevo plan',
      'renovar plan',
      'suscripcion',
      'pagar',
      'precio',
      'cuanto cuesta',
      'factura',
      'facturacion',
      'renovar',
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
      'Dueño: abre www.saloqo.com y luego [[tabs.more]] → [[more.rows.settings]] → [[more.rows.plan]].',
      'Elige un plan y cuántos meses, y paga con tarjeta o por transferencia bancaria.',
      'Si ya pagaste y sigue sin estar activo, abre [[tabs.more]] → [[more.yourAccount]] → [[support.title]] y escríbenos.',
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
      '¿Ya iniciaste sesión? Cambia tu propia contraseña en [[tabs.more]] → [[more.yourAccount]] → tu nombre → [[profile.password]].',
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
      'Abre [[tabs.more]] → [[more.yourAccount]].',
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
      '¿Sigues con dudas? Toca [[help.askTeam]], o abre [[tabs.more]] → [[more.yourAccount]] → [[support.title]].',
      'Escribe tu pregunta en [[support.message]] y toca [[support.send]]. Nuestro asistente responde al momento, y una persona del equipo interviene cuando hace falta.',
      'También puedes tocar [[support.whatsapp]].',
    ],
    problems: [
      {
        q: '¿Dónde veo la respuesta?',
        a: 'En Más → [[more.yourAccount]] → [[support.title]]. También recibes una notificación por cada respuesta.',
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
  'plans-prices': {
    title: 'Starter, Advanced y Team: planes y precios',
    short:
      'Hay tres planes. Cada sucursal paga según cuántas personas inician sesión en ella. Plan y facturación muestra el precio de tu salón antes de pagar.',
    steps: [
      'En la web (www.saloqo.com), abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.plan]].',
      'Elige 3, 6 o 12 meses arriba. Los precios cambian con ello.',
      'Starter cubre hasta 5 personas que inician sesión en una sucursal, y cada persona más suma un precio pequeño. Advanced es para sucursales con hasta 5 personas.',
      'Team es para una sucursal con 6 a 10 personas. Cada persona por encima de 10 suma un precio pequeño.',
      'Toca un plan para ver cuánto pagas ahora y hasta qué día dura.',
    ],
    problems: [
      {
        q: '¿Incluye impuestos?',
        a: 'No. [[plan.taxLine]] Con tarjeta, el impuesto se muestra antes de pagar.',
      },
      {
        q: 'Tengo dos sucursales de distinto tamaño. ¿Cuánto pago?',
        a: 'Todas las sucursales tienen un mismo plan y cada una paga según su gente. En Starter, una sucursal paga un precio pequeño por cada persona por encima de 5. En Team, una más pequeña de hasta 5 personas paga el precio de Advanced.',
      },
      {
        q: 'Ya pagaba antes de estos planes. ¿Cambia mi precio?',
        a: 'No. Conservas tu precio anterior y todas las funciones mientras renueves dentro de los 30 días de cada fecha de fin. También puedes elegir un plan nuevo.',
      },
    ],
    searchWords: ['cuánto cuesta', 'precio', 'planes', 'tarifa', 'cuota', 'qué plan', 'costo'],
  },
  'billing-periods': {
    title: 'Pagar 3, 6 o 12 meses',
    short:
      'Pagas por adelantado 3, 6 o 12 meses. 6 meses cuestan un 10 % menos y 12 meses un 20 % menos. Nada se renueva solo.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.plan]].',
      'Elige [[plan.length.3]], 6 o 12 meses.',
      'Revisa el total y la fecha de fin.',
      'Paga con [[plan.card.action]], o haz una transferencia y toca [[plan.requestAction]].',
    ],
    problems: [
      {
        q: '¿Puedo pagar un solo mes?',
        a: 'No. El periodo más corto es de 3 meses. El precio se muestra por mes para que puedas comparar.',
      },
      {
        q: '¿Volverán a cobrar mi tarjeta?',
        a: 'No. No hay renovación automática. La app te avisa antes de la fecha de fin y eliges de nuevo.',
      },
      {
        q: '¿Y si renuevo antes?',
        a: 'El tiempo nuevo se suma después de tus días pagados; no pierdes nada.',
      },
    ],
    searchWords: [
      'periodo de pago',
      'trimestral',
      'anual',
      'un mes',
      'renovación automática',
      'descuento',
      'renovar',
    ],
  },
  'starter-includes': {
    title: 'Qué incluye el plan Starter',
    short:
      'Starter lleva el día a día: fila, citas, ventas, cierre, clientes, servicios y comisión. Sueldos, inventario, paquetes e informes completos están en Advanced y Team.',
    steps: [
      'En Starter: fila y clientes sin cita, citas y tu página de reservas en línea.',
      'Venta rápida con recibos, gastos, cierre diario e informe de impuestos.',
      'Clientes, servicios y una lista sencilla de productos con nombre y precio.',
      'Comisión de cada persona por día y mes, turnos del personal y [[myPay.title]].',
      'En Advanced y Team: sueldos, asistencia y ausencias, inventario y facturas de proveedores, paquetes, membresías, fidelidad, tarjetas de regalo, servicio a domicilio, precio por persona, lista de espera, reservas de grupo, tiempo libre dentro de un servicio, informe de mascotas, avisos de licencias, registro de limpieza, contabilidad, informes completos y acceso de contador.',
      'Una pantalla que no está en tu plan muestra [[plan.locked.title]] y [[plan.locked.action]].',
    ],
    problems: [
      {
        q: 'Pasé a Starter. ¿Dónde están mis registros antiguos?',
        a: 'Todo lo guardado se conserva y se puede leer. Los clientes pueden usar los paquetes y tarjetas de regalo que compraron, y puedes hacer reembolsos.',
      },
      {
        q: '¿Puedo vender productos en Starter?',
        a: 'Sí. Agrega el nombre y el precio en tu lista de productos y vende en Venta rápida. No se cuenta el inventario.',
      },
    ],
    searchWords: [
      'parte de advanced',
      'función bloqueada',
      'bloqueado',
      'comparar planes',
      'plan básico',
      'límites de starter',
    ],
  },
  'upgrade-plan': {
    title: 'Cambiar a un plan superior o inferior',
    short:
      'Subir de plan empieza hoy y los días sin usar se descuentan del precio. Bajar empieza cuando termina tu tiempo pagado.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.plan]], o toca [[plan.locked.action]] en una pantalla bloqueada.',
      'Elige el plan y 3, 6 o 12 meses.',
      'Lee la línea bajo el precio: muestra lo que se descuenta y la nueva fecha de fin.',
      'Paga con tarjeta, o por transferencia y toca [[plan.requestAction]].',
    ],
    problems: [
      {
        q: 'Necesito una sexta persona en mi sucursal',
        a: 'En Starter, crea el acceso sin más: cada persona por encima de 5 suma un precio pequeño desde tu próximo pago. Advanced permite 5 personas por sucursal, así que pasa primero a Team. El personal sin acceso es gratis.',
      },
      {
        q: '¿Por qué no puedo elegir este plan?',
        a: 'Si una sucursal tiene más de 5 personas, Advanced no sirve: elige Starter o Team. Si ya pagaste un cambio que no ha empezado, espera a que empiece. Si tus días sin usar valen más que el precio nuevo, elige más meses.',
      },
      {
        q: '¿Me devuelven dinero al bajar de plan?',
        a: 'No. Tu plan actual sigue hasta el último día pagado y luego empieza el inferior.',
      },
    ],
    searchWords: [
      'mejorar plan',
      'subir de plan',
      'bajar de plan',
      'cambiar plan',
      'más personal',
      'sexta persona',
    ],
  },
  'price-country': {
    title: 'De qué depende tu precio',
    short: 'Tu precio depende de dónde trabaja tu salón, no de dónde estés al pagar.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.plan]] para ver el precio de tu salón.',
      'El precio final se ve ahí antes de pagar.',
      'Si la app pide un móvil del país de tu salón, escríbelo y toca [[plan.choose.addPhone]].',
    ],
    problems: [
      {
        q: 'El país está mal. ¿Cómo lo cambio?',
        a: 'Antes del primer pago, cámbialo en la app. Después de un pago solo puede cambiarlo el equipo de Saloqo: escríbenos en [[support.title]].',
      },
      {
        q: 'Mi número es de otro país',
        a: 'Cámbialo por un número del país de tu salón, o escríbenos en [[support.title]] y te ayudamos.',
      },
    ],
    searchWords: [
      'precio por país',
      'precio según el país',
      'por qué cambia el precio',
      'número de móvil',
      'precio en mi país',
    ],
  },
};
