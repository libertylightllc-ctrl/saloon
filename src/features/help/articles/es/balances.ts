/** Help articles in Spanish: stock, gift cards and packages from another app (Release 5B). */
import type { HelpTexts } from '../../model';

export const ES_BALANCES: HelpTexts = {
  'import-stock': {
    title: 'Trae tu inventario de otra app',
    short:
      'Abre [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.stock]] y elige el archivo. Ves el total antes de guardar nada.',
    steps: [
      'Abre [[more.rows.bringData]] y toca [[bring.kind.stock]]. Si no tienes una lista, toca [[bring.choose.blankFor]] y rellénala.',
      'Elige el archivo y revisa las columnas. Hacen falta [[bring.match.field.product]] y [[bring.match.field.qty]].',
      'Si a algunos productos les falta el costo, escribe cuánto te cuesta uno, o usa 0.',
      'Compara el total con tu app anterior y toca el botón de importar. El inventario entra en la sucursal en la que estás.',
    ],
    problems: [
      {
        q: '¿Por qué quedó fuera un producto?',
        a: 'Cada fila dice por qué. Un producto que ya tiene inventario en Saloqo nunca se reemplaza: usa [[inventory.count]]. Un producto que está más de una vez con cantidades distintas no entra hasta que corrijas el archivo.',
      },
      {
        q: '¿Cuenta como una compra?',
        a: 'No. No se crea ninguna factura ni gasto, y tus ventas, ganancias y caja no cambian.',
      },
    ],
    searchWords: ['importar inventario', 'subir productos', 'productos desde excel', 'pasar mis productos', 'lista de productos'],
  },
  'import-gift-cards': {
    title: 'Trae tus tarjetas regalo de otra app',
    short:
      'Abre [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.gift_cards]] y elige el archivo con el saldo de cada tarjeta. Los códigos antiguos siguen sirviendo en tu salón.',
    steps: [
      'Abre [[more.rows.bringData]], toca [[bring.kind.gift_cards]] y elige el archivo.',
      'Revisa las columnas. Solo hace falta [[bring.match.field.balance]]; [[bring.match.field.code]] es el código que tus clientes ya tienen.',
      'Di de quién son los nombres del archivo y si ya se cobró el impuesto al vender las tarjetas.',
      'Compara el total con tu app anterior y toca el botón de importar. Nadie recibe un mensaje.',
      'Cuando un cliente pague, escribe el código antiguo en [[giftCard.name]] → [[giftCard.payWith]] y toca [[giftCard.check]].',
    ],
    problems: [
      {
        q: '¿Cada tarjeta recibe también un código nuevo?',
        a: 'Sí. Los dos códigos están en [[more.rows.giftCards]]. La página de la tarjeta muestra solo el nuevo, y el antiguo solo sirve cuando tu equipo lo escribe al cobrar.',
      },
      {
        q: '¿Por qué quedaron fuera algunas tarjetas?',
        a: 'Las tarjetas sin saldo o con el último día pasado no entran. Si dos tarjetas del archivo tienen el mismo código, no entra ninguna hasta que corrijas el archivo. La lista dice el motivo de cada fila.',
      },
    ],
    searchWords: ['importar tarjetas regalo', 'código antiguo', 'tarjeta de la app anterior', 'vales antiguos', 'pasar bonos regalo'],
  },
  'import-packages': {
    title: 'Trae paquetes con visitas restantes',
    short:
      'Abre [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.packages]] y elige el archivo con cada cliente, servicio y visitas restantes.',
    steps: [
      'Abre [[more.rows.bringData]], toca [[bring.kind.packages]], elige el archivo y revisa las columnas.',
      'Responde a las preguntas sobre el impuesto y, si tienes varias sucursales, dónde se pueden usar los paquetes.',
      'Di qué es cada servicio cuyo nombre no está en tu lista.',
      'En [[bring.values.visits]], revisa cuánto le costó una visita al cliente, sin impuesto.',
      'Compara el total con tu app anterior y toca el botón de importar. El paquete aparece en la página del cliente y se usa al cobrar como cualquier otro.',
    ],
    problems: [
      {
        q: 'Un paquete tiene dos servicios. ¿Qué escribo?',
        a: 'Una fila por servicio, con el mismo cliente, nombre del paquete y último día. Forman un solo paquete.',
      },
      {
        q: '¿Por qué Saloqo pregunta cuánto vale una visita?',
        a: 'Es lo que aún le debes al cliente. Cuando se usa la visita, ese importe pasa a ser una venta en tu contabilidad.',
      },
    ],
    searchWords: ['importar paquetes', 'visitas restantes', 'sesiones de la app anterior', 'pasar bonos', 'visitas pagadas'],
  },
  'cancel-balance': {
    title: 'Cancela un saldo que importaste',
    short:
      'Abre la tarjeta regalo o el paquete del cliente, toca [[openingBalance.cancel]] y escribe cuánto devolviste y por qué. Solo el dueño puede hacerlo.',
    steps: [
      'Tarjeta regalo: abre [[tabs.more]] → [[more.rows.giftCards]] y busca por el código antiguo o el nuevo. Paquete: abre el cliente en [[tabs.customers]].',
      'Toca [[openingBalance.cancel]]. Ves lo que queda y lo máximo que puedes devolver.',
      'Escribe el [[openingBalance.back]], o 0, y elige cómo lo pagaste.',
      'Escribe el motivo y toca [[openingBalance.cancel]] otra vez.',
    ],
    problems: [
      {
        q: '¿Por qué no tiene botón de reembolso?',
        a: 'Se vendió en tu app anterior, así que en Saloqo no hay venta ni recibo que reembolsar.',
      },
      {
        q: '¿Cuánto puedo devolver?',
        a: 'En una tarjeta regalo, como máximo su saldo. En un paquete, como máximo el valor de las visitas restantes más tu impuesto. La pantalla muestra el importe.',
      },
      {
        q: '¿Puedo deshacerlo?',
        a: 'No. La tarjeta o el paquete queda en la lista como [[status.cancelled]] y no se puede volver a usar.',
      },
    ],
    searchWords: ['reembolsar tarjeta importada', 'reembolsar paquete antiguo', 'cancelar paquete importado', 'devolver dinero app anterior', 'el cliente quiere su dinero'],
  },
  'opening-balances': {
    title: 'Saldos iniciales: cómo se registran',
    short:
      'El inventario, las tarjetas regalo y los paquetes de tu app anterior entran en tu contabilidad como saldos iniciales. Tus ventas, ganancias y caja no cambian.',
    steps: [
      'El inventario suma a lo que tiene tu salón. La contrapartida es el capital del dueño.',
      'Las tarjetas regalo y los paquetes suman a lo que debes a tus clientes, hasta que se usen.',
      'Una tarjeta regalo paga impuesto cuando se usa, como siempre en Saloqo. Una visita de paquete se usa sin más impuesto, porque se cobró al vender el paquete.',
      'Si en tu app anterior era distinto, pregunta a tu contable y marca [[bring.about.checked]]. La marca se guarda con la importación.',
      'Para compararlo con tu contabilidad, abre [[more.rows.reports]] → [[reports.types.prepaid]].',
    ],
    problems: [
      {
        q: '¿Por qué no me preguntan por el impuesto?',
        a: 'Las preguntas son solo para salones que cobran impuesto, y solo para tarjetas regalo y paquetes.',
      },
      {
        q: '¿Y si devuelvo más o menos de lo que quedaba?',
        a: 'La diferencia va al capital del dueño, no a tus ganancias.',
      },
    ],
    searchWords: ['saldo inicial', 'asiento de apertura', 'impuesto de tarjetas antiguas', 'contable importación', 'deuda con clientes'],
  },
};
