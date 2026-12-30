/** Spanish text of the "sales" help articles (Help A to Z, Part 3): the English articles in ../sales.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_SALES: HelpTexts = {
  'quick-sale': {
    title: 'Haz una venta (Venta rápida)',
    short:
      'Abre Venta, toca los servicios y productos que tuvo el cliente, luego toca Cobrar, elige el cliente y cómo paga, y guarda la venta.',
    steps: [
      'Abre [[tabs.sale]].',
      'Toca cada servicio o producto para añadirlo. Usa + y − para cambiar la cantidad.',
      'Para algo que no está en la lista, toca [[sale.customItem]], escribe qué es y el precio, y toca [[sale.addToBasket]].',
      'Toca [[sale.checkout]]. (En una tablet o una computadora, el cobro ya está abierto junto a la lista.)',
      'En [[sale.customer]], busca al cliente o déjalo como invitado.',
      'Toca al empleado que hizo el trabajo.',
      'En [[sale.payment]], elige [[sale.methods.cash]], [[sale.methods.card]] o [[sale.methods.wallet]]. Si paga en efectivo, escribe lo que te da en [[sale.cashReceived]] y la app muestra el cambio.',
      'Toca [[sale.save]] y luego comparte el recibo o toca [[sale.newSale]].',
    ],
    problems: [
      {
        q: '¿Por qué no veo la pestaña Venta?',
        a: 'Los empleados solo cobran cuando el dueño lo permite en Más → [[more.rows.settings]] → [[more.rows.controls]]. Los contadores no hacen ventas.',
      },
      {
        q: '¿Por qué no se guarda la venta?',
        a: 'Puede que la caja de este día ya esté cerrada: cobra con tarjeta, o pide al dueño o a un gerente que devuelva el conteo. Revisa también que un pago mixto sume el importe a pagar.',
      },
      {
        q: '¿Saloqo cobra tarjetas por internet?',
        a: 'No. Tarjeta aquí significa que el cliente pagó en tu propia terminal de tarjetas. Saloqo registra el pago; no cobra la tarjeta.',
      },
      {
        q: 'El cliente paga con una app de pagos o una transferencia. ¿Qué elijo?',
        a: 'Saloqo no tiene una opción aparte para apps de pago o transferencias bancarias. Elige [[sale.methods.wallet]] para ellas.',
      },
      {
        q: '¿Dónde añado pelo largo o lavado a un servicio?',
        a: 'Toca [[addOns.title]] debajo del servicio al cobrar. Se ve cuando el dueño añadió alguno a ese servicio.',
      },
    ],
    searchWords: [
      'app de pagos',
      'transferencia',
      'cobrar',
      'cobro',
      'cuenta',
      'vender',
      'venta',
      'caja',
      'factura',
      'ticket',
      'cobrar al cliente',
      'registrar venta',
      'punto de venta',
      'terminal de tarjetas',
      'datafono',
      'terminal',
      'posnet',
    ],
  },
  'split-payment': {
    title: 'Cobra con tarjeta y efectivo en una venta',
    short:
      'Al cobrar, toca Dividir el pago y escribe cuánto se pagó en efectivo, con tarjeta y con billetera. Las partes deben sumar el importe a pagar.',
    steps: [
      'Añade los servicios y toca [[sale.checkout]].',
      'En [[sale.payment]], toca [[sale.splitPayment]].',
      'Escribe la parte en efectivo en [[sale.methods.cash]].',
      'Escribe la parte con tarjeta en [[sale.methods.card]] (y la parte con billetera en [[sale.methods.wallet]], si hay).',
      'Comprueba que la línea debajo de las casillas no muestre nada por asignar.',
      'Toca [[sale.save]].',
    ],
    problems: [
      {
        q: '¿Por qué Guardar está en gris?',
        a: 'Las partes todavía no suman el importe a pagar. Cámbialas hasta que no quede nada por asignar.',
      },
      {
        q: '¿Qué parte va a la caja?',
        a: 'Solo la parte en efectivo. Las partes con tarjeta y billetera no cambian el efectivo esperado en el cierre de caja.',
      },
    ],
    searchWords: [
      'pago mixto',
      'pago dividido',
      'dividir cuenta',
      'parte efectivo parte tarjeta',
      'dos formas de pago',
      'dos metodos de pago',
      'mitad con tarjeta',
      'pago combinado',
    ],
  },
  discount: {
    title: 'Haz un descuento o cambia un precio en una venta',
    short:
      'Escribe un importe en Descuento al cobrar para rebajar toda la cuenta, o toca el lápiz junto a un servicio para cambiar su precio solo en esta venta. Por encima del límite de descuento de la sucursal, un gerente escribe un motivo, y la recepción o un empleado necesitan el PIN de un gerente o del dueño.',
    steps: [
      'Añade los servicios y toca [[sale.checkout]].',
      'Para rebajar toda la cuenta, toca [[sale.discount]] y escribe el importe, o toca un porcentaje.',
      'Para cambiar el precio de un servicio en esta venta, toca el lápiz junto al servicio y escribe el nuevo precio.',
      'Si aparece una casilla de motivo, escribe por qué (al menos 3 letras). Se guarda con la venta.',
      'Toca [[sale.save]]. Si hace falta un PIN, un gerente o el dueño escribe su PIN en este teléfono.',
    ],
    problems: [
      {
        q: '¿Quién puede hacer un descuento?',
        a: 'El dueño, de cualquier importe. Un gerente, por encima del límite, escribe un motivo. La recepción y los empleados, por encima del límite, necesitan el PIN de un gerente o del dueño. El dueño fija el límite en Más → [[more.rows.settings]] → [[more.rows.controls]] ([[controls.discountLimit]]).',
      },
      {
        q: '¿Por qué no veo el lápiz para cambiar un precio?',
        a: 'Solo el dueño, los gerentes (con un motivo) y la recepción (con el PIN de un gerente o del dueño) pueden cambiar un precio. Los empleados no pueden.',
      },
      {
        q: '¿Por qué dice que el descuento es mayor que la cuenta?',
        a: 'El descuento no puede ser mayor que el importe de la venta. Escribe un importe menor.',
      },
    ],
    searchWords: [
      'descuento',
      'rebaja',
      'bajar precio',
      'precio especial',
      'oferta',
      'promocion',
      'porcentaje de descuento',
      'pin del gerente',
      'descuentito',
      'descuento a clienta',
    ],
  },
  tips: {
    title: 'Registra una propina',
    short:
      'Escribe la propina en Propina al cobrar. El empleado de la venta se queda toda la propina y no se le descuenta comisión.',
    steps: [
      'Añade los servicios y toca [[sale.checkout]].',
      'Toca al empleado que hizo el trabajo. La propina es suya.',
      'Toca [[sale.tip]] y escribe el importe. En [[pets.tip.for]] ya está elegida la persona que hizo el trabajo; toca otro nombre para cambiarla.',
      'Elige cómo pagó el cliente y toca [[sale.save]].',
      'Para pagar las propinas desde la caja, abre [[more.rows.cashClosing]] y usa [[closing.tips]].',
    ],
    problems: [
      {
        q: 'A la mascota la atendieron dos personas. ¿De quién es la propina?',
        a: 'Lo eliges al cobrar: quien hizo la peluquería, quien bañó, o [[pets.tip.split]]. Un encargado o el propietario puede cambiarlo después en la venta con [[pets.tip.change]].',
      },
      {
        q: '¿Por qué no veo la casilla Propina?',
        a: 'Una venta solo de paquetes o membresías no tiene propina. Añade el servicio a la venta para registrar una propina.',
      },
      {
        q: '¿Se reembolsa la propina al reembolsar la venta?',
        a: 'No, a menos que actives [[sales.refundTip]] en el reembolso.',
      },
      {
        q: '¿Qué es [[closing.unnamed.title]]?',
        a: 'Propinas para las que no se eligió a nadie. El dueño abre [[more.rows.cashClosing]], toca [[closing.unnamed.choose]] y asigna cada una a una persona. La venta y su recibo no cambian. Hasta que la propina se pague, el dueño puede abrir la venta y tocar [[pets.tip.change]].',
      },
      {
        q: '¿Por qué las propinas de Informes y Contabilidad son distintas?',
        a: '[[reports.kpi.tips]] es lo que dieron los clientes en el mes, en una sucursal. [[accounts.tips.owed]] es lo que queda tras reembolsos y propinas pagadas, de todas las sucursales.',
      },
    ],
    searchWords: [
      'propinas',
      'gratificacion',
      'propina para el barbero',
      'propina para la estilista',
      'pagar propinas',
      'propinas pendientes',
      'dejar propina',
      'bote',
      'propinas distintas en informes y contabilidad',
      'propina sin nombre',
      'propinas no coinciden',
    ],
  },
  receipt: {
    title: 'Comparte o imprime un recibo',
    short:
      'Justo después de una venta, toca el botón del recibo: compártelo en un teléfono, imprímelo en una computadora o envíalo por WhatsApp. Para enviarlo otra vez después, abre la venta en Más → Ventas.',
    steps: [
      'Después de guardar una venta, toca [[sale.shareReceipt]] (teléfono), [[sale.printReceipt]] (computadora) o [[sale.sendWhatsApp]].',
      'Para enviarlo otra vez después, abre [[tabs.more]] y toca [[more.rows.sales]].',
      'Toca la venta.',
      'Toca [[sale.printReceipt]] / [[sale.shareReceipt]], o [[sale.sendWhatsApp]].',
      'El dueño elige qué ofrece el mostrador después de una venta, y el tamaño del papel, en Más → [[more.rows.settings]] → [[more.rows.branch]], en [[branch.receipt]] y [[branch.receiptPaper]].',
    ],
    problems: [
      {
        q: '¿Por qué no hay botón de recibo después de una venta?',
        a: 'El dueño puso [[branch.receipt]] en [[branch.receiptModes.off]]. Aun así puedes abrir la venta en Más → [[more.rows.sales]] e imprimirla o enviarla.',
      },
      {
        q: '¿Por qué WhatsApp me pide elegir un chat?',
        a: 'El cliente no tiene número de teléfono en su ficha, así que eliges el chat tú. Añade su número para enviárselo directo la próxima vez.',
      },
      {
        q: '¿Cómo doy una factura con los datos del cliente?',
        a: 'En una venta con impuestos, ábrela en Ventas y toca [[taxInvoice.title]].',
      },
      {
        q: '¿Qué dice el recibo sobre paquetes, membresías y puntos?',
        a: 'Lo que queda en un paquete o una tarjeta regalo, el próximo pago de la membresía con su importe y fecha (se paga en el salón) y cuánto valen los puntos. También lleva un enlace a la tarjeta del cliente.',
      },
    ],
    searchWords: [
      'comprobante',
      'ticket',
      'imprimir cuenta',
      'enviar recibo',
      'recibo por WhatsApp',
      'PDF',
      'reimprimir',
      'copia de factura',
      'factura',
      'boleta',
    ],
  },
  refund: {
    title: 'Reembolsa una venta (total o parcial)',
    short:
      'Abre la venta en Más → Ventas y toca Reembolsar. Escribe el importe (total o parcial), elige cómo se devuelve el dinero y escribe un motivo. La venta nunca se borra: el reembolso se guarda con ella. La recepción necesita el PIN de un gerente o del dueño.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.sales]].',
      'Toca la venta.',
      'Toca [[sales.refund]].',
      'Escribe el [[sales.refundAmount]]. Empieza en el máximo que se puede reembolsar.',
      'Elige cómo se devuelve el dinero: [[sale.methods.cash]], [[sale.methods.card]] o [[sale.methods.wallet]].',
      'Escribe el [[sales.reason]] (al menos 3 letras).',
      'Si se reembolsa toda la venta y los productos se pueden volver a vender, activa [[sales.restock]].',
      'Toca el botón de reembolso para confirmar. Si se pide un PIN, lo escribe un gerente o el dueño.',
    ],
    problems: [
      {
        q: '¿Por qué no veo Reembolsar?',
        a: 'Solo el dueño, los gerentes y la recepción pueden reembolsar. Los empleados y los contadores no. Una venta ya reembolsada por completo no tiene botón Reembolsar.',
      },
      {
        q: '¿Por qué el reembolso pide un PIN?',
        a: 'La recepción siempre necesita el PIN de un gerente o del dueño. Un gerente que reembolsa una venta que él cobró o atendió necesita el PIN de una segunda persona.',
      },
      {
        q: '¿Por qué no puedo reembolsar la venta de un paquete?',
        a: 'Una venta con un paquete solo se reembolsa completa, antes de usar ninguna sesión.',
      },
    ],
    searchWords: [
      'reembolso',
      'devolucion',
      'devolver dinero',
      'devolver',
      'anular venta',
      'cancelar venta',
      'revertir venta',
      'nota de credito',
      'rembolso',
    ],
  },
  'find-sale': {
    title: 'Busca una venta anterior',
    short:
      'Más → Ventas muestra las ventas recientes de esta sucursal por día, de la más nueva a la más antigua. Para una venta más antigua, abre la ficha del cliente: ahí aparecen sus ventas anteriores.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.sales]] (los empleados ven [[more.rows.mySales]]).',
      'Baja hasta el día. Cada fila muestra la hora, el cliente, el empleado y el total.',
      'Toca la venta para ver sus líneas, pagos y reembolsos.',
      'Para una venta más antigua, abre [[tabs.customers]], toca al cliente y baja hasta sus ventas anteriores.',
      'Desde una visita terminada en [[tabs.queue]], toca el botón … y [[queue.viewSale]].',
    ],
    problems: [
      {
        q: '¿Por qué no encuentro una venta antigua en Ventas?',
        a: 'Ventas muestra solo las ventas más recientes de esta sucursal. Búscala en la ficha del cliente.',
      },
      {
        q: '¿Por qué solo veo mis propias ventas?',
        a: 'Los empleados solo ven sus propias ventas, y solo cuando el dueño les permite cobrar.',
      },
    ],
    searchWords: [
      'historial de ventas',
      'venta vieja',
      'buscar venta',
      'cuentas anteriores',
      'tickets anteriores',
      'numero de recibo',
      'ventas pasadas',
      'ver ventas',
    ],
  },
  tax: {
    title: 'Impuestos: actívalos, la tasa y el número fiscal en los recibos',
    short:
      'Cuando el salón está dado de alta en impuestos (IVA, GST o impuesto sobre las ventas, según el país), el dueño los activa en Impuestos y recibos. La tasa sale de la tabla de impuestos de tu país, y tu número fiscal se imprime en cada recibo.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branch]].',
      'En [[branch.tax]], toca [[taxSettings.title]].',
      'Activa [[taxSettings.registered]].',
      'Si te lo pide, elige tu [[taxSettings.region]].',
      'Escribe tu número fiscal. Su nombre depende de tu país, por ejemplo TRN en los EAU o número GST (GSTIN) en la India.',
      'Donde tu país te deja elegir, fija [[taxSettings.pricesInclude]]: actívalo si tus precios ya incluyen impuestos, o desactívalo para añadir el impuesto al cobrar.',
      'Revisa el recibo de ejemplo y toca [[common.save]].',
      'Si algunos servicios o productos tienen otro impuesto, toca [[taxSettings.items]] y elige el tipo de impuesto de cada uno.',
    ],
    problems: [
      {
        q: '¿Dónde escribo la tasa del impuesto?',
        a: 'No hace falta: la tasa sale de la tabla de impuestos de tu país (y de tu provincia o estado), así que siempre es correcta. En EE. UU. escribes tu tasa combinada de impuesto sobre las ventas.',
      },
      {
        q: '¿Por qué dice que mi número fiscal parece incorrecto?',
        a: 'No coincide con el formato habitual de tu país. Se guarda igual; revisa el número.',
      },
      {
        q: '¿Por qué no puedo abrir Impuestos y recibos?',
        a: 'Solo el dueño puede cambiar los ajustes de impuestos.',
      },
    ],
    searchWords: [
      'IVA',
      'VAT',
      'GST',
      'impuesto sobre las ventas',
      'TRN',
      'RFC',
      'NIF',
      'numero fiscal',
      'tasa de impuesto',
      'factura con impuesto',
      'alta fiscal',
      'GSTIN',
    ],
  },
  'google-review': {
    title: 'Pide una reseña en Google en los recibos (enlace y QR)',
    short:
      'Pega tu enlace de reseñas de Google en Ajustes de la sucursal. Así los recibos terminan con una línea corta y un código QR: el cliente escanea el QR con la cámara del teléfono y se abre tu página de reseñas de Google. Cada cliente lo ve como máximo una vez cada 90 días.',
    steps: [
      'En tu Perfil de Empresa de Google, abre Leer reseñas → Conseguir más reseñas y copia el enlace de reseñas.',
      'En Saloqo, abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branch]].',
      'Baja hasta [[googleReview.title]].',
      'Pega el enlace en [[googleReview.link]] y toca [[googleReview.save]].',
      'Toca [[googleReview.open]] para comprobar que abre tu página de reseñas de Google.',
      'Comprueba que [[googleReview.switch]] esté activado. Se activa solo cuando guardas tu primer enlace.',
      'Desde ahora, los recibos impresos y en PDF muestran la línea y un código QR, y los recibos por WhatsApp muestran el enlace. El cliente apunta la cámara del teléfono al QR y toca el enlace que aparece.',
    ],
    problems: [
      {
        q: '¿Por qué no puedo activar el interruptor?',
        a: 'Añade primero tu enlace de reseñas de Google y toca [[googleReview.save]].',
      },
      {
        q: '¿Por qué no se guarda mi enlace?',
        a: 'Solo se aceptan los enlaces de reseñas de Google: g.page, maps.app.goo.gl, search.google.com/local/writereview o google.com/maps. Copia otra vez el enlace desde tu Perfil de Empresa de Google.',
      },
      {
        q: '¿Por qué este recibo no mostró el código QR?',
        a: 'Cada cliente lo ve como máximo una vez cada 90 días, así que sus siguientes recibos no lo muestran. Una venta sin cliente siempre lo muestra. Las reglas de Google tampoco permiten regalos ni descuentos por reseñas, así que el texto es fijo.',
      },
    ],
    searchWords: [
      'resena de Google',
      'resenas',
      'enlace de resenas',
      'escanear QR',
      'escanear codigo',
      'codigo QR',
      'QR en el recibo',
      'configurar resena',
      'poner resena',
      'opiniones',
      'calificaciones',
      'estrellas',
    ],
  },
};
