/** Spanish text of the "prepaid" help articles (Help A to Z, Part 3): the English articles in ../prepaid.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_PREPAID: HelpTexts = {
  'sell-package': {
    title: 'Vende un paquete a un cliente',
    short:
      'Los paquetes se venden en Venta, como un servicio: añade el paquete, elige el cliente y guarda la venta.',
    steps: [
      'Abre [[tabs.sale]].',
      'Toca [[sale.tabs.prepaid]] arriba.',
      'En [[prepaid.packages.title]], toca [[common.add]] en el paquete.',
      'Toca [[sale.checkout]].',
      'En [[sale.customer]], elige el cliente. Un paquete siempre pertenece a un cliente.',
      'Elige cómo paga y toca [[sale.save]].',
    ],
    problems: [
      {
        q: '¿Por qué no veo Paquetes y membresías en Venta?',
        a: 'Aparece cuando tu salón tiene un paquete o una membresía para vender. El dueño los crea en Más → [[more.rows.packages]].',
      },
      {
        q: '¿Por qué no puedo guardar la venta?',
        a: 'Un paquete necesita un cliente: elige uno en [[sale.customer]] o agrega ahí un cliente nuevo.',
      },
    ],
    searchWords: [
      'vendo paquete',
      'vender paquetes',
      'vendo paquetes',
      'vender paquete',
      'bono',
      'bono de sesiones',
      'pack',
      'curso',
      'sesiones',
      'prepago',
      'vender sesiones',
      'promocion de sesiones',
      'paquete a cliente',
    ],
  },
  'make-package': {
    title: 'Crea un paquete (dueño)',
    short:
      'Un paquete es un número de sesiones vendidas por adelantado a un solo precio, por ejemplo 5 cortes. El dueño lo crea en Más → Paquetes.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.packages]] (en [[tabs.customers]]).',
      'Toca [[common.new]].',
      'Escribe el [[prepaid.packages.name]].',
      'En [[prepaid.packages.servicesAndSessions]], marca cada servicio y pon cuántas sesiones da.',
      'Escribe el [[services.fields.price]] que paga el cliente por todo el paquete. El resumen muestra cuánto ahorra.',
      'En [[prepaid.form.validity]], elige cuántos meses dura, o [[prepaid.common.noExpiry]].',
      'Activa [[prepaid.packages.allowSharing]] si la familia o los amigos pueden usar las sesiones. Con más de una sucursal, elige dónde se vende.',
      'Si quieres, escribe las [[prepaid.memberships.terms]]: tus reglas, que salen en el recibo y en la tarjeta del cliente.',
      'Toca [[common.save]]. Ahora aparece en Venta, en [[sale.tabs.prepaid]].',
    ],
    problems: [
      {
        q: '¿Por qué no veo Paquetes en Más?',
        a: 'Solo el dueño crea paquetes.',
      },
      {
        q: '¿Por qué Guardar está desactivado?',
        a: 'Un paquete necesita un nombre, al menos un servicio y un precio.',
      },
      {
        q: 'Cambié un paquete. ¿Cambia también para los clientes que lo compraron?',
        a: 'No. Los cambios se aplican solo a las ventas nuevas; los clientes conservan lo que pagaron.',
      },
      {
        q: '¿Cómo veo quién lo tiene ahora?',
        a: 'Toca la línea que dice cuántos hay activos en su tarjeta: muestra los clientes y lo que le queda a cada uno. La lista completa está en Más → [[more.rows.reports]] → [[reports.types.prepaid]].',
      },
      {
        q: '¿Se puede usar en una visita a domicilio?',
        a: 'Sí, mientras [[homeVisits.prepaid.atHome]] esté activado. El cliente paga entonces solo el desplazamiento. Lo ya vendido conserva su regla.',
      },
      {
        q: '¿Un paquete puede ser solo para perros pequeños?',
        a: 'Sí, en un salón de mascotas. Debajo de cada servicio, toca los tamaños que incluye. Si no eliges ninguno, vale para todos.',
      },
    ],
    searchWords: [
      'crear paquete',
      'nuevo paquete',
      'bono',
      'pack de sesiones',
      'curso de tratamientos',
      'sesiones prepagadas',
      'promocion',
      'combo',
    ],
  },
  'use-package': {
    title: 'Usa una sesión de un paquete al cobrar',
    short:
      'Añade el servicio como siempre, elige el cliente al cobrar y toca Usar paquete en ese servicio. La sesión se descuenta del paquete y el servicio no cuesta nada.',
    steps: [
      'Abre [[tabs.sale]] y añade el servicio que se va a hacer el cliente.',
      'Toca [[sale.checkout]].',
      'En [[sale.customer]], elige el cliente que tiene el paquete (o alguien con quien lo comparte).',
      'Debajo del servicio, toca [[prepaid.packages.use]]. Muestra cuántas sesiones quedan.',
      'Toca [[sale.save]]. El recibo muestra cuántas sesiones quedan.',
    ],
    problems: [
      {
        q: '¿Por qué no veo Usar paquete?',
        a: 'Elige primero el cliente. El botón solo aparece para un servicio que incluye el paquete, mientras le queden sesiones y no haya vencido.',
      },
      {
        q: 'Se usó una sesión por error. ¿Cómo la devuelvo?',
        a: 'El dueño o un gerente abre la página del cliente, busca el paquete y devuelve la sesión ([[prepaid.packages.returnSession]]).',
      },
      {
        q: '¿Por qué un empleado no puede cobrar?',
        a: 'Un empleado solo cobra cuando el dueño lo activa en Más → [[more.rows.settings]] → [[more.rows.controls]].',
      },
      {
        q: '¿Cómo sé qué tiene prepagado el cliente?',
        a: 'Arriba en [[tabs.sale]], toca [[sale.chooseCustomer]]. Los servicios que tiene prepagados dicen [[sale.prepaid]] y cuántos quedan. Al cobrar, [[prepaid.checkout.useFirst]] marca el que conviene usar primero; lo tocas tú.',
      },
    ],
    searchWords: [
      'canjear paquete',
      'usar sesion',
      'descontar sesion',
      'visita del paquete',
      'sesion prepagada',
      'gratis con paquete',
      'usar bono',
      'gastar sesion',
    ],
  },
  'make-membership': {
    title: 'Crea una membresía (dueño)',
    short:
      'Una membresía es un plan mensual: un número fijo de visitas, visitas ilimitadas o un % de descuento. El dueño la crea en Más → Membresías, con cuota de alta, meses mínimos, días de pausa y condiciones opcionales.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.memberships]].',
      'Toca [[common.new]] y escribe el [[prepaid.memberships.name]].',
      'Elige los [[prepaid.memberships.servicesItCovers]] y escribe el [[prepaid.memberships.monthlyPrice]].',
      'En [[prepaid.memberships.whatItGives]], elige [[prepaid.memberships.visitsPerMonth]], [[prepaid.common.unlimited]] o [[prepaid.common.percentOff]], y escribe el número.',
      'Fija el [[prepaid.memberships.graceDays]]: cuántos días sigue funcionando con un pago atrasado. Elige si quieres [[prepaid.memberships.carryOver]].',
      'Si quieres: [[prepaid.memberships.joiningFee]], [[prepaid.memberships.minMonths]], [[prepaid.memberships.maxPause]] y [[prepaid.memberships.terms]]. Para Ilimitado, fija [[prepaid.memberships.dailyLimit]].',
      'Toca [[common.save]]. Ahora aparece en Venta, en [[sale.tabs.prepaid]].',
    ],
    problems: [
      {
        q: '¿Por qué la recepción no puede pausar una membresía?',
        a: 'Solo el dueño y los gerentes pausan, y solo cuando el plan tiene días de pausa al año.',
      },
      {
        q: '¿Por qué Guardar está desactivado?',
        a: 'Una membresía necesita un nombre, al menos un servicio y un precio mensual.',
      },
      {
        q: 'Cambié una membresía. ¿Cambia también para los miembros actuales?',
        a: 'No. Los cambios se aplican solo a las ventas nuevas.',
      },
      {
        q: '¿Cómo veo quién lo tiene ahora?',
        a: 'Toca la línea que dice cuántos hay activos en su tarjeta: muestra los clientes y lo que le queda a cada uno. La lista completa está en Más → [[more.rows.reports]] → [[reports.types.prepaid]].',
      },
      {
        q: '¿Se puede usar en una visita a domicilio?',
        a: 'Sí, mientras [[homeVisits.prepaid.atHome]] esté activado. El cliente paga entonces solo el desplazamiento. Lo ya vendido conserva su regla.',
      },
    ],
    searchWords: [
      'crear membresia',
      'plan mensual',
      'suscripcion',
      'plan de socios',
      'socio',
      'cuota de alta',
      'plan ilimitado',
      'mensualidad',
      'membrecia',
    ],
  },
  'sell-membership': {
    title: 'Vende una membresía y cobra el pago mensual',
    short:
      'Véndela en Venta como un paquete: añade la membresía, elige el cliente y guarda la venta. Cada mes, cobra el pago al cobrar con Pagar membresía. Nada se cobra automáticamente.',
    steps: [
      'Abre [[tabs.sale]] y toca [[sale.tabs.prepaid]].',
      'En [[prepaid.memberships.title]], toca [[common.add]] en la membresía. La cuota de alta, si la hay, se suma al primer mes.',
      'Toca [[sale.checkout]], elige el cliente en [[sale.customer]], elige cómo paga y toca [[sale.save]].',
      'Cada mes: cuando el pago vence en menos de una semana, o está atrasado, elige el cliente al cobrar y toca [[prepaid.checkout.payMembership]].',
      'Toca [[sale.save]]. La página del cliente muestra la fecha del próximo pago en [[prepaid.common.nextPayment]].',
    ],
    problems: [
      {
        q: '¿Por qué no puedo vendérsela a este cliente?',
        a: 'El cliente necesita primero un número de teléfono, porque los recordatorios van por WhatsApp. Abre su página, toca [[common.edit]] y añádelo.',
      },
      {
        q: '¿Por qué dice que la membresía está en pausa?',
        a: 'El pago mensual está atrasado y pasaron los días de gracia. Cobra el pago con [[prepaid.checkout.payMembership]] y vuelve a funcionar.',
      },
      {
        q: '¿Cómo le recuerdo al cliente que pague?',
        a: 'Abre la página del cliente. Cuando el pago está cerca, la membresía muestra [[home.tomorrow.send]], que abre WhatsApp con el mensaje.',
      },
    ],
    searchWords: [
      'vender membresia',
      'vendo membresia',
      'vender membresias',
      'vendo membresias',
      'vender suscripcion',
      'pago mensual',
      'mensualidad',
      'renovar membresia',
      'cuota mensual',
      'cobrar membresia',
      'pagar membresia',
      'hacerse socio',
      'membrecia',
    ],
  },
  'pause-membership': {
    title: 'Pausa o cancela una membresía',
    short:
      'Abre la página del cliente y usa los botones de su membresía: Pausar mueve el próximo pago más adelante; Cancelar membresía hace que deje de renovarse.',
    steps: [
      'Abre [[tabs.customers]] y toca al cliente.',
      'Busca la membresía en [[prepaid.memberships.title]].',
      'Para pausar: toca [[prepaid.pause.button]], escribe los [[prepaid.pause.days]] y toca [[prepaid.pause.button]]. El próximo pago se mueve esos días más adelante.',
      'Para cancelar: toca [[prepaid.memberships.cancel]] y escribe un motivo. El mes ya pagado dura hasta su final.',
      'Para devolver también este mes, activa [[prepaid.memberships.refundThisMonth]] y elige cómo se devuelve el dinero.',
      'Toca el botón rojo para confirmar.',
    ],
    problems: [
      {
        q: '¿Por qué no veo Pausar?',
        a: 'Solo el dueño y los gerentes pausan, solo mientras la membresía está al día, y solo si el plan tiene días de pausa al año y quedan algunos este año.',
      },
      {
        q: '¿Por qué no puedo cancelar?',
        a: 'Si todavía no se cumplieron los meses mínimos, solo el dueño puede cancelar, con un motivo. La recepción solo puede cancelar devolviendo el dinero de este mes, con el PIN de un gerente o del dueño.',
      },
    ],
    searchWords: [
      'congelar membresia',
      'suspender membresia',
      'parar membresia',
      'terminar suscripcion',
      'dar de baja',
      'pausa por viaje',
      'cancelar plan',
      'anular membresia',
    ],
  },
  'member-card': {
    title: 'La tarjeta del cliente: enlace, QR y tarjeta para imprimir',
    short:
      'Un cliente con un paquete, una membresía o fidelización recibe una tarjeta digital gratis: un enlace privado con un código QR que siempre muestra lo que le queda. Envíala por WhatsApp o imprímela desde la página del cliente.',
    steps: [
      'Abre [[tabs.customers]] y toca al cliente.',
      'Baja hasta [[prepaid.member.cardLink]] (debajo de sus paquetes y membresías, o de la fidelización).',
      'Toca [[card.send]] para enviar el enlace por WhatsApp, o [[card.open]] para verla. El mensaje va en el idioma del cliente cuando el salón lo conoce.',
      'Toca [[card.print]] para una tarjeta que puedes imprimir y entregar.',
      'El cliente puede guardarla en su teléfono: abre el enlace y lo añade a la pantalla de inicio.',
      'Cuando el personal con sesión iniciada escanea el QR, se abre la página del cliente.',
    ],
    problems: [
      {
        q: '¿Por qué no veo Enlace de la tarjeta?',
        a: 'Aparece para un cliente con un paquete o una membresía vigente, o cuando la fidelización está activa. Solo lo ven el dueño, los gerentes y la recepción.',
      },
      {
        q: 'El enlace se compartió con la persona equivocada. ¿Qué hago?',
        a: 'Toca [[card.newLink]]. El enlace anterior deja de funcionar; envía el nuevo.',
      },
      {
        q: '¿Se puede guardar en Apple Wallet o Google Wallet?',
        a: 'No. Es una página web; el cliente la añade a la pantalla de inicio de su teléfono.',
      },
      {
        q: '¿La tarjeta también va en el recibo?',
        a: 'Sí: un enlace en WhatsApp y en pantalla, y un pequeño código QR en papel y PDF. El dueño puede quitarlo en Más → [[more.rows.settings]] → [[more.rows.branch]] con [[branch.cardOnReceipts]].',
      },
    ],
    searchWords: [
      'tarjeta de fidelidad',
      'tarjeta de socio',
      'tarjeta de membresia',
      'codigo qr',
      'tarjeta digital',
      'enlace de tarjeta',
      'imprimir tarjeta',
      'carnet',
    ],
  },
  loyalty: {
    title: 'Activa la fidelización: sellos o puntos (dueño)',
    short:
      'En Más → Fidelización, el dueño elige una tarjeta de sellos (compra un número de servicios y el siguiente es gratis o con descuento), puntos por dinero gastado, o ambos.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.loyalty]].',
      'En [[prepaid.loyalty.type]], elige [[prepaid.loyalty.stampCard]], [[prepaid.loyalty.points]], [[prepaid.loyalty.stampsAndPoints]] o [[prepaid.loyalty.off]].',
      'Para sellos: fija [[prepaid.loyalty.stampsForReward]], la [[prepaid.loyalty.reward]] ([[prepaid.loyalty.freeService]] o [[prepaid.common.percentOff]]) y los [[prepaid.loyalty.servicesThatEarn]].',
      'Para puntos: fija [[prepaid.loyalty.earnPoints]] y [[prepaid.loyalty.forEvery]], luego [[prepaid.loyalty.pointsForReward]] y [[prepaid.loyalty.rewardValue]].',
      'Si quieres, fija cuándo vencen los sellos o puntos y el [[prepaid.loyalty.minimumPoints]].',
      'Revisa [[prepaid.loyalty.preview]] y toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Por qué no puedo guardar?',
        a: 'Una tarjeta de sellos necesita al menos un servicio que dé sellos.',
      },
      {
        q: '¿Los clientes pierden sellos si cambio las reglas?',
        a: 'No. Los cambios se aplican desde ahora; los sellos y puntos ya ganados se mantienen.',
      },
      {
        q: '¿Cómo gana un cliente?',
        a: 'Elige el cliente al cobrar. Los sellos y puntos se suman al guardar la venta.',
      },
      {
        q: '¿Qué evita que los puntos caduquen?',
        a: 'Cualquier compra, también solo un producto. Una visita se cuenta solo cuando se hace un servicio.',
      },
    ],
    searchWords: [
      'tarjeta de sellos',
      'puntos',
      'programa de fidelidad',
      'programa de lealtad',
      'lealtad',
      'corte gratis',
      'decimo corte gratis',
      'sistema de puntos',
      'recompensas',
      'premios',
    ],
  },
  'use-reward': {
    title: 'Usa una recompensa o puntos al cobrar',
    short:
      'Elige el cliente al cobrar. Cuando hay una recompensa de sellos lista, toca Usar recompensa en el servicio; para gastar puntos, elige cuántas recompensas en Usar puntos.',
    steps: [
      'Abre [[tabs.sale]], añade los servicios y toca [[sale.checkout]].',
      'En [[sale.customer]], elige el cliente. Aparecen sus sellos y puntos.',
      '¿Recompensa de sellos lista? En [[prepaid.checkout.useReward]], toca el servicio al que se aplica.',
      'Puntos: la línea dice cuánto valen. Junto a [[prepaid.checkout.usePoints]], toca + para descontar recompensas enteras de la cuenta, o toca [[prepaid.checkout.useMaximum]] para descontar lo máximo que permite esta cuenta.',
      'Toca [[sale.save]]. El recibo muestra los sellos y puntos que quedan, y cuánto valen los puntos.',
    ],
    problems: [
      {
        q: '¿Por qué no veo Usar recompensa?',
        a: 'El cliente necesita suficientes sellos, y el servicio debe ser uno que da sellos (una unidad, no pagada ya con un paquete o una membresía).',
      },
      {
        q: '¿Por qué no puedo usar sus puntos?',
        a: 'Los puntos se descuentan solo en recompensas enteras, y solo cuando el cliente tiene el mínimo de puntos que fijó el dueño.',
      },
      {
        q: '¿Cómo añado un sello que le faltó al cliente?',
        a: 'En la página del cliente, en [[prepaid.loyalty.title]], toca [[prepaid.loyalty.addStamps]]. El dueño y los gerentes dan un motivo; la recepción necesita el PIN de un gerente o del dueño.',
      },
    ],
    searchWords: [
      'canjear recompensa',
      'servicio gratis',
      'gastar puntos',
      'canjear puntos',
      'premio de sellos',
      'descuento de fidelidad',
      'usar sellos',
      'corte gratis',
    ],
  },
  'gift-cards': {
    title: 'Vende y usa una tarjeta regalo',
    short:
      'Vende una tarjeta regalo en Venta como Artículo personalizado, por cualquier importe; el cliente recibe un código. Para usarla, escribe el código al cobrar en Pagar con tarjeta regalo.',
    steps: [
      'Para vender: abre Más → [[more.rows.giftCards]] y toca [[giftCards.sell]] (o en [[tabs.sale]], toca [[sale.customItem]] y elige [[sale.customKinds.gift_card]]).',
      'Escribe el [[giftCard.amount]]. Si es un regalo, añade de quién es, para quién y un mensaje si quieres; se ven en la página de la tarjeta regalo. Toca [[sale.addToBasket]].',
      'Toca [[sale.checkout]], cobra y toca [[sale.save]]. Dale al cliente el código que aparece, o toca [[giftCards.sendCard]]. El código y un código QR también se imprimen en el recibo.',
      'Para usarla: en [[sale.checkout]], escribe el código en [[giftCard.name]] → [[giftCard.payWith]] y toca [[giftCard.check]].',
      'La tarjeta paga hasta lo que le queda. Paga el resto de otra forma y toca [[sale.save]].',
      'Para ver todas las tarjetas y lo que les queda, abre Más → [[more.rows.giftCards]] y busca por código, cliente o teléfono.',
    ],
    problems: [
      {
        q: '¿Sirven aquí las tarjetas regalo de mi app anterior?',
        a: 'Sí, cuando el dueño las haya importado en [[more.rows.bringData]]. Escribe el código antiguo en [[giftCard.name]] → [[giftCard.payWith]].',
      },
      {
        q: '¿Por qué la venta de la tarjeta regalo no tiene impuestos?',
        a: 'El impuesto se cobra cuando la tarjeta se usa en servicios o productos, no cuando se vende.',
      },
      {
        q: '¿Por qué dice que no encuentra el código?',
        a: 'Revisa el código en el recibo. Una tarjeta ya gastada muestra que no le queda nada.',
      },
      {
        q: '¿Por qué no puedo reembolsar una tarjeta regalo?',
        a: 'Una tarjeta regalo se reembolsa entera, y solo antes de usar nada de ella.',
      },
      {
        q: '¿Caduca una tarjeta regalo?',
        a: 'Solo si el dueño lo activa: Más → [[more.rows.giftCards]], en cuánto duran las tarjetas regalo. Cuenta para las vendidas después. El dinero sigue en una tarjeta caducada, y el dueño puede darle una nueva fecha final. Consulta antes la ley de tu país.',
      },
    ],
    searchWords: [
      'vale',
      'vale regalo',
      'cupon',
      'certificado de regalo',
      'gift card',
      'saldo a favor',
      'saldo de tarjeta regalo',
      'canjear tarjeta regalo',
      'bono regalo',
    ],
  },
  'gift-card-page': {
    title: 'La página de la tarjeta regalo',
    short:
      'Cada tarjeta regalo tiene su propia página privada con el código, lo que queda y el mensaje. Envíala por WhatsApp desde la venta o desde Más → Tarjetas regalo.',
    steps: [
      'Justo después de vender la tarjeta, toca [[giftCards.sendCard]]. WhatsApp se abre con el mensaje; tú eliges quién la recibe.',
      'Más tarde: abre [[tabs.more]] y toca [[more.rows.giftCards]], y busca la tarjeta.',
      'Toca [[sale.sendWhatsApp]] para enviarla, o [[giftCards.open]] para ver la página como la ve la persona.',
      'La página muestra el código, lo que queda, de quién y para quién es, y el último día si lo tiene. El código QR del recibo abre la misma página.',
      '¿La enviaste a la persona equivocada? El dueño o un gerente toca [[giftCards.newCode]] y da un motivo. El dinero sigue ahí; el código y el enlace anteriores dejan de funcionar.',
      'Si la tarjeta tiene fecha final, el dueño puede cambiarla con [[prepaid.packages.newEndDate]] o tocar [[giftCards.removeEnd]].',
    ],
    problems: [
      {
        q: '¿Saloqo envía sola la tarjeta regalo?',
        a: 'No. La envía el personal, o el cliente la abre con el código QR del recibo.',
      },
      {
        q: '¿Alguien puede encontrar la página en Google?',
        a: 'No. El enlace no se puede adivinar y se pide a los buscadores que no lo muestren. Pero quien tiene el enlace ve el código, así que debe mantenerse en privado.',
      },
      {
        q: '¿Una tarjeta vendida antes no tiene página?',
        a: 'También la tiene. Ábrela en [[more.rows.giftCards]]. Las tarjetas vendidas antes nunca reciben fecha final.',
      },
    ],
    searchWords: [
      'enlace tarjeta regalo',
      'pagina tarjeta regalo',
      'enviar tarjeta regalo',
      'tarjeta regalo whatsapp',
      'qr tarjeta regalo',
      'ampliar tarjeta regalo',
      'tarjeta regalo caducada',
    ],
  },
  'prepaid-report': {
    title: 'Informe Prepagos y fidelización',
    short:
      'Un solo informe muestra cada cliente con un paquete, membresía, tarjeta regalo o puntos, lo que le queda a cada uno y, para el dueño y el contador, lo que el salón aún debe. Es a día de hoy y de todas las sucursales.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.reports]] (el contador: [[tabs.reportsTab]]).',
      'Toca [[reports.types.prepaid]] arriba.',
      'Elige [[prepaid.report.sections.packages]], [[prepaid.report.sections.memberships]], [[prepaid.report.sections.gift_cards]] o [[prepaid.report.sections.points]].',
      '[[prepaid.report.sections.packages]]: primero los que terminan en 30 días. [[prepaid.report.sections.memberships]]: primero las vencidas, luego las que vencen esta semana.',
      'Toca un cliente para abrir su página.',
      'Toca [[reports.csv]] para una hoja de cálculo de la lista que ves, o imprímela.',
    ],
    problems: [
      {
        q: '¿Por qué no veo lo que se debe?',
        a: 'Solo lo ven el dueño y el contador. Un gerente ve las listas de las sucursales donde trabaja.',
      },
      {
        q: '¿Qué significa que coincide con mis libros?',
        a: 'Saloqo suma lo que queda en paquetes y tarjetas regalo y lo compara con tus libros. Si alguna vez no coinciden, el informe dice cuánto es la diferencia; contacta con soporte.',
      },
      {
        q: '¿Por qué no hay teléfonos?',
        a: 'Los teléfonos solo están en la hoja de cálculo del dueño.',
      },
      {
        q: '¿Los puntos están en mis libros?',
        a: 'No. El valor de los puntos es una estimación: solo cuenta recompensas completas, como si se usaran todas hoy.',
      },
    ],
    searchWords: [
      'quien tiene un paquete',
      'miembros activos',
      'lista de miembros',
      'paquetes por terminar',
      'membresias vencidas',
      'dinero que debo a clientes',
      'saldo total tarjetas regalo',
    ],
  },
};
