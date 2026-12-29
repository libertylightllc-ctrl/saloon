/** Spanish text of the "start" help articles (Help A to Z, Part 3): the English articles in ../start.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_START: HelpTexts = {
  'getting-started': {
    title: 'Primeros pasos: tu primer día con Saloqo',
    short:
      'Crea tu cuenta de dueño y responde las cinco preguntas de configuración. Después, la tarjeta [[home.setup.title]] en Inicio te guía por 11 pasos, uno a uno, y marca un paso solo cuando está hecho de verdad.',
    steps: [
      'En la página de inicio de sesión, toca [[auth.signIn.createAccount]] y crea tu cuenta de dueño.',
      'Responde los cinco pasos de configuración: [[setup.steps.mode.title]], [[setup.steps.business.title]], [[setup.steps.country.title]], [[setup.steps.branch.title]] y [[setup.steps.tax.title]]. Luego toca [[setup.create]].',
      'Abre [[tabs.home]]. La tarjeta [[home.setup.title]] muestra cuántos de los 11 pasos están hechos y cuál sigue.',
      'Toca [[home.setup.action]]. Abre la pantalla del siguiente paso.',
      'Los 11 pasos: agrega los datos de tu salón (dirección, teléfono y días de apertura), revisa tus servicios, agrega a tu personal, confirma los ajustes de impuestos, define el efectivo inicial, cuenta tu inventario inicial, agrega tus proveedores, activa las reservas en línea, agrega tu enlace de reseñas de Google, haz tu primera venta y cierra tu primer día.',
      'Después de los 11 pasos, la tarjeta sugiere dos más que valen la pena: [[home.setup.steps.prepaid]] y [[home.setup.steps.loyalty]]. Toca [[home.setup.notNow]] para ocultarla 7 días.',
    ],
    problems: [
      {
        q: '¿Por qué no veo [[home.setup.title]]?',
        a: 'Solo el dueño la ve, para la sucursal abierta ahora, y desaparece cuando todos los pasos están hechos. [[home.setup.notNow]] la oculta 7 días en este dispositivo cuando solo quedan los pasos nuevos o los dos extra.',
      },
      {
        q: '¿Por qué sigue diciendo [[home.setup.steps.services]]?',
        a: 'Este paso se completa cuando has revisado tus servicios: cambia, agrega o elimina uno en Más → [[more.rows.services]]. Al menos un servicio debe estar a la venta.',
      },
      {
        q: '¿Por qué un paso que hice no está marcado?',
        a: 'Cada paso se comprueba en tu salón, así que se marca solo cuando está hecho de verdad. Los datos del salón necesitan dirección, teléfono y días de apertura. Los servicios necesitan un precio mayor que 0. El paso del personal cuenta al personal de esta sucursal, con o sin acceso. El primer día cuenta cuando se envía un cierre, no un borrador.',
      },
      {
        q: '¿Por qué todavía no puedo guardar ventas ni citas?',
        a: 'Cuando termina el tiempo gratis del salón, no se puede guardar nada nuevo hasta que el plan esté activo. El dueño abre Más → [[more.rows.settings]] → [[more.rows.plan]].',
      },
    ],
    searchWords: [
      'configurar',
      'configuracion',
      'empezar',
      'comenzar',
      'primera vez',
      'nuevo salon',
      'nueva peluqueria',
      'barberia nueva',
      'como empiezo',
      'registro',
      'crear cuenta',
      'stock inicial',
    ],
  },
  'salon-details': {
    title: 'Cambia el nombre, el logotipo y los datos de contacto del salón',
    short:
      'El nombre del salón está en Tu perfil. El nombre de la sucursal, la dirección, el teléfono y el logotipo están en Ajustes de la sucursal, para la sucursal que tienes abierta.',
    steps: [
      'Para cambiar el nombre del salón: abre [[tabs.more]] → [[more.yourAccount]] y toca tu nombre arriba. En [[profile.salon]], escribe el nuevo [[profile.salonName]] y toca [[profile.save]].',
      'Para cambiar los datos de la sucursal: abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branch]].',
      'En [[branch.details]], cambia [[branch.fields.name]], [[branch.fields.address]] o [[branch.fields.phone]].',
      'Para el logotipo: en [[branch.seller.title]], toca [[branch.logo.add]] (o [[branch.logo.change]]) y elige una imagen. El logotipo se guarda solo.',
      'En el mismo lugar puedes añadir tu [[branch.seller.legalName]] y tu [[branch.seller.licenceNumber]]. Se imprimen en los recibos.',
      'Toca [[common.save]] abajo.',
    ],
    problems: [
      {
        q: '¿Por qué no veo Ajustes de la sucursal?',
        a: 'Solo el dueño puede cambiar los datos del salón y de la sucursal.',
      },
      {
        q: '¿Por qué no cambiaron los datos de mi otra sucursal?',
        a: 'Ajustes de la sucursal cambia solo la sucursal que tienes abierta. Abre la otra en Más → [[more.rows.settings]] → [[more.rows.branches]] → [[branches.open]] y luego cámbiala.',
      },
      {
        q: '¿Por qué no se guarda mi número de teléfono?',
        a: 'Usa el número completo. Si sigue sin aceptarse, empieza con + y el código del país.',
      },
    ],
    searchWords: [
      'renombrar salon',
      'nombre del negocio',
      'nombre de la peluqueria',
      'direccion',
      'telefono',
      'numero de telefono',
      'logo',
      'foto del salon',
      'numero de licencia',
      'razon social',
      'datos del negocio',
    ],
  },
  branches: {
    title: 'Añade una sucursal o cambia sus datos',
    short:
      'Añade una sucursal en Más → Ajustes → Sucursales. Para cambiar una sucursal, ábrela ahí primero; luego Ajustes de la sucursal cambia esa sucursal.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branches]].',
      'Toca [[branches.new]].',
      'Escribe [[branches.name]], [[branch.fields.address]] y [[branch.fields.phone]], y elige el [[branch.mode]].',
      'Toca [[branches.add]]. La nueva sucursal empieza con los mismos ajustes de impuestos, recibos y días de apertura que tu primera sucursal.',
      'Para trabajar en una sucursal, toca [[branches.open]] a su lado. Toda la app muestra ahora esa sucursal.',
      'Para cambiar sus datos, abre [[tabs.more]] → [[more.rows.settings]] → [[more.rows.branch]] y toca [[common.save]] al terminar.',
    ],
    problems: [
      {
        q: '¿Por qué no puedo añadir una sucursal?',
        a: 'Solo el dueño añade sucursales. Cada sucursal necesita su propio nombre, y un salón puede tener hasta 20 sucursales.',
      },
      {
        q: '¿Una sucursal nueva cuesta más?',
        a: 'Cuando los planes están activos, cada sucursal suma su propio precio mensual desde tu próximo pago. La app muestra el precio antes de añadirla. No se cobra nada en ese momento.',
      },
      {
        q: '¿Por qué mi personal no está en la nueva sucursal?',
        a: 'Los accesos se quedan en la sucursal donde se crearon. Abre la nueva sucursal y luego agrega su personal en Más → [[more.rows.staff]].',
      },
    ],
    searchWords: [
      'nueva sucursal',
      'segundo local',
      'otro local',
      'otra tienda',
      'otra ubicacion',
      'cambiar de sucursal',
      'abrir sucursal',
      'varias sucursales',
      'sede',
      'filial',
    ],
  },
  'opening-hours': {
    title: 'Fija los días y horarios de apertura',
    short:
      'El dueño elige los días en que abre la sucursal. Los turnos de cada empleado deciden qué horas se pueden reservar, dentro del horario habitual de la sucursal si lo pones.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branch]] (solo el dueño).',
      'En [[branch.fields.openDays]], toca un día para activarlo o desactivarlo. Luego toca [[common.save]].',
      'Para los horarios, abre [[tabs.more]] → [[more.rows.staff]] y toca a un empleado.',
      'Junto a [[staff.roster]], toca [[staff.editRoster]].',
      'Para cada día que trabaja, pon [[staff.from]] y [[staff.to]] en formato de 24 horas, como 09:00 y 18:30. Deja vacíos sus días libres.',
      'Toca [[staff.saveRoster]]. Haz lo mismo con cada empleado.',
    ],
    problems: [
      {
        q: '¿Puedo poner hora de apertura y de cierre para toda la sucursal?',
        a: 'Sí. La configuración lo pide una vez para todos los días de apertura. Después, el dueño abre [[more.rows.branch]] → [[hours.usual.title]] para cambiar cada día. La cola, el calendario y la página de reservas lo siguen. Hasta que se definan, la página de reservas no muestra [[booking.everyDay]].',
      },
      {
        q: '¿Por qué no puedo cambiar los días de apertura?',
        a: 'Solo el dueño puede. Un gerente puede cambiar los turnos del personal.',
      },
      {
        q: '¿Por qué alguien aparece con retraso?',
        a: 'Registrar la entrada después del inicio del turno (10 minutos por defecto) cuenta como retraso. Quien no tiene turnos nunca aparece con retraso.',
      },
    ],
    searchWords: [
      'horario de apertura',
      'horas de trabajo',
      'horario',
      'dia cerrado',
      'cerrado',
      'festivo',
      'feriado',
      'turnos',
      'jornada',
      'horario semanal',
      'dias libres',
    ],
  },
  'special-hours': {
    title: 'Cierra por festivo o pon el horario de Ramadán',
    short:
      'Los horarios especiales cambian tu apertura solo en algunas fechas: un día cerrado, un festivo u otras horas, como en Ramadán. Los clientes no pueden reservar fuera de ellas, y el horario normal vuelve solo.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.hours]].',
      'Toca [[hours.add]]. Para un festivo, toca [[hours.holidays.title]]. Para todo el mes de Ramadán, toca [[hours.ramadan.title]].',
      'Elige [[hours.kind.closed]] o [[hours.kind.open]], y luego [[hours.fields.from]] y [[hours.fields.to]].',
      'Con otras horas, pon [[hours.from]] y [[hours.to]]. Una noche puede pasar de medianoche, hasta las 6 de la mañana. En [[hours.staff.title]] puedes dar a una persona otras horas o el día libre.',
      'Toca [[common.save]]. Las reservas que ya no encajan aparecen en [[hours.bookings.title]]. Mueve o cancela cada una y avisa al cliente. Nada se cancela solo.',
      'Toca [[hours.share.title]] para enviar el horario por WhatsApp o guardar una imagen. Cámbialo tú también en Google.',
    ],
    problems: [
      {
        q: '¿Por qué no puedo añadir horarios especiales?',
        a: 'Solo pueden el dueño y los gerentes. Los demás pueden verlos.',
      },
      {
        q: '¿Qué ven los clientes?',
        a: 'Tu página de reservas muestra el horario desde 14 días antes hasta el último día, y no ofrece las horas cerradas.',
      },
      {
        q: '¿Quién trabaja esos días?',
        a: 'Quien trabaja normalmente ese día de la semana trabaja el horario especial. Quien tiene el día libre sigue libre. Un día cerrado nunca cambia un sueldo.',
      },
      {
        q: '¿Puedo atender a alguien un día cerrado?',
        a: 'Sí. Solo se detienen las reservas. Los clientes sin cita y las ventas siguen funcionando.',
      },
    ],
    searchWords: [
      'festivo',
      'feriado',
      'navidad',
      'año nuevo',
      'ramadan',
      'cerrar el salon',
      'dia cerrado',
      'cerrado por vacaciones',
      'horario distinto',
    ],
  },
  breaks: {
    title: 'Añade una pausa de rezo, almuerzo o tarde',
    short:
      'Una pausa detiene las reservas a la misma hora los días que elijas, para toda la sucursal o para una persona. No hay pausas hasta que añades una.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.hours]] y toca [[hours.tabs.breaks]].',
      'Toca [[hours.breaks.add]] y elige la pausa, por ejemplo [[hours.breaks.names.friday_prayer]] o [[hours.breaks.names.lunch]].',
      'Revisa [[hours.breaks.days]], [[hours.from]] y [[hours.to]]. En [[hours.breaks.who]], elige [[hours.breaks.everyone]] o una persona.',
      'Toca [[common.save]]. La pausa sale en gris en el calendario, y durante ella la cola dice cuándo vuelven todos.',
    ],
    problems: [
      {
        q: '¿Puede venir alguien sin cita durante una pausa?',
        a: 'Sí. Una pausa solo detiene las reservas. Puedes añadir un cliente sin cita y hacer una venta.',
      },
      {
        q: '¿Cómo cambio o quito una pausa?',
        a: 'Toca la pausa en la lista y cámbiala, o toca [[hours.breaks.remove]]. Los días pasados quedan como estaban.',
      },
    ],
    searchWords: [
      'hora de comer',
      'almuerzo',
      'siesta',
      'descanso',
      'bloquear horas',
      'rezo del viernes',
      'oracion',
      'parar reservas',
    ],
  },
  'day-end': {
    title: 'Abierto pasada la medianoche: cuándo termina el día',
    short:
      'El día termina a medianoche. Si trabajas hasta más tarde, haz que termine hasta las 6 de la mañana: las ventas de madrugada cuentan en la misma noche, también en el cierre y los informes. Aquí también pones el horario habitual y la zona horaria de la sucursal.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] → [[more.rows.branch]] y toca [[hours.usual.title]] (solo el dueño).',
      'En [[hours.usual.day]], elige la hora y toca [[common.save]]. La app dice desde qué día cuenta.',
      'Para una sucursal en otra zona horaria, activa [[hours.usual.ownZone]], busca la ciudad y toca [[common.save]].',
      'Para un horario fijo, activa un día en [[hours.usual.week]], pon [[hours.from]] y [[hours.to]] y toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Cambian las ventas y los informes antiguos?',
        a: 'No. Los días ya terminados nunca se mueven.',
      },
      {
        q: '¿Y si cierro más tarde solo en Ramadán?',
        a: 'Deja esto en [[hours.dayEnd.midnight]]. En [[more.rows.hours]] el día puede terminar más tarde solo en esas fechas.',
      },
      {
        q: '¿Tengo que poner un horario habitual?',
        a: 'No. Sin él, las reservas siguen los turnos. Con él, solo se aceptan reservas dentro de ese horario.',
      },
    ],
    searchWords: [
      'despues de medianoche',
      'madrugada',
      'hasta tarde',
      'hora de cierre',
      'hora de apertura',
      'zona horaria',
      'fin del dia',
      'ventas de noche',
    ],
  },
  'salon-type': {
    title: 'Elige el tipo de salón (y lo que cambia)',
    short:
      'El tipo de salón cambia el aspecto de la app y sus palabras, para todos en esa sucursal. Por ejemplo, al personal se le llama Barbero, Estilista o Terapeuta.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branch]].',
      'En [[branch.mode]], toca el tipo que corresponde: [[auth.salonType.gents]], [[auth.salonType.ladies]], [[auth.salonType.unisex]] o [[auth.salonType.wellness]]. Para mascotas, elige [[auth.salonType.pets]].',
      'Toca [[branch.switchTo]] para confirmar.',
      'La app cambia su aspecto y sus palabras al momento para todos los que han iniciado sesión en esta sucursal. Tus servicios, clientes y ventas siguen igual.',
    ],
    problems: [
      {
        q: '¿Por qué cambiaron las palabras para mi equipo?',
        a: 'El tipo de salón se fija por sucursal y se aplica a todos los que trabajan ahí.',
      },
      {
        q: '¿Dónde están las cabinas?',
        a: 'Las cabinas de tratamiento aparecen en Ajustes de la sucursal solo en sucursales de tipo [[auth.salonType.ladies]] y [[auth.salonType.wellness]].',
      },
      {
        q: '¿Por qué no puedo cambiar el tipo de salón?',
        a: 'Solo el dueño puede cambiarlo.',
      },
      {
        q: '¿Puedo cambiar a [[auth.salonType.pets]] o desde ahí a otro tipo?',
        a: 'Solo mientras la sucursal no tenga ventas ni reservas abiertas, porque sus servicios son para mascotas. Si tu salón ya funciona, agrega una sucursal nueva.',
      },
    ],
    searchWords: [
      'modo del salon',
      'barberia',
      'peluqueria',
      'salon de damas',
      'salon de caballeros',
      'unisex',
      'spa',
      'estetica',
      'cambiar aspecto',
      'tema',
      'colores',
    ],
  },
  'add-to-phone': {
    title: 'Añade Saloqo a tu teléfono',
    short:
      'Pon Saloqo en tu pantalla de inicio con su propio icono, para que se abra a pantalla completa como una app. No hay que descargar nada de una tienda.',
    steps: [
      'Abre www.saloqo.com en Safari o Chrome en iPhone, o en Chrome en Android, e inicia sesión.',
      'Abre [[tabs.more]] → [[more.yourAccount]] y toca [[addToPhone.title]].',
      'La página muestra los pasos para tu teléfono y tu navegador. Síguelos uno por uno.',
      'A partir de ahora, abre Saloqo desde su nuevo icono.',
    ],
    problems: [
      {
        q: '¿Por qué dice que este navegador no puede añadir Saloqo?',
        a: 'Algunos navegadores no pueden añadir apps. Abre www.saloqo.com en Chrome, Edge o Safari.',
      },
    ],
    searchWords: [
      'instalar',
      'pantalla de inicio',
      'icono',
      'acceso directo',
      'descargar app',
      'instalar app',
      'aplicacion',
      'celular',
      'movil',
    ],
  },
  language: {
    title: 'Cambia el idioma de la app',
    short:
      'Cada persona elige su propio idioma en Más → Tu cuenta. Saloqo está en inglés, árabe, hindi, urdu, español, francés y portugués.',
    steps: [
      'Abre [[tabs.more]] → [[more.yourAccount]].',
      'En [[more.app]], toca [[language.title]].',
      'Elige tu idioma. La app cambia al momento.',
    ],
    problems: [
      {
        q: '¿Por qué se reinició la app?',
        a: 'Cambiar entre árabe o urdu y cualquier otro idioma reinicia la app, para poner el diseño de derecha a izquierda o al revés.',
      },
      {
        q: '¿Por qué mi equipo no tiene mi idioma?',
        a: 'El idioma es solo para ti. Cada persona elige el suyo.',
      },
    ],
    searchWords: [
      'espanol',
      'ingles',
      'arabe',
      'urdu',
      'hindi',
      'traducir',
      'cambiar idioma',
      'lengua',
      'english',
    ],
  },
};
