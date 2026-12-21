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
        a: 'Cuando termina el tiempo gratis del salón, no se puede guardar nada nuevo hasta que el plan esté activo. El dueño abre Más → [[more.rows.plan]].',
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
      'Para cambiar el nombre del salón: abre [[tabs.more]] y toca tu nombre arriba. En [[profile.salon]], escribe el nuevo [[profile.salonName]] y toca [[profile.save]].',
      'Para cambiar los datos de la sucursal: abre [[tabs.more]] y toca [[more.rows.branch]].',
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
        a: 'Ajustes de la sucursal cambia solo la sucursal que tienes abierta. Abre la otra en Más → [[more.rows.branches]] → [[branches.open]] y luego cámbiala.',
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
      'Añade una sucursal en Más → Sucursales. Para cambiar una sucursal, ábrela ahí primero; luego Ajustes de la sucursal cambia esa sucursal.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.branches]].',
      'Toca [[branches.new]].',
      'Escribe [[branches.name]], [[branch.fields.address]] y [[branch.fields.phone]], y elige el [[branch.mode]].',
      'Toca [[branches.add]]. La nueva sucursal empieza con los mismos ajustes de impuestos, recibos y días de apertura que tu primera sucursal.',
      'Para trabajar en una sucursal, toca [[branches.open]] a su lado. Toda la app muestra ahora esa sucursal.',
      'Para cambiar sus datos, abre [[tabs.more]] → [[more.rows.branch]] y toca [[common.save]] al terminar.',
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
      'El dueño elige los días en que abre la sucursal. No hay horario de apertura del salón: los turnos de cada empleado deciden qué horas se pueden reservar.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.branch]] (solo el dueño).',
      'En [[branch.fields.openDays]], toca un día para activarlo o desactivarlo. Luego toca [[common.save]].',
      'Para los horarios, abre [[tabs.more]] → [[more.rows.staff]] y toca a un empleado.',
      'Junto a [[staff.roster]], toca [[staff.editRoster]].',
      'Para cada día que trabaja, pon [[staff.from]] y [[staff.to]] en formato de 24 horas, como 09:00 y 18:30. Deja vacíos sus días libres.',
      'Toca [[staff.saveRoster]]. Haz lo mismo con cada empleado.',
    ],
    problems: [
      {
        q: '¿Por qué no puedo poner hora de apertura y de cierre?',
        a: 'El salón solo tiene días de apertura. Se puede reservar a cualquier hora en un día abierto hasta que el personal tenga turnos; después, solo se ofrecen las horas de turno.',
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
  'salon-type': {
    title: 'Elige el tipo de salón (y lo que cambia)',
    short:
      'El tipo de salón cambia el aspecto de la app y sus palabras, para todos en esa sucursal. Por ejemplo, al personal se le llama Barbero, Estilista o Terapeuta.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.branch]].',
      'En [[branch.mode]], toca el tipo que corresponde: [[auth.salonType.gents]], [[auth.salonType.ladies]], [[auth.salonType.unisex]] o [[auth.salonType.wellness]].',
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
      'Abre [[tabs.more]] y toca [[addToPhone.title]].',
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
      'Cada persona elige su propio idioma en Más. Saloqo está en inglés, árabe, hindi, urdu, español, francés y portugués.',
    steps: [
      'Abre [[tabs.more]].',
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
