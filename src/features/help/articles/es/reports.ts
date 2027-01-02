/** Spanish text of the "reports" help articles (Help A to Z, Part 3): the English articles in ../reports.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_REPORTS: HelpTexts = {
  reports: {
    title: 'Informes: ventas, personal, servicios',
    short:
      'Los informes muestran un mes a la vez: ventas por día, ventas y servicios por empleado, cierre de caja, stock y más. Imprímelos, comparte un PDF o exporta un CSV.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.reports]]. El contador toca [[tabs.reportsTab]] abajo.',
      'Toca un informe arriba, por ejemplo [[reports.types.monthly]] o [[reports.types.staff]].',
      'Elige el mes.',
      '[[reports.types.monthly]] muestra ventas, propinas, servicios, reembolsos y gastos de cada día. Las propinas reembolsadas aparecen al lado.',
      '[[reports.types.staff]] muestra los servicios, ventas, comisión, propinas y días trabajados de cada persona. Aquí las propinas son tras los reembolsos.',
      '[[reports.types.prepaid]] muestra quién tiene paquetes, membresías, tarjetas regalo y puntos, a día de hoy.',
      'Toca [[reports.csv]] para una hoja de cálculo, o comparte o imprime un PDF.',
    ],
    problems: [
      {
        q: '¿Por qué veo menos informes que el dueño?',
        a: 'Un gerente ve los informes para llevar la sucursal, sin los libros. Un empleado ve solo su propia línea, en Más → [[more.rows.myReport]].',
      },
      {
        q: '¿Por qué no veo un informe de impuestos?',
        a: 'Los informes de impuestos solo aparecen cuando los impuestos están activados en la sucursal.',
      },
      {
        q: '¿Por qué no puedo exportar la lista de clientes?',
        a: 'Solo el dueño puede sacar la lista de clientes de la app.',
      },
      {
        q: '¿Qué días muestra [[reports.control.title]]?',
        a: 'Todos los días cuyo efectivo falta por contar. También los contados con un día posterior y los días sin efectivo; esos no necesitan nada.',
      },
    ],
    searchWords: [
      'informe de ventas',
      'reporte',
      'reportes',
      'informe mensual',
      'ventas por empleado',
      'exportar',
      'CSV',
      'PDF',
      'Excel',
      'estadisticas',
      'cuanto ganamos',
      'cuanto vendimos',
    ],
  },
  compliance: {
    title: 'Cumplimiento: licencias y documentos con fecha de vencimiento',
    short:
      'Guarda las fechas de vencimiento de tus licencias y de los papeles del personal. Los papeles se quedan en tu local. Saloqo te avisa antes de que venza cada uno.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.compliance]].',
      'En [[compliance.tabs.register]], toca un registro, por ejemplo una licencia o la tarjeta de un empleado.',
      'Toca [[compliance.addDetails]] y elige las fechas: [[compliance.fields.issued]] y [[compliance.fields.expires]].',
      'Fija [[compliance.fields.reminder]] y toca [[common.save]].',
      'Cuando tengas el nuevo, abre el registro y toca [[compliance.renew]]. La versión anterior queda en el historial.',
      'Para un inspector, abre [[compliance.tabs.binder]] y toca [[compliance.binder.export]].',
    ],
    problems: [
      {
        q: '¿Dónde guardo el permiso de un salón de mascotas?',
        a: 'Un salón de mascotas tiene su propio registro: [[compliance.types.pet_permit]]. En [[compliance.fields.localName]] escribe cómo lo llama tu ciudad; ese nombre aparece en todas partes.',
      },
      {
        q: '¿Por qué no puedo añadir ni cambiar un registro?',
        a: 'El dueño y los gerentes llevan los registros. El contador solo puede verlos.',
      },
      {
        q: '¿Dónde guardo una copia de un papel?',
        a: 'En tu local. Saloqo guarda solo las fechas, sin copias ni números. Si tienes copias antiguas aquí, el dueño ve [[compliance.old.see]] y puede descargarlas.',
      },
      {
        q: 'Borré un registro por error.',
        a: 'No se pierde nada. Búscalo en [[compliance.removed]], al final del registro, y toca [[compliance.restore]].',
      },
      {
        q: '¿Puedo subir una copia de mi licencia?',
        a: 'No. Saloqo no guarda copias ni números, solo las fechas. Abre [[more.rows.compliance]], toca la licencia en [[compliance.tabs.register]], toca [[compliance.addDetails]], elige [[compliance.fields.expires]] y toca [[common.save]]. Guarda el papel en tu local.',
      },
      {
        q: '¿Por qué WPS dice que no hay sueldos?',
        a: '[[compliance.tabs.wps]] muestra el mes pasado, y este mes cuando apruebas su nómina. [[compliance.wps.none]] significa que esa nómina aún no está aprobada. Saloqo cuenta solo a quienes cobran por WPS.',
      },
    ],
    searchWords: [
      'licencia',
      'licencia comercial',
      'permiso municipal',
      'vencimiento',
      'caducidad',
      'documentos',
      'visa',
      'tarjeta de salud',
      'carnet de salud',
      'inspeccion',
      'renovacion',
      'subir copia de la licencia',
      'copia de mi licencia',
    ],
  },
  'hygiene-log': {
    title: 'Registro de higiene',
    short:
      'Una vez al día, alguien marca la lista de higiene y la firma. Inicio muestra un recordatorio hasta que se firma el registro de hoy.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.hygiene]]. El dueño y los gerentes tocan [[more.rows.compliance]] y luego [[compliance.tabs.hygiene]].',
      'En [[compliance.hygiene.today]], marca cada tarea hecha.',
      'Añade una [[compliance.hygiene.note]] si quieres.',
      'Toca [[compliance.hygiene.sign]].',
      'Ve los días anteriores en [[compliance.hygiene.history]].',
    ],
    problems: [
      {
        q: '¿Por qué no puedo firmar el registro?',
        a: 'El registro de hoy ya está firmado. Mañana puedes firmar otra vez.',
      },
      {
        q: '¿Por qué el contador no puede firmarlo?',
        a: 'El contador puede ver los registros de cumplimiento, pero no firma el registro de higiene.',
      },
    ],
    searchWords: [
      'lista de limpieza',
      'limpieza',
      'esterilizar',
      'desinfeccion',
      'higiene',
      'lista diaria',
      'sanidad',
      'toallas',
      'checklist',
    ],
  },
  notifications: {
    title: 'Notificaciones y avisos en el teléfono',
    short:
      'La campana de Inicio muestra tus avisos: nuevas citas, cierres de caja, stock bajo, permisos y más. En la web, activa las notificaciones para recibirlas aunque Saloqo esté cerrado.',
    steps: [
      'En [[tabs.home]], toca la campana arriba para abrir [[notifications.title]].',
      'Toca un aviso para abrirlo, o toca [[notifications.markAll]].',
      'En la web: abre [[tabs.more]] → [[more.yourAccount]] y toca [[webPush.title]].',
      'Toca [[webPush.turnOn]] y permite las notificaciones cuando el navegador lo pregunte.',
      'Toca [[webPush.sendTest]] para comprobar que funciona.',
      'En iPhone, añade primero Saloqo a tu pantalla de inicio ([[addToPhone.title]]) y ábrelo desde ahí.',
    ],
    problems: [
      {
        q: '¿Por qué dice Bloqueadas?',
        a: 'El navegador o el teléfono está bloqueando Saloqo. Sigue los pasos de la pantalla para permitirlo y toca [[webPush.checkAgain]].',
      },
      {
        q: '¿Por qué dice No disponible en mi iPhone?',
        a: 'Las notificaciones necesitan iOS 16.4 o posterior, y Saloqo debe abrirse desde tu pantalla de inicio.',
      },
      {
        q: '¿Por qué no recibo todos los avisos?',
        a: 'Cada aviso va a las personas que lo necesitan. Por ejemplo, las nuevas reservas online van al dueño, a los gerentes, a la recepción y al empleado reservado.',
      },
      {
        q: '¿Se detienen los avisos al cerrar sesión?',
        a: 'Sí, en ese dispositivo, mientras tengas la sesión cerrada. Cuando vuelvas a iniciar sesión en el mismo dispositivo, vuelven solos. ¿Los desactivaste tú? Entonces siguen desactivados. Otra persona que inicie sesión ahí nunca recibe tus avisos, y tus otros dispositivos siguen igual.',
      },
    ],
    searchWords: [
      'avisos',
      'alertas',
      'campana',
      'notificaciones push',
      'recordatorios',
      'web push',
      'no me llegan notificaciones',
      'no recibo avisos',
      'activar avisos',
    ],
  },
  'team-alerts': {
    title: 'Avisos sobre tu equipo',
    short:
      'El propietario y los encargados pueden saber quién aún no ha llegado, cuándo alguien registra su entrada o salida y cuándo alguien del equipo inicia sesión en un dispositivo nuevo.',
    steps: [
      'Abre [[tabs.more]] → [[more.yourAccount]] y toca [[webPush.title]]. O toca la campana en [[tabs.home]] y luego [[teamAlerts.settings]].',
      'En [[teamAlerts.title]], activa o desactiva cada aviso.',
      '[[teamAlerts.notIn]] está activado desde el principio. El propietario elige cuántos minutos después de empezar el turno.',
      '[[teamAlerts.clockedIn]] y [[teamAlerts.clockedOut]] están desactivados hasta que los actives.',
      'Para recibirlos en un teléfono, toca también allí [[webPush.turnOn]]. Si no, solo los ves en la campana.',
    ],
    problems: [
      {
        q: '¿Sabe mi equipo que existen estos avisos?',
        a: 'Sí, una línea debajo del botón de entrada lo dice. Díselo también tú: en algunos países el empleador está obligado a hacerlo.',
      },
      {
        q: '¿Por qué no recibí un aviso si alguien no vino?',
        a: 'La persona necesita un turno en Asistencia y tu equipo debe registrar la entrada. No llega ningún aviso en días libres, vacaciones ni con el salón cerrado, y nunca antes de la hora que tu sucursal cuenta como retraso.',
      },
      {
        q: '¿Quién recibe estos avisos?',
        a: 'Los propietarios y los encargados de esa sucursal. Cada uno tiene sus propias opciones. La recepción y el resto del equipo nunca los reciben.',
      },
      {
        q: 'Mi equipo es grande. ¿Recibiré un aviso por cada persona?',
        a: 'No. Todas las personas del mismo momento van en un solo aviso, y hay como máximo un aviso de cada tipo cada 15 minutos por sucursal.',
      },
      {
        q: '¿Qué significa Dispositivo nuevo?',
        a: 'Alguien del equipo inició sesión en un teléfono u ordenador que tu salón no había usado antes. Si nadie sabe nada, cambia la contraseña de esa persona. En los primeros días, cada persona conocida del equipo puede generar un aviso así al volver a iniciar sesión. Es normal.',
      },
      {
        q: '¿En qué planes están?',
        a: 'Dispositivo nuevo está en todos los planes. Los avisos de entradas y salidas están en los planes con Asistencia.',
      },
    ],
    searchWords: [
      'aún no ha llegado',
      'aviso empleado tarde',
      'quién registró entrada',
      'aviso de entrada',
      'aviso de salida',
      'dispositivo nuevo',
      'empleado no vino',
      'falta de un empleado',
      'aviso de asistencia',
    ],
  },
  backup: {
    title: 'Copia de seguridad y recuperación',
    short:
      'El dueño puede descargar todos los datos del salón en un solo archivo ZIP de hojas de cálculo (CSV). Guárdalo en un lugar privado.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.backup]].',
      'Toca [[backup.download]].',
      'Espera mientras lee cada lista.',
      'Guarda o comparte el archivo ZIP en un lugar seguro.',
    ],
    problems: [
      {
        q: '¿Por qué no veo Copia de seguridad y recuperación?',
        a: 'Solo el dueño puede descargar una copia de seguridad.',
      },
      {
        q: '¿Cómo restauro una copia de seguridad?',
        a: 'No hay botón para restaurar. Nada financiero se borra nunca, así que un error se corrige con un reembolso o una reversión. La copia es tu propio respaldo.',
      },
      {
        q: '¿Qué contiene el archivo?',
        a: 'Todas las listas de tu salón: clientes, reservas, visitas a domicilio, ventas, personal, inventario y los libros. No incluye los PIN, los enlaces privados ni las fotos.',
      },
    ],
    searchWords: [
      'exportar todos los datos',
      'descargar datos',
      'respaldo',
      'backup',
      'restaurar',
      'copia de los datos',
      'ZIP',
      'guardar datos',
    ],
  },
};
