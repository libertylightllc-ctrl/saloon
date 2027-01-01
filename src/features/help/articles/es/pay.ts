/** Spanish text of the "pay" help articles (Help A to Z, Part 3): the English articles in ../pay.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_PAY: HelpTexts = {
  payroll: {
    title: 'Calcula y paga la nómina',
    short:
      'Una vez al mes: calcula la nómina, revísala, apruébala y paga a cada persona en efectivo o por banco. En los EAU, para el personal que cobra por WPS también marcas cuando el banco lo ha enviado.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.payroll]]. Elige el mes arriba.',
      'Para añadir antes un bono, una deducción o un adelanto, toca [[payroll.adjustments]] y luego [[common.new]].',
      'Toca [[payroll.generate]]. Se suman el sueldo base, la comisión, los permisos, los bonos, las deducciones y los adelantos de cada persona.',
      'Revisa a cada persona. Si algo cambió desde entonces, toca [[payroll.regenerate]]. Si la nómina está desactualizada, un aviso arriba muestra la comisión de ahora y la de esta nómina.',
      'El dueño toca [[payroll.approve]]. Hasta entonces no hay nada en los libros.',
      'Toca a una persona y luego [[payroll.payBy.cash]] o [[payroll.payBy.bank]]. Para una transferencia bancaria puedes elegir el día en que salió.',
      'Solo EAU: para alguien marcado [[staff.wpsYes]], abre su recibo de sueldo y toca [[payroll.wpsMark]] cuando el banco haya enviado el sueldo. Entonces muestra [[payroll.wps.proven]].',
    ],
    problems: [
      {
        q: 'Ya pagué la comisión. ¿Se paga dos veces?',
        a: 'No. La comisión marcada como pagada en [[more.rows.commission]] queda fuera de la nómina de ese mes.',
      },
      {
        q: '¿Por qué no puedo aprobar la nómina?',
        a: 'Solo el dueño aprueba; el contador la calcula. Si los datos de sueldo cambiaron después de calcularla, toca primero [[payroll.regenerate]]. Antes de que termine el mes, usa [[payroll.early.approve]] y da un motivo.',
      },
      {
        q: '¿Por qué no puedo cambiar un mes aprobado?',
        a: '[[errors.payroll_approved]] Añade el bono o la deducción en el mes siguiente.',
      },
      {
        q: '¿Hay un archivo WPS para subir al banco?',
        a: 'No. Solo marcas cada sueldo por WPS cuando el banco lo ha enviado. Guarda el papel del banco en tu local. WPS solo aparece para salones en los EAU; en otros países pagas y descargas cada recibo de sueldo en PDF.',
      },
      {
        q: '¿Por qué la comisión es distinta en otras pantallas?',
        a: 'La nómina guarda las cifras del momento en que se calculó. [[more.rows.commission]] e Informes cuentan todas las ventas hasta ahora. Toca [[payroll.regenerate]].',
      },
    ],
    searchWords: [
      'sueldo',
      'sueldos',
      'salario',
      'pagar al personal',
      'pagar sueldos',
      'recibo de sueldo',
      'colilla de pago',
      'WPS',
      'pago mensual',
      'adelanto',
      'bono',
      'planilla',
      'nomina desactualizada',
      'comision distinta',
    ],
  },
  commission: {
    title: 'Fija la comisión de un empleado',
    short:
      'Cada empleado tiene un solo porcentaje de comisión en su ficha. Lo gana en los servicios que hace, después del descuento y sin impuestos, y se suma en [[more.rows.commission]].',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.staff]].',
      'Toca a la persona.',
      'Toca [[common.edit]].',
      'Escribe el [[staff.fields.commission]], por ejemplo 30.',
      'Toca [[common.save]].',
      'La comisión cuenta en cada venta donde se elige a esa persona como empleado del servicio.',
    ],
    problems: [
      {
        q: '¿Por qué no puedo cambiar la comisión?',
        a: 'Solo el dueño edita las fichas del personal. El número debe estar entre 0 y 100.',
      },
      {
        q: '¿Por qué no hay comisión en una propina, un paquete o una membresía?',
        a: 'Toda la propina es para el empleado, así que no lleva comisión. Nadie gana comisión por paquetes y membresías.',
      },
      {
        q: '¿Puedo poner porcentajes distintos para distintos servicios?',
        a: 'No. Hay un porcentaje por persona. Puedes pagar algo extra como bono en [[payroll.adjustments]].',
      },
    ],
    searchWords: [
      'porcentaje de comision',
      'porcentaje',
      'comisiones',
      'incentivo',
      'parte del empleado',
      'ganancias',
      'cuanto gana',
      'comision del barbero',
      'comision de la estilista',
    ],
  },
  'my-pay': {
    title: 'Mi pago: lo que ve un empleado',
    short:
      'Mi pago muestra tu comisión y tus propinas de este mes, cualquier adelanto, bono o deducción, y tus recibos de sueldo cuando el dueño aprueba un mes.',
    steps: [
      'Toca [[tabs.pay]] abajo.',
      'Arriba, ves [[myPay.commission]], [[myPay.advances]] y [[myPay.tips]].',
      'En [[myPay.thisMonth]], ves cada bono, deducción o adelanto.',
      'En [[myPay.payslips]], toca un mes para ver el recibo de sueldo completo.',
      'Toca [[payroll.slip.download]] para guardar una copia.',
      'Para tus ventas, abre [[tabs.more]] y toca [[more.rows.myReport]].',
    ],
    problems: [
      {
        q: '¿Dónde está la comisión que me pagaron?',
        a: 'Cuando la comisión se paga aparte, [[myPay.title]] muestra el importe y el día del pago.',
      },
      {
        q: '¿Por qué no veo un recibo de sueldo?',
        a: 'Tus recibos de sueldo aparecen cuando el dueño aprueba un mes.',
      },
      {
        q: '¿Por qué mi comisión parece baja?',
        a: 'La comisión cuenta solo en los servicios donde te eligen en la venta, después del descuento y sin impuestos. Pide a la recepción que te elija en cada servicio.',
      },
      {
        q: '¿Por qué no veo Mi pago?',
        a: 'Mi pago es solo para los accesos de empleados. El dueño y el contador ven el pago de todos en [[more.rows.payroll]].',
      },
    ],
    searchWords: [
      'mi sueldo',
      'mi salario',
      'mi comision',
      'recibo de sueldo',
      'colilla',
      'mis propinas',
      'cuanto gano',
      'cuanto me toca',
      'mis ganancias',
    ],
  },
  attendance: {
    title: 'Registra la entrada y la salida',
    short:
      'Los empleados y la recepción registran la entrada en Inicio. El dueño y los gerentes pueden registrarla por cualquiera en Asistencia, y corregir una salida olvidada.',
    steps: [
      'En [[tabs.home]], busca [[attendance.myDay]] y toca [[attendance.clockIn]] al empezar.',
      '¿Sales un rato? Toca [[attendance.startBreak]] y luego [[attendance.endBreak]] cuando vuelvas.',
      'Al final del día, toca [[attendance.clockOut]] y confirma.',
      'Dueño o gerente: abre [[tabs.more]] y toca [[more.rows.attendance]] para ver quién está, quién llegó tarde o quién libra hoy.',
      'Toca el botón junto a una persona para registrar por ella, escribe la [[attendance.time]] y confirma.',
      'En las salidas olvidadas, toca [[attendance.missed.fix]] y escribe cuándo se fue.',
    ],
    problems: [
      {
        q: '¿Por qué no veo Mi día en Inicio?',
        a: 'Aparece para los empleados y la recepción que tienen una ficha de personal en esta sucursal. El dueño y los gerentes usan [[more.rows.attendance]].',
      },
      {
        q: 'Registré la salida por error. ¿Qué hago?',
        a: 'Toca [[attendance.backToWork]]. Tu día sigue, y el tiempo fuera cuenta como descanso.',
      },
      {
        q: '¿Por qué la recepción necesita un PIN para registrar la entrada de otra persona?',
        a: 'Registrar por otra persona necesita el PIN de un gerente o del dueño, para que nadie fiche por un amigo.',
      },
    ],
    searchWords: [
      'fichar',
      'fichaje',
      'marcar entrada',
      'marcar salida',
      'checar',
      'hoja de horas',
      'llegar tarde',
      'retraso',
      'asistencia',
      'descanso',
      'pausa',
    ],
  },
  'leave-request': {
    title: 'Pide un permiso',
    short:
      'Pide un permiso en Más → Permisos. El dueño o un gerente lo aprueba, y recibes un aviso con la respuesta.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.leave]].',
      'Si ves pestañas, toca [[leave.tabs.mine]]. Aquí aparecen tus días usados y los que te quedan.',
      'Toca [[leave.request]].',
      'Elige el [[leave.fields.type]] y la fecha [[leave.fields.from]].',
      'Elige [[leave.fields.length]]. Para más de un día, elige la fecha [[leave.fields.to]].',
      'Añade una [[leave.fields.note]] si quieres y toca [[leave.request]].',
    ],
    problems: [
      {
        q: '¿Por qué no puedo enviar mi solicitud?',
        a: '[[errors.leave_overlaps]] O las fechas están fuera de tu tiempo en el salón o a más de un año.',
      },
      {
        q: '¿Cómo retiro una solicitud?',
        a: 'Ábrela y toca [[leave.withdraw]] mientras siga [[leave.status.requested]].',
      },
      {
        q: '¿Por qué un gerente no puede aprobar su propio permiso?',
        a: 'El permiso de un gerente lo decide el dueño.',
      },
    ],
    searchWords: [
      'dia libre',
      'dias libres',
      'vacaciones',
      'feriado',
      'baja por enfermedad',
      'incapacidad',
      'licencia',
      'tiempo libre',
      'pedir vacaciones',
      'ausencia',
    ],
  },
  'leave-approve': {
    title: 'Aprueba permisos y fija los tipos de permiso',
    short:
      'Las solicitudes de permiso esperan en Más → Permisos. El dueño fija los tipos de permiso y los días por año de cada persona.',
    steps: [
      'Abre [[tabs.more]], toca [[more.rows.leave]] y luego [[leave.tabs.requests]].',
      'Toca una solicitud. Revisa el [[leave.fields.pay]] y añade una [[leave.fields.note]] si quieres.',
      'Toca [[leave.approve]] o [[leave.decline]]. La persona recibe un aviso.',
      'Si tiene citas esos días, toca [[leave.bookingsButton]] y mueve cada una.',
      'Para añadir tú un permiso, toca [[leave.tabs.branch]] y luego [[leave.add]].',
      'Dueño: para fijar los tipos, abre [[tabs.more]] → [[more.rows.settings]], toca [[more.rows.leaveTypes]] y luego [[leave.settings.add]] o toca un tipo.',
      'Dueño: para fijar los días por año, abre [[more.rows.staff]], toca a la persona y toca [[leave.allowance.button]].',
    ],
    problems: [
      {
        q: '¿Por qué no puedo cambiar el sueldo de un permiso?',
        a: '[[errors.leave_pay_approved]]',
      },
      {
        q: '¿Por qué no puedo aprobar mi propio permiso?',
        a: 'El permiso de un gerente lo decide el dueño.',
      },
      {
        q: '¿Por qué no veo Tipos de permiso?',
        a: 'Solo el dueño fija los tipos de permiso y el año de permisos.',
      },
    ],
    searchWords: [
      'aprobar vacaciones',
      'solicitud de permiso',
      'baja por enfermedad',
      'vacaciones anuales',
      'dias libres',
      'saldo de vacaciones',
      'licencia',
      'rechazar permiso',
      'ausencias',
    ],
  },
  approvals: {
    title: 'Aprobaciones: lo que espera al dueño',
    short:
      'Lo que te espera aparece en Inicio, en Requiere atención. Aprobaciones es el registro del mes de cada aprobación con PIN y de cada acción por encima del límite, con nombres y motivos.',
    steps: [
      'Abre [[tabs.home]] y mira en [[home.needsAttention]]: cierres de caja, nómina, stock, facturas y más cosas que te esperan.',
      'Las solicitudes de permiso esperan en [[more.rows.leave]], en [[leave.tabs.requests]].',
      'Las entregas que esperan precios aparecen en [[deliveries.title]].',
      'Para ver lo que se permitió, abre [[tabs.more]] y toca [[more.rows.approvals]].',
      'Elige el mes arriba.',
      'Cada línea muestra quién pidió, quién aprobó con su PIN y el motivo. Toca una venta para abrirla.',
    ],
    problems: [
      {
        q: '¿Por qué a la recepción le sale [[errors.approval_needed]]?',
        a: 'Llegó a su límite, por ejemplo con un descuento grande o un reembolso. Un gerente o el dueño escribe su PIN de cambio rápido en ese dispositivo.',
      },
      {
        q: '¿Por qué dice que aquí nadie puede aprobar?',
        a: 'Primero, el dueño o un gerente de la sucursal fija un PIN de cambio rápido en Más → [[more.yourAccount]] → [[more.rows.pin]].',
      },
      {
        q: '¿Por qué no veo Aprobaciones?',
        a: 'Solo lo ven el dueño y los gerentes; un gerente ve su propia sucursal.',
      },
    ],
    searchWords: [
      'aprobacion con PIN',
      'aprobacion del gerente',
      'pendientes',
      'me espera',
      'autorizar',
      'autorizaciones',
      'permitir',
      'por aprobar',
    ],
  },
  'pay-commission': {
    title: 'Marcar la comisión como pagada',
    short:
      'Mira las ventas y la comisión de cada persona por día y mes, y marca un mes como pagado. Un mes se paga una sola vez, aquí o en una nómina.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.commission]].',
      'Elige el mes.',
      'Toca [[commission.markPaid]] junto a la persona.',
      'Elige efectivo o banco y confirma. El efectivo sale hoy de la caja.',
      'La persona lo ve en su [[myPay.title]].',
    ],
    problems: [
      {
        q: '¿Por qué no puedo marcar este mes como pagado?',
        a: 'El mes debe haber terminado. A quien ya se fue puedes pagarle de inmediato. Si muestra [[commission.inPayroll]], lo paga la nómina.',
      },
      {
        q: 'Marqué a la persona equivocada',
        a: 'El dueño toca [[commission.undo]] y escribe un motivo. Los dos registros se conservan.',
      },
      {
        q: 'Dice que las ventas cambiaron después del pago',
        a: 'Se reembolsó o agregó una venta después. Revisa el importe nuevo y arregla la diferencia con la persona.',
      },
      {
        q: 'La nómina muestra otra comisión. ¿Por qué?',
        a: 'Se calculó antes de las últimas ventas. Abre [[more.rows.payroll]] y toca [[payroll.regenerate]]. Hasta entonces no se puede aprobar.',
      },
    ],
    searchWords: ['pagar comisión', 'comisión pagada', 'comisión diaria', 'comisión por día', 'comisión del barbero'],
  },
};
