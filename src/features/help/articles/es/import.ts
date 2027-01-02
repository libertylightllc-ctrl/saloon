/** Help articles in Spanish: Bring Your Data (Release 5). */
import type { HelpTexts } from '../../model';

export const ES_IMPORT: HelpTexts = {
  'import-fresha': {
    title: 'Trae tus clientes de Fresha',
    short:
      'Descarga tu lista de clientes de Fresha en CSV o Excel; luego abre Más → [[more.rows.settings]] → [[more.rows.bringData]] y elige el archivo.',
    steps: [
      'En Fresha, en una computadora, abre la lista de clientes y expórtala en CSV o Excel. Necesitas la cuenta del dueño o el permiso "Can download clients".',
      'El menú de servicios y la lista de citas se exportan igual. Cada lista es un archivo aparte.',
      'En Saloqo, abre Más → [[more.rows.settings]] → [[more.rows.bringData]] y toca [[bring.self.title]].',
      'En [[bring.choose.from]] elige [[bring.source.fresha]] y toca [[bring.choose.button]].',
      'Revisa qué es cada columna, responde las preguntas y toca el botón de importar. Trae primero los servicios, luego los clientes y después las reservas.',
    ],
    problems: [
      {
        q: '¿Dónde está exactamente el botón de exportar en Fresha?',
        a: 'Lo muestra el centro de ayuda de Fresha: busca allí "Export your client list". No hemos comprobado todos los menús de Fresha, y pueden cambiar de sitio.',
      },
      {
        q: '¿Puedo traer las tarjetas guardadas de Fresha?',
        a: 'No. Fresha dice que las tarjetas guardadas no se pueden mover, y Saloqo nunca importa números de tarjeta.',
      },
      {
        q: '¿Por qué nadie entra como "aceptó ofertas"?',
        a: 'Fresha pone "sí" por su cuenta a los clientes importados en él, así que no es prueba. Marca [[bring.match.offersTick]] solo si es verdad.',
      },
    ],
    searchWords: ['fresha', 'exportar de fresha', 'pasar de fresha', 'cambiar de fresha', 'lista de clientes de fresha'],
  },
  'import-booksy': {
    title: 'Trae tus clientes de Booksy',
    short:
      'Consigue tu lista de clientes de Booksy en un archivo; luego abre Más → [[more.rows.settings]] → [[more.rows.bringData]] y elígelo. Todavía no hemos podido comprobar los menús de Booksy.',
    steps: [
      'En Booksy, busca un botón de exportar en la lista de clientes. Si no lo encuentras, pide al soporte de Booksy tu lista de clientes en un archivo.',
      'Las reservas parecen venir solo del soporte de Booksy, así que pídelas a la vez.',
      'Los servicios no se pueden descargar. En Saloqo, toca [[bring.choose.blank]], rellena la hoja e impórtala.',
      'Abre Más → [[more.rows.settings]] → [[more.rows.bringData]], toca [[bring.self.title]], elige [[bring.source.booksy]] y toca [[bring.choose.button]].',
      'Si Saloqo no conoce una columna, dile qué es.',
    ],
    problems: [
      {
        q: 'Mi archivo de Booksy se ve distinto. ¿Funcionará?',
        a: 'Sí, si es CSV o Excel (.xlsx) y tiene un cliente en cada fila. Tú eliges qué es cada columna, diga lo que diga su título.',
      },
      {
        q: 'No consigo un archivo de Booksy. ¿Qué hago?',
        a: 'Usa [[bring.contacts.title]] para los clientes de tu teléfono, o escribe una lista en Excel e impórtala.',
      },
    ],
    searchWords: ['booksy', 'exportar de booksy', 'pasar de booksy', 'cambiar de booksy', 'lista de clientes de booksy'],
  },
  'import-file': {
    title: 'Importar un archivo CSV o Excel',
    short:
      'Abre Más → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.self.title]], elige el archivo, revisa las columnas, responde las preguntas e importa. No se guarda nada antes del último paso.',
    steps: [
      'Abre Más → [[more.rows.settings]] → [[more.rows.bringData]] y toca [[bring.self.title]], luego [[bring.choose.button]]. CSV o Excel (.xlsx), hasta 5 MB y 5000 filas.',
      'En [[bring.choose.what]] comprueba que dice clientes, servicios o reservas.',
      'Mira cada columna: ves tres valores reales de tu archivo. Toca una columna para cambiar qué es, o elige [[bring.match.leaveOut]].',
      'Si te lo preguntan, di si las fechas llevan primero el día o el mes.',
      'En las reservas, di qué es cada servicio y quién es cada persona cuando Saloqo no conoce el nombre.',
      'Lee la revisión: cuántos son nuevos, ya están, están por revisar o quedan fuera, cada uno con su motivo. [[bring.preview.sameForAll]] responde de una vez un tipo de pregunta.',
      'Toca el botón de importar y deja la página abierta. Al final puedes descargar las filas que quedaron fuera.',
    ],
    problems: [
      {
        q: '¿Qué significa "Teléfono dañado por Excel"?',
        a: 'Excel convirtió un número largo en algo como 9.71E+11 y se perdieron los dígitos. Pon la columna del teléfono como texto en la lista original, expórtala de nuevo y elige ese archivo.',
      },
      {
        q: 'Se cortó la conexión. ¿Empiezo de nuevo?',
        a: 'No. Sigue solo desde la última fila guardada. Si cerraste la página, abre [[more.rows.bringData]] y elige el mismo archivo otra vez.',
      },
      {
        q: '¿Mis clientes reciben un mensaje?',
        a: 'No. Nadie recibe un mensaje y no se añade nada a tus ventas, puntos ni comisiones. Las visitas anteriores aparecen en [[bring.oldVisits.title]].',
      },
      {
        q: 'El cliente ya está en Saloqo. ¿Qué pasa?',
        a: 'El mismo teléfono y nombre es la misma persona: solo se rellenan los campos vacíos. Con otro nombre, te preguntamos. Lo que ya tienes nunca se reemplaza.',
      },
      {
        q: '¿Por qué dice que la moneda no es correcta?',
        a: 'Los precios del archivo están en otra moneda que la de tu salón, y Saloqo no convierte. Cambia primero los precios en el archivo.',
      },
    ],
    searchWords: ['csv', 'excel', 'importar clientes', 'importar servicios', 'importar reservas', 'subir archivo', 'hoja de cálculo'],
  },
  'import-team': {
    title: 'Deja que lo haga el equipo de Saloqo',
    short:
      'Abre Más → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.team.title]], elige el archivo, marca el permiso y envíalo. Recibes una notificación cuando esté listo.',
    steps: [
      'Abre Más → [[more.rows.settings]] → [[more.rows.bringData]] y toca [[bring.team.title]].',
      'Di qué hay en el archivo, elígelo y escribe lo que debamos saber.',
      'Marca [[bring.team.consent]] y toca [[bring.team.send]].',
      'En [[bring.team.files]], toca el archivo para ver cómo va, quién lo abrió y cuándo.',
      'Puedes tocar [[bring.team.takeBack]] hasta que empiece la importación. Entonces el archivo se borra.',
    ],
    problems: [
      {
        q: '¿Puede el equipo traer mi inventario, tarjetas regalo o paquetes?',
        a: 'No. Es dinero en tu contabilidad, así que solo tú, como dueño, puedes traerlo y revisar el total. Abre [[more.rows.bringData]].',
      },
      {
        q: '¿Quién puede ver mi archivo?',
        a: 'Solo los administradores de Saloqo; cada apertura queda registrada y la ves. El archivo nunca se envía a una IA ni a otra empresa.',
      },
      {
        q: '¿Cuándo se borra el archivo?',
        a: 'Al terminar el trabajo, cuando lo retiras o, como máximo, a los 30 días.',
      },
      {
        q: '¿Puedo enviar el archivo por correo o WhatsApp?',
        a: 'Mejor no. Los archivos con clientes van solo en [[more.rows.bringData]].',
      },
    ],
    searchWords: ['háganlo por mí', 'importen por mí', 'enviar mi archivo', 'ayuda para pasar mis datos', 'equipo importa mis clientes'],
  },
  'import-contacts': {
    title: 'Añadir clientes desde los contactos del teléfono',
    short:
      'Abre Más → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.contacts.title]]. Donde el navegador lo permite, eliges personas del teléfono; en los demás casos eliges un archivo de contactos (.vcf).',
    steps: [
      'Abre Más → [[more.rows.settings]] → [[more.rows.bringData]] y toca [[bring.contacts.title]].',
      'Si ves [[bring.contacts.pick]] (Chrome en Android), tócalo y elige solo a tus clientes.',
      'En iPhone, abre la app Contactos, elige a las personas, compártelas y guarda el archivo. Luego toca [[bring.contacts.file]].',
      'Revisa la lista e importa. Quien ya está no se añade dos veces.',
    ],
    problems: [
      {
        q: '¿Saloqo lee todos mis contactos?',
        a: 'No. Solo recibe a las personas que eliges, y solo su nombre, teléfono y correo.',
      },
    ],
    searchWords: ['contactos', 'agenda del teléfono', 'vcf', 'contactos del iphone', 'añadir desde el teléfono'],
  },
  'import-undo': {
    title: 'Deshacer una importación',
    short:
      'Durante 7 días, abre Más → [[more.rows.settings]] → [[more.rows.bringData]], toca la importación en [[bring.past.title]] y deshazla. Lo que se usó después se queda, y ves por qué.',
    steps: [
      'Abre Más → [[more.rows.settings]] → [[more.rows.bringData]].',
      'En [[bring.past.title]], toca la importación. Ahí ves cuántos días quedan para deshacerla.',
      'Toca [[bring.undo.do]], lee qué va a pasar y tócalo otra vez.',
      'Ves [[bring.undo.removed]] y [[bring.undo.kept]].',
    ],
    problems: [
      {
        q: '¿Qué pasa con el inventario, las tarjetas regalo y los paquetes?',
        a: 'Lo que nadie ha usado se quita o se cancela, y tu contabilidad vuelve a como estaba. Lo usado o vendido se queda y aparece en la lista.',
      },
      {
        q: '¿Por qué se quedaron algunos clientes?',
        a: 'Tienen una reserva nueva, una venta o una nota, o alguien los cambió después de importar. No se quita nada en lo que hayas trabajado.',
      },
      {
        q: 'Han pasado más de 7 días. ¿Qué puedo hacer?',
        a: 'Ya no se puede deshacer. Todavía puedes editar clientes y servicios uno por uno.',
      },
    ],
    searchWords: ['archivo equivocado', 'borrar importación', 'quitar importación', 'importé por error', 'revertir importación'],
  },
  'customer-details': {
    title: 'Correo, cumpleaños, productos que evitar y etiquetas de un cliente',
    short:
      'Abre el cliente, toca [[common.edit]] y rellena los campos que necesites. Todos son opcionales.',
    steps: [
      'Abre [[tabs.customers]], toca el cliente y luego [[common.edit]].',
      'Escribe el [[customers.fields.email]]. Para el [[customers.fields.birthday]] bastan el día y el mes.',
      'En [[customers.fields.avoid]] escribe solo el producto, no el motivo. El aviso sale en la página del cliente.',
      'En [[customers.fields.tags]], escribe palabras cortas separadas por comas, como VIP, Novia.',
      'Toca [[common.save]]. Los datos aparecen en la página del cliente.',
    ],
    problems: [
      {
        q: '¿Los ve quien atiende al cliente?',
        a: 'Los productos que evitar y las etiquetas, sí, de sus propios clientes. El correo solo si el dueño permite ver los teléfonos. El cumpleaños, no.',
      },
      {
        q: 'Tengo una nota de alergia antigua. ¿Qué hago?',
        a: 'Tu equipo todavía la ve. Toca [[customers.oldAllergy.write]], guarda el producto y después toca [[customers.oldAllergy.remove]]. Los salones en Catar no tienen por ahora el campo [[customers.fields.avoid]].',
      },
      {
        q: '¿Qué hace [[customers.oldAllergy.nothing]]?',
        a: 'Desactiva la alerta de alergia antigua de este cliente. Tócalo si no hay ningún producto que tu equipo deba evitar. Si lo hay, toca [[customers.oldAllergy.write]]. Los dos botones aparecen en la página del cliente solo mientras hay una alerta antigua activa. En Catar solo puedes desactivarla.',
      },
      {
        q: '¿El cliente recibe un correo o una felicitación?',
        a: 'No. Saloqo solo guarda estos datos para ti.',
      },
      {
        q: '¿Puedo anotar las alergias de un cliente?',
        a: 'Escribe solo el producto que hay que evitar, por ejemplo “tinte sin amoníaco”, no el motivo. Abre el cliente, toca [[common.edit]] y usa [[customers.fields.avoid]]. Tu equipo lo ve en la próxima visita. Las alergias de las mascotas siguen en la página de la mascota.',
      },
      {
        q: '¿Por qué no veo la casilla de productos que evitar?',
        a: 'En Catar esta casilla está desactivada. En los demás países la ven el dueño, los gerentes y la recepción al editar un cliente.',
      },
    ],
    searchWords: ['nada que evitar', 'alerta antigua', 'cumpleaños', 'fecha de nacimiento', 'productos que evitar', 'alergia', 'etiqueta', 'cliente vip', 'correo del cliente'],
  },
};
