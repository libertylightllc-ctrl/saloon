/** Spanish text of the "services" help articles (Help A to Z, Part 3): the English articles in ../services.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_SERVICES: HelpTexts = {
  'add-service': {
    title: 'Agrega un servicio y su precio',
    short:
      'El dueño agrega servicios en Más → Servicios. Ponle al servicio un nombre, una categoría y un precio, y guarda. Aparece al momento en Venta y en las citas.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.services]].',
      'Toca [[common.new]] arriba.',
      'Escribe el [[services.fields.name]].',
      'En [[services.fields.category]], toca la categoría a la que pertenece.',
      'Escribe el [[services.fields.price]].',
      'Si quieres, escribe cuánto dura en [[services.fields.duration]] y los [[services.fields.buffer]]. Las citas los usan para buscar horas libres.',
      'Toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Por qué no veo el botón Nuevo?',
        a: 'Solo el dueño agrega y cambia servicios. Los demás pueden ver la lista, pero no cambiarla.',
      },
      {
        q: '¿Por qué no se guarda?',
        a: 'Un servicio necesita un nombre, una categoría y un precio. Si falta la categoría que quieres, agrégala primero en [[services.categories]].',
      },
      {
        q: '¿Por qué hay servicios que nunca agregué?',
        a: 'Un salón nuevo empieza con algunos servicios de ejemplo. Cambia sus nombres y precios, y archiva los que no ofreces.',
      },
      {
        q: '¿Cómo ofrezco un servicio a domicilio?',
        a: 'Con el servicio a domicilio activado, el servicio muestra [[homeVisits.service.where]]. Elige a domicilio o ambos y, si quieres, su propio precio y minutos.',
      },
      {
        q: '¿El precio puede depender del tamaño del perro?',
        a: 'Sí, en un salón de mascotas. El servicio tiene [[pets.prices.title]] y [[pets.prices.coatTitle]].',
      },
      {
        q: '¿Puede costar más con pelo largo o con un estilista sénior?',
        a: 'Sí. El pelo largo es uno de los [[addOns.title]]. Para un sénior, usa [[staffPrices.title]].',
      },
    ],
    searchWords: [
      'nuevo servicio',
      'crear servicio',
      'lista de servicios',
      'lista de precios',
      'tarifas',
      'carta de servicios',
      'menu',
      'tratamiento',
      'agregar corte',
      'corte de pelo',
      'tinte',
    ],
  },
  'service-categories': {
    title: 'Categorías de servicios',
    short:
      'Las categorías agrupan tus servicios, por ejemplo Cabello, Uñas o Barba. Aparecen como pestañas en Venta. El dueño las agrega y les cambia el nombre en Servicios → Categorías.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.services]].',
      'Toca [[services.categories]].',
      'Toca [[common.new]] para agregar una, o toca una categoría para cambiarle el nombre.',
      'Escribe el [[services.fields.categoryName]] y elige un icono.',
      'Toca [[common.save]].',
      'Para poner un servicio en una categoría, abre el servicio y toca la categoría en [[services.fields.category]].',
    ],
    problems: [
      {
        q: '¿Por qué no puedo archivar una categoría?',
        a: '[[services.archiveCategory]] solo aparece cuando no tiene ningún servicio activo. Pasa sus servicios a otra categoría o archívalos primero.',
      },
      {
        q: '¿Por qué no se guarda el nombre?',
        a: 'Otra categoría ya tiene ese nombre. Elige un nombre distinto.',
      },
      {
        q: '¿Por qué no veo una categoría en Venta?',
        a: 'Venta muestra una categoría solo cuando tiene al menos un servicio activo.',
      },
    ],
    searchWords: [
      'categoria',
      'agrupar servicios',
      'grupos de servicios',
      'secciones',
      'renombrar categoria',
      'pestanas en venta',
      'cabello',
      'unas',
      'barba',
    ],
  },
  'change-price': {
    title: 'Cambia un precio',
    short:
      'El dueño cambia un precio en Servicios: abre el servicio, escribe el nuevo precio y guarda. Las ventas nuevas usan el nuevo precio. Las ventas y recibos anteriores mantienen el precio con el que se vendieron.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.services]].',
      'Toca el servicio.',
      'Escribe el nuevo [[services.fields.price]].',
      'Toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Las ventas anteriores cambian al nuevo precio?',
        a: 'No. Cada venta mantiene el precio con el que se vendió, así que los recibos e informes anteriores no cambian.',
      },
      {
        q: '¿El nuevo precio se aplica a todas mis sucursales?',
        a: 'Sí. Tus servicios y precios son los mismos en todas las sucursales del salón.',
      },
      {
        q: '¿Cómo cobro un precio distinto solo a un cliente?',
        a: 'No cambies la lista. Al cobrar, toca el lápiz junto al servicio y escribe el precio de esta venta, o aplica un [[sale.discount]].',
      },
    ],
    searchWords: [
      'nuevo precio',
      'editar precio',
      'subir precios',
      'actualizar precio',
      'aumento de precio',
      'cuanto cuesta',
      'costo del servicio',
      'tarifa',
      'modificar precio',
    ],
  },
  'stop-service': {
    title: 'Deja de ofrecer o elimina un servicio',
    short:
      'Archiva un servicio que ya no ofreces: sale de Venta y de las citas, y los recibos anteriores siguen bien. Un servicio que nunca se vendió, reservó ni usó en ningún sitio se puede eliminar del todo.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.services]].',
      'Toca el servicio.',
      'Para dejar de ofrecerlo, toca [[services.archive]].',
      'Para quitarlo del todo, toca [[services.delete]] y luego [[services.delete]] otra vez para confirmar.',
      'Para recuperar un servicio archivado, toca [[services.archived]] arriba y luego [[services.restoreRow]] en él.',
    ],
    problems: [
      {
        q: '¿Por qué no puedo eliminar un servicio?',
        a: 'Un servicio con ventas o citas, o que está en un paquete, una membresía o la receta de un producto, no se puede eliminar. Archívalo: sale de las listas, y los recibos e informes anteriores siguen bien.',
      },
      {
        q: '¿Dónde está mi servicio?',
        a: 'Puede que esté archivado. Toca [[services.archived]] arriba en Servicios para verlo y restaurarlo.',
      },
    ],
    searchWords: [
      'quitar servicio',
      'ocultar servicio',
      'borrar servicio',
      'eliminar',
      'archivar',
      'ya no ofrezco',
      'restaurar servicio',
      'desactivar servicio',
      'recuperar servicio',
    ],
  },
};
