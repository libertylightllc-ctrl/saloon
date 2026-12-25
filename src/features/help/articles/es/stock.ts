/** Spanish text of the "stock" help articles (Help A to Z, Part 3): the English articles in ../stock.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_STOCK: HelpTexts = {
  'add-product': {
    title: 'Agrega un producto o una herramienta',
    short:
      'El dueño agrega cada producto y herramienta en Más → Inventario y herramientas. Los productos de venta con precio de venta se pueden vender luego en Venta.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.inventory]].',
      'Toca [[inventory.add]] arriba.',
      'Escribe el [[inventory.fields.name]].',
      'En [[inventory.fields.kind]], elige [[inventory.kinds.consumable]] (se usa en los servicios), [[inventory.kinds.retail]] (se vende a los clientes) o [[inventory.kinds.tool]].',
      'En [[inventory.fields.unit]], elige cómo lo cuentas, por ejemplo [[inventory.units.pcs]] o [[inventory.units.ml]].',
      'Completa [[inventory.fields.reorder]] y [[inventory.fields.packSize]]. Para un producto de venta, escribe también el [[inventory.fields.price]].',
      'Toca [[common.save]]. Se abre el nuevo artículo, sin existencias hasta que añadas el inventario inicial o recibas una entrega.',
    ],
    problems: [
      {
        q: '¿Por qué no veo Agregar artículo?',
        a: 'Solo el dueño agrega y edita artículos. Los demás pueden ver la lista (la recepción y los empleados la ven como [[more.rows.stock]]).',
      },
      {
        q: '¿Por qué no puedo guardar el artículo?',
        a: 'Cada artículo necesita un nombre, y un producto de venta necesita un precio de venta. Cada nombre se puede usar una sola vez: [[errors.item_exists]]',
      },
      {
        q: '¿Cómo dejo de usar un artículo sin perder su historial?',
        a: 'Abre el artículo, toca [[common.edit]] y desactiva [[inventory.fields.active]]. Sale de las listas, pero conserva sus movimientos.',
      },
    ],
    searchWords: [
      'nuevo producto',
      'agregar producto',
      'articulo de stock',
      'producto de venta',
      'consumible',
      'agregar herramienta',
      'equipo',
      'champu',
      'shampoo',
      'inventario',
      'existencias',
      'stock inicial',
    ],
  },
  'opening-stock': {
    title: 'Cuenta tu inventario inicial',
    short:
      'Cuando empiezas con Saloqo, escribe lo que hay ahora en tus estantes y cuánto costó cada cosa. Hazlo una vez, después de agregar tus artículos.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.inventory]].',
      'Toca [[inventory.opening.title]].',
      'Para cada artículo del estante, escribe la [[inventory.opening.qty]] que tienes ahora.',
      'Escribe el [[inventory.opening.cost]]: lo que pagaste por una unidad, en la unidad en que se cuenta el artículo.',
      'Deja vacíos los artículos que no tienes. Puedes contarlos después.',
      'Toca [[inventory.opening.save]]. El valor total entra en tus libros como inventario inicial.',
    ],
    problems: [
      {
        q: '¿Puedo traer mi inventario desde un archivo?',
        a: 'Sí: abre [[more.rows.bringData]] y toca [[bring.kind.stock]]. Los artículos que ya contaste aquí no cambian.',
      },
      {
        q: '¿Por qué no puedo guardar?',
        a: 'Escribe una cantidad mayor que 0 en al menos un artículo, y un costo en cada artículo que tenga cantidad.',
      },
      {
        q: 'Ya guardé el inventario inicial. ¿Cómo corrijo un número?',
        a: 'Cada artículo se cuenta una vez por sucursal. Un artículo ya contado muestra [[inventory.opening.done]], y si lo guardas otra vez se rechaza. Para corregir un número, usa [[inventory.count]].',
      },
      {
        q: '¿Por qué no veo Inventario inicial?',
        a: 'Solo el dueño escribe el inventario inicial.',
      },
    ],
    searchWords: [
      'inventario inicial',
      'existencias iniciales',
      'stock de inicio',
      'stock disponible',
      'primer conteo',
      'configurar stock',
      'contar estantes',
      'cargar inventario',
      'stock inicial',
    ],
  },
  'stock-count': {
    title: 'Cuenta el stock y corrige diferencias',
    short:
      'Cuenta lo que hay en el estante y escríbelo. Saloqo pone el stock según tu conteo y muestra cuánto cambió el valor.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.inventory]].',
      'Toca [[inventory.count]].',
      'Para cada artículo que contaste, escribe lo que hay en el estante. Debajo de cada artículo ves lo que dicen los libros y la diferencia.',
      'Deja vacíos los artículos que no contaste: se omiten.',
      'Añade una [[inventory.countNote]] si quieres, por ejemplo quién contó.',
      'Toca [[inventory.countSave]].',
    ],
    problems: [
      {
        q: '¿Por qué no veo Conteo de stock?',
        a: 'Solo el dueño y los gerentes cuentan el stock.',
      },
      {
        q: '¿Cómo saco un artículo roto o vencido?',
        a: 'El dueño abre el artículo, toca [[inventory.adjust]], elige [[inventory.adjustOut]] y escribe el motivo. Cada cambio necesita un motivo.',
      },
      {
        q: '¿Por qué un artículo está por debajo de cero?',
        a: 'Se vendió o usó más de lo que tenían los libros, a menudo porque no se registró una entrega. Cuéntalo para poner el número real.',
      },
    ],
    searchWords: [
      'inventario',
      'recuento',
      'recuento de stock',
      'conteo de inventario',
      'diferencia de stock',
      'falta stock',
      'stock equivocado',
      'revisar stock',
      'ajuste de inventario',
    ],
  },
  deliveries: {
    title: 'Recibe una entrega',
    short:
      'Quien esté en la puerta registra lo que llegó, sin precios. Luego el dueño, un gerente o el contador añade los precios de la factura: así se crea la factura del proveedor y los artículos entran en el stock.',
    steps: [
      'Abre [[tabs.more]], toca [[more.rows.inventory]] (la recepción ve [[more.rows.stock]]) y luego toca [[deliveries.receive]].',
      'En [[deliveries.from]], elige el proveedor, o toca [[deliveries.otherSupplier]] y escribe su nombre.',
      'En [[deliveries.items]], toca cada artículo que llegó. Escribe la [[purchases.qtyPacks]] y revisa [[purchases.packHolds]].',
      'Añade la [[deliveries.notePhoto]] y toca [[deliveries.save]]. Todavía no entra nada en el stock.',
      'Para añadir los precios (dueño, gerente o contador): abre [[deliveries.title]] y toca la entrega en [[deliveries.status.waiting]].',
      'En [[deliveries.addPrices]], escribe el [[purchases.unitPrice]] de un paquete de cada artículo, según la factura.',
      'Toca [[deliveries.savePrices]]. La factura se guarda sin pagar y el stock sube.',
    ],
    problems: [
      {
        q: '¿Por qué no puedo guardar la entrega?',
        a: 'Cada artículo necesita cuántos paquetes llegaron y cuánto contiene un paquete. La recepción también debe añadir una foto del albarán o de la factura.',
      },
      {
        q: '¿Por qué no subió el stock?',
        a: 'Una entrega entra en el stock solo cuando tiene precios. Hasta entonces aparece como [[deliveries.status.waiting]].',
      },
      {
        q: 'Se registró una entrega por error. ¿Qué hago?',
        a: 'Ábrela y toca [[deliveries.cancel]], con un motivo. Mientras espera precios, pueden cancelarla quien la recibió, el dueño, un gerente o el contador.',
      },
    ],
    searchWords: [
      'mercancia recibida',
      'llego el stock',
      'llego el pedido',
      'entrega del proveedor',
      'albaran',
      'remito',
      'guia de entrega',
      'recibir stock',
      'recibir pedido',
      'mercaderia',
    ],
  },
  'product-list': {
    title: 'Agregar productos con nombre y precio',
    short:
      'En Starter tienes una lista sencilla de productos para vender. Agrega un nombre y un precio y véndelo en Venta rápida. No se cuenta el inventario.',
    steps: [
      'Abre [[tabs.more]] y toca [[sale.products]].',
      'Toca [[common.add]].',
      'Escribe el nombre y el precio de venta, y toca [[common.save]].',
      'En [[tabs.sale]], toca el producto para sumarlo a la cuenta.',
    ],
    problems: [
      {
        q: '¿Dónde cuento el inventario?',
        a: 'Contar inventario, las entregas y las facturas de proveedores son parte de Advanced y Team.',
      },
      {
        q: 'Vengo de Advanced. ¿Siguen mis productos?',
        a: 'Sí. Siguen en la lista y puedes venderlos. Las cantidades se guardan por si vuelves. Los insumos y herramientas de antes aparecen debajo, solo para consultar.',
      },
    ],
    searchWords: ['champú', 'vender producto', 'agregar producto', 'precio del producto', 'productos sencillos'],
  },
};
