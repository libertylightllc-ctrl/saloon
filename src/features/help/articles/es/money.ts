/** Spanish text of the "money" help articles (Help A to Z, Part 3): the English articles in ../money.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_MONEY: HelpTexts = {
  'cash-closing': {
    title: 'Cierra el día (cierre de caja)',
    short:
      'Al final del día, abre Cierre, cuenta el efectivo de la caja, escribe lo que contaste, marca la casilla y envíalo. La app muestra el efectivo esperado y cualquier diferencia; el dueño o un gerente lo aprueba y el día queda cerrado.',
    steps: [
      'Abre la pestaña [[nav.short.cashClosing]]. El dueño abre Más → [[more.rows.cashClosing]].',
      'Mira [[closing.expected]]: el saldo anterior más las ventas en efectivo de hoy, menos el efectivo pagado.',
      'En [[closing.count]], cuenta la caja. Escribe el total en [[closing.counted]], o toca [[closing.countNotes]], escribe cuántos billetes y monedas hay de cada uno y toca [[closing.useCount]].',
      'Si falta o sobra dinero, escribe el [[closing.reason]]. Escríbelo con palabras, por ejemplo «Se dio el cambio dos veces».',
      'Dueño o gerente: si ahora se lleva efectivo al banco o al dueño, toca [[closing.takenOut]], escribe el monto y elige adónde va.',
      'Marca [[closing.confirm]].',
      'Toca [[closing.submit]]. El dueño toca [[closing.approve]] en su lugar, y el día se cierra al momento.',
      'Si contaste 0 o la diferencia es grande, la app te pide contar otra vez. Después muestra el importe y pide el motivo.',
      'Después, el dueño u otro gerente abre el día y toca [[closing.approve]], o [[closing.sendBack]] para volver a contar. Una diferencia grande espera al dueño.',
    ],
    problems: [
      {
        q: '¿Por qué no veo el efectivo esperado?',
        a: 'Tu dueño activó el [[controls.blindCount]]. Cuenta primero; el efectivo esperado y la diferencia aparecen después de enviar el conteo.',
      },
      {
        q: '¿Por qué no puedo aprobar mi propio conteo?',
        a: 'Un conteo que hiciste lo aprueba otra persona: el dueño u otro gerente.',
      },
      {
        q: '¿Por qué dice que hay un cierre anterior pendiente?',
        a: 'El día anterior sigue esperando aprobación. El dueño o un gerente lo aprueba primero, en [[closing.history]].',
      },
      {
        q: '¿Qué significa “Con” y un nombre?',
        a: 'Efectivo que un estilista cobró a domicilio y aún no entregó. No está en la caja ni en el efectivo esperado. Toca [[homeVisits.cash.handedIn]] cuando lo recibas.',
      },
      {
        q: '¿Por qué tengo que contar dos veces?',
        a: 'La diferencia llegó al límite fijado en [[more.rows.controls]]. Cuenta otra vez, revisa el importe y escribe el motivo. Solo el dueño puede aprobar ese día.',
      },
      {
        q: '¿Hay que cerrar un día con ventas solo con tarjeta?',
        a: 'No. Muestra [[closing.day.no_cash]]. Si se saltó un día y su efectivo se contó después, indica con qué día se contó.',
      },
    ],
    searchWords: [
      'fin del dia',
      'final del dia',
      'contar el efectivo',
      'cerrar caja',
      'cuadrar caja',
      'arqueo',
      'arqueo de caja',
      'corte de caja',
      'cierre diario',
      'contar caja',
      'contar dos veces',
      'dia solo con tarjeta',
    ],
  },
  'opening-cash': {
    title: 'Fija el efectivo inicial',
    short:
      'El efectivo inicial es el efectivo que hay en la caja el día que empiezas a usar la app. El dueño lo fija una vez en Ajustes de la sucursal. Después, cada día empieza con lo que se contó en el último cierre.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branch]].',
      'Busca [[branch.openingCash]].',
      'Cuenta la caja y escribe el [[branch.fields.openingCash]].',
      'Toca [[branch.setOpeningCash]]. Aparece como [[closing.opening]] en el primer cierre de caja.',
      'Más adelante, para poner cambio en la caja, abre Cierre de caja y toca [[closing.addCash.button]].',
    ],
    problems: [
      {
        q: '¿Por qué no puedo cambiar el efectivo inicial?',
        a: 'Se fija una sola vez. Después, el conteo de cada cierre pasa al día siguiente. Para añadir efectivo a la caja, usa [[closing.addCash.button]] en Cierre de caja.',
      },
      {
        q: '¿Por qué no veo Ajustes de la sucursal?',
        a: 'Solo el dueño fija el efectivo inicial. Los gerentes y la recepción usan [[closing.addCash.button]] en Cierre de caja.',
      },
    ],
    searchWords: [
      'fondo de caja',
      'efectivo de inicio',
      'dinero en caja',
      'cambio',
      'fondo para cambio',
      'saldo inicial',
      'caja inicial',
      'base de caja',
      'sencillo',
    ],
  },
  expenses: {
    title: 'Registra un gasto',
    short:
      'Abre Más → Gastos, toca Nuevo, escribe el importe, elige una categoría y cómo se pagó, y toca Guardar gasto. El efectivo de la caja baja el efectivo esperado.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.expenses]].',
      'Toca [[common.new]].',
      'Escribe el [[expenses.amount]] y elige una [[expenses.category]] (el dueño puede añadir una [[expenses.newCategory]]). Toca «Ver las…» para ver todas.',
      'En [[expenses.paidBy]], elige [[expenses.methods.cash]], [[expenses.methods.card]] o [[expenses.methods.bank]].',
      'Elige la [[expenses.date]] y añade una [[expenses.note]].',
      'Si tu salón está dado de alta en impuestos y la factura muestra impuesto, activa el interruptor del impuesto y revisa el importe.',
      'Añade una [[receipts.photo]] si la tienes y toca [[expenses.save]].',
    ],
    problems: [
      {
        q: '¿Cómo borro un gasto equivocado?',
        a: 'Los gastos nunca se borran. El dueño lo abre y toca [[expenses.reverse]] con un motivo; queda registrado, marcado como revertido.',
      },
      {
        q: '¿Por qué dice que no hay suficiente efectivo en la caja?',
        a: 'La caja no puede pagar más de lo que tiene. Paga de otra forma, o registra primero el efectivo que pusiste con [[closing.addCash.button]] en Cierre de caja.',
      },
      {
        q: '¿Por qué no puedo elegir Efectivo?',
        a: 'El contador solo registra pagos con tarjeta y por banco; el efectivo de la caja es para el dueño, los gerentes y la recepción.',
      },
    ],
    searchWords: [
      'agregar gasto',
      'gastos',
      'egreso',
      'costo',
      'factura pagada',
      'alquiler',
      'renta',
      'luz',
      'electricidad',
      'salida de dinero',
    ],
  },
  'petty-cash': {
    title: 'Caja chica',
    short:
      'La caja chica es un pago pequeño directo de la caja, como té o productos de limpieza. La recepción abre Más → Caja chica, saca una foto del recibo y lo guarda; por encima del límite del dueño hace falta el PIN de un gerente o del dueño.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.pettyCash]] (el dueño y los gerentes tocan [[more.rows.expenses]]).',
      'Toca [[common.new]].',
      'Escribe el [[expenses.amount]] y elige una [[expenses.category]].',
      'En [[receipts.photoNeeded]], toca [[receipts.takePhoto]] o [[receipts.choosePhoto]].',
      'Añade una [[expenses.note]] y toca [[expenses.save]].',
      'Por encima del límite, un gerente o el dueño elige su nombre y escribe su PIN para aprobar.',
    ],
    problems: [
      {
        q: '¿Por qué Guardar está desactivado?',
        a: 'La recepción debe añadir una foto del recibo, un importe y una categoría.',
      },
      {
        q: '¿Por qué hace falta un PIN?',
        a: 'El importe supera el límite de caja chica que fijó el dueño en Más → [[more.rows.settings]] → [[more.rows.controls]]. Un gerente o el dueño lo aprueba con su PIN de cambio rápido.',
      },
      {
        q: '¿Por qué dice que no hay suficiente efectivo en la caja?',
        a: 'La caja chica sale de la caja, así que no puede ser más de lo que la caja tiene hoy.',
      },
    ],
    searchWords: [
      'gasto en efectivo',
      'gasto pequeno',
      'gastos menores',
      'pagar de la caja',
      'sacar de la caja',
      'dinero para te',
      'cafe',
      'limpieza',
      'caja menor',
    ],
  },
  'suppliers-bills': {
    title: 'Proveedores y facturas: añade una factura y págala',
    short:
      'Abre Más → Proveedores y facturas, toca Nueva factura, elige el proveedor, añade lo que se compró y guarda. Págala ahora o después; los artículos de stock entran en el stock.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.suppliersBills]].',
      'Toca [[purchases.newBill]]. El mismo botón está en [[more.rows.inventory]].',
      'En [[purchases.supplier]], elige el proveedor o toca [[purchases.newSupplier]].',
      'Escribe el [[purchases.invoiceRef]] y elige la [[purchases.billDate]].',
      'En [[purchases.payment.title]], elige [[purchases.payment.credit]] para pagar después, o cómo se pagó ahora.',
      'En [[purchases.lines]], añade cada artículo: [[purchases.addStockItem]] para productos que entran en el stock, [[purchases.addOtherLine]] para todo lo demás.',
      'Añade la [[purchases.photo]] y toca [[purchases.saveBill]].',
      'Para pagar después: abre la factura, toca [[purchases.pay]], escribe el [[purchases.amountPaid]], elige cómo y toca [[purchases.payAmount]].',
    ],
    problems: [
      {
        q: '¿Por qué no puedo pagar la factura?',
        a: 'El dueño o el contador registran los pagos a proveedores. Un gerente solo puede añadir facturas.',
      },
      {
        q: '¿Cómo deshago una factura equivocada?',
        a: 'El dueño toca [[purchases.reverse]] en una factura que todavía no tiene nada pagado. El stock que sumó vuelve a salir; la factura queda registrada.',
      },
    ],
    searchWords: [
      'factura de proveedor',
      'compra',
      'compras',
      'pagar proveedor',
      'distribuidor',
      'comprar stock',
      'compra a credito',
      'cuentas por pagar',
      'deuda con proveedor',
    ],
  },
  accounting: {
    title: 'Contabilidad: ganancias, balance y libros',
    short:
      'Contabilidad muestra cómo se forman los números: los ingresos, costos y resultado del mes, el impuesto cobrado, cada asiento del libro diario y el balance de comprobación. Los libros se escriben solos con cada venta, gasto y factura.',
    steps: [
      'Abre Más → [[more.rows.accounts]]. El contador abre la pestaña [[tabs.accountsTab]].',
      'En [[accounts.tabs.overview]], ve el efectivo esperado de hoy y el mes: [[accounts.revenue]], [[accounts.costs]] y [[accounts.result]].',
      '[[accounts.tips.owed]] muestra las propinas cobradas, reembolsadas y pagadas, y lo que aún se debe al personal.',
      'Abre [[accounts.tabs.journal]] para ver cada asiento y qué lo causó.',
      'Abre [[accounts.tabs.balance]] para ver el debe y el haber de cada cuenta. Debe decir [[accounts.balancedYes]].',
      'Abre [[accounts.tabs.history]] para ver quién hizo qué y los inicios de sesión.',
      'Para cerrar un mes terminado o exportar el libro mayor, toca [[accounts.months]].',
    ],
    problems: [
      {
        q: '¿Por qué no veo Contabilidad?',
        a: 'Solo el dueño y el contador ven los libros.',
      },
      {
        q: '¿Cómo corrijo un asiento equivocado?',
        a: 'Los asientos nunca se editan. Reembolsa la venta o revierte el gasto o la factura; la corrección se registra como un asiento nuevo.',
      },
    ],
    searchWords: [
      'perdidas y ganancias',
      'estado de resultados',
      'utilidad',
      'libros',
      'libro mayor',
      'libro diario',
      'balance',
      'contabilidad del salon',
      'ingresos',
      'beneficio',
    ],
  },
  'close-period': {
    title: 'Cierra un mes en los libros',
    short:
      'Cerrar un mes lo bloquea, así que ya no se puede registrar nada en él. Abre Contabilidad, toca Meses y luego Cerrar en un mes terminado.',
    steps: [
      'Abre Más → [[more.rows.accounts]] (el contador abre la pestaña [[tabs.accountsTab]]).',
      'Toca [[accounts.months]] arriba.',
      'Junto a un mes terminado, toca [[accounts.period.close]].',
      'Lee la nota y toca [[accounts.period.confirmClose]].',
      'Para exportar todo para tu contador, toca [[accounts.exportLedger]].',
      'Para volver a abrir un mes cerrado, el dueño toca [[accounts.period.reopen]], escribe un [[accounts.period.reason]] y toca [[accounts.period.confirmReopen]].',
    ],
    problems: [
      {
        q: '¿Por qué no veo Cerrar en este mes?',
        a: 'Solo se pueden cerrar los meses terminados. El mes actual espera hasta que termine.',
      },
      {
        q: '¿Por qué dice que los libros no cuadran?',
        a: 'Revisa primero [[accounts.tabs.balance]]; el debe y el haber deben ser iguales antes de cerrar el mes.',
      },
      {
        q: '¿Por qué una venta dice que el período está cerrado?',
        a: 'Ese mes está bloqueado. Usa la fecha de hoy o pide al dueño que vuelva a abrir el mes.',
      },
    ],
    searchWords: [
      'fin de mes',
      'cierre mensual',
      'bloquear mes',
      'cerrar libros',
      'cierre contable',
      'cierre de periodo',
      'reabrir mes',
      'exportar libro mayor',
    ],
  },
  'home-cash': {
    title: 'Efectivo de visitas a domicilio: Efectivo entregado',
    short:
      'El efectivo que un estilista cobra a domicilio queda a su nombre, no en la caja, hasta que lo entrega. El cierre lo muestra como “Con” y el nombre del estilista.',
    steps: [
      'Abre la pestaña [[nav.short.cashClosing]]. El dueño abre Más → [[more.rows.cashClosing]].',
      'Mira [[homeVisits.cash.title]]: quién tiene efectivo todavía y cuánto.',
      'Cuenta el efectivo que te da el estilista y toca [[homeVisits.cash.handedIn]].',
      'Si falta el efectivo de una visita, desmárcala.',
      'Confirma y pon el efectivo en la caja. Ya cuenta en el efectivo esperado de hoy.',
    ],
    problems: [
      {
        q: '¿Este efectivo cuenta en el efectivo esperado?',
        a: 'No hasta que se entrega. Entonces se suma a la caja de ese día.',
      },
      {
        q: '¿Y si no se entrega hoy?',
        a: 'Puedes cerrar el día igual. Sigue a nombre del estilista al día siguiente.',
      },
      {
        q: '¿Puedo recibir mi propio efectivo?',
        a: 'No, lo hace otra persona de recepción. Solo el dueño puede recibir el suyo.',
      },
      {
        q: 'El estilista ya volvió y yo registro el cobro. ¿Qué hago?',
        a: 'Al cobrar, activa [[homeVisits.pay.inDrawer]] y el efectivo entra directo en la caja.',
      },
    ],
    searchWords: [
      'efectivo entregado',
      'efectivo con el estilista',
      'efectivo a domicilio',
      'recoger efectivo del personal',
      'dinero que no esta en caja',
      'entregar efectivo',
    ],
  },
};
