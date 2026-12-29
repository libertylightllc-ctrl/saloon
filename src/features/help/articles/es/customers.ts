/** Spanish text of the "customers" help articles (Help A to Z, Part 3): the English articles in ../customers.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_CUSTOMERS: HelpTexts = {
  'add-customer': {
    title: 'Agrega un cliente',
    short:
      'Abre Clientes, toca Nuevo, escribe el nombre (y el teléfono si lo tienes) y toca Guardar. También puedes agregar un cliente al cobrar.',
    steps: [
      'Abre [[tabs.customers]].',
      'Toca [[customers.new]] arriba.',
      'Escribe el [[customers.fields.name]]. Añade el [[customers.fields.phone]] si lo tienes: hará falta después para vender un paquete o una membresía.',
      'Si quieres, añade [[customers.fields.preferences]], [[customers.fields.notes]] o un aviso en [[customers.fields.risk]].',
      'Activa [[customers.fields.marketing]] solo si el cliente está de acuerdo.',
      'Toca [[common.save]]. El cliente recibe un número de cliente y se abre su página.',
    ],
    problems: [
      {
        q: '¿Por qué no veo el botón Nuevo?',
        a: 'Solo el dueño, los gerentes y la recepción agregan clientes. Un empleado encuentra a sus propios clientes en Más → [[more.rows.myClients]].',
      },
      {
        q: '¿Por qué dice que el número de teléfono es de otra persona?',
        a: 'Otro cliente ya tiene ese teléfono. Toca [[customers.openProfile]] para usar ese cliente, o [[customers.saveAnyway]] si comparten un teléfono familiar.',
      },
      {
        q: '¿Cómo agrego un cliente durante una venta?',
        a: 'En [[sale.checkout]], en [[sale.customer]], toca [[customers.new]], escribe el nombre y el teléfono, y toca [[customers.add]].',
      },
      {
        q: '¿Dónde agrego la mascota de un cliente?',
        a: 'En un salón de mascotas, [[tabs.customers]] se llama [[pets.parents]]. Abre a la persona y toca [[pets.add]] en [[pets.title]].',
      },
    ],
    searchWords: [
      'nuevo cliente',
      'nueva clienta',
      'agregar clienta',
      'crear cliente',
      'registrar cliente',
      'guardar cliente',
      'alta de cliente',
      'anadir cliente',
      'ficha de cliente',
    ],
  },
  'customer-numbers': {
    title: 'Números de cliente (C-0001) y cómo buscar un cliente',
    short:
      'Cada cliente tiene su propio número, como C-0042. Nunca cambia ni se da a nadie más, así que es fácil distinguir a dos personas con el mismo nombre. Busca por nombre, teléfono o número.',
    steps: [
      'Abre [[tabs.customers]] (un empleado abre Más → [[more.rows.myClients]]).',
      'Toca la casilla de búsqueda y escribe un nombre, un número de teléfono o un número de cliente.',
      'Para un número puedes escribir C-0042, C42, #42 o solo 42.',
      'Toca al cliente para abrir su página. El número aparece debajo de su nombre.',
    ],
    problems: [
      {
        q: '¿Dónde más aparece el número?',
        a: 'En la lista de clientes, al cobrar cuando eliges al cliente, en la fila y el calendario, en los recibos y en la tarjeta del cliente.',
      },
      {
        q: 'Busqué un número antiguo y salió otro cliente. ¿Por qué?',
        a: 'Ese cliente se fusionó con otro. El número antiguo ahora encuentra al cliente que se conservó.',
      },
      {
        q: '¿Por qué no puedo buscar por teléfono?',
        a: 'Un empleado busca solo por nombre, salvo que el dueño permita al personal ver el teléfono de sus clientes en Más → [[more.rows.settings]] → [[more.rows.controls]].',
      },
    ],
    searchWords: [
      'numero de cliente',
      'codigo de cliente',
      'id de cliente',
      'buscar cliente',
      'encontrar cliente',
      'buscar clienta',
      'buscar por telefono',
      'mismo nombre',
    ],
  },
  'same-phone': {
    title: 'Dos clientes con el mismo teléfono',
    short:
      'Cuando escribes un número de teléfono que ya tiene otro cliente, la app te dice quién lo tiene. Abre ese cliente si es la misma persona, o toca Guardar igualmente si comparten un teléfono familiar.',
    steps: [
      'Escribe el número de teléfono en [[customers.newTitle]] o [[customers.editTitle]].',
      'Si alguien ya lo tiene, aparece un cuadro con su nombre y su número de cliente.',
      '¿Es la misma persona? Toca [[customers.openProfile]] y usa ese cliente en lugar de crear uno nuevo.',
      '¿Es otra persona con un teléfono familiar (por ejemplo, madre e hija)? Toca [[customers.saveAnyway]].',
      'Al cobrar aparece el mismo cuadro: toca al cliente en él para elegirlo.',
    ],
    problems: [
      {
        q: 'Ya tengo dos fichas de la misma persona. ¿Y ahora?',
        a: 'Fusiónalas: abre el cliente que quieres conservar y toca [[customers.merge.button]].',
      },
      {
        q: '¿Por qué dice que el número de teléfono no es correcto?',
        a: 'El número se revisa según tu país. Revisa los dígitos o empieza con + y el código del país.',
      },
    ],
    searchWords: [
      'telefono duplicado',
      'telefono ya usado',
      'telefono familiar',
      'numero compartido',
      'mismo numero',
      'telefono repetido',
      'mismo celular',
      'numero ocupado',
    ],
  },
  'merge-customers': {
    title: 'Fusiona dos clientes',
    short:
      'Abre el cliente que quieres conservar, toca Fusionar un duplicado y elige la otra ficha. Sus visitas, ventas, notas, paquetes, membresías, sellos, puntos y tarjetas regalo pasan al cliente que conservas.',
    steps: [
      'Abre [[tabs.customers]] y toca el cliente que quieres conservar.',
      'Baja hasta el final y toca [[customers.merge.button]].',
      'Busca la otra ficha de la misma persona y tócala.',
      'Revisa los nombres y toca [[customers.merge.do]].',
      'La otra ficha sale de la lista de clientes. Su número de cliente antiguo ahora encuentra al cliente que conservaste.',
    ],
    problems: [
      {
        q: '¿Por qué no veo Fusionar un duplicado?',
        a: 'Solo el dueño y los gerentes pueden fusionar clientes.',
      },
      {
        q: '¿Puedo deshacer una fusión?',
        a: 'No. Comprueba que las dos fichas son de la misma persona antes de tocar [[customers.merge.do]].',
      },
    ],
    searchWords: [
      'cliente duplicado',
      'clientes repetidos',
      'unir clientes',
      'combinar clientes',
      'juntar fichas',
      'cliente doble',
      'mismo cliente dos veces',
      'fusionar clientas',
    ],
  },
  'customer-history': {
    title: 'Las visitas, el saldo y las notas de un cliente',
    short:
      'Abre la página del cliente para ver sus visitas, lo que le queda (paquetes, membresía, sellos, puntos, tarjeta regalo), sus próximas citas y sus notas.',
    steps: [
      'Abre [[tabs.customers]] y toca al cliente (un empleado abre Más → [[more.rows.myClients]]).',
      'Arriba: [[customers.visits]], [[customers.lastVisit]] y [[customers.noShowsLabel]], con los avisos que tenga.',
      'Debajo: su [[giftCards.customerBalance]], [[prepaid.packages.title]], [[prepaid.memberships.title]] y [[prepaid.loyalty.title]], cada uno con lo que le queda.',
      'En [[customers.upcoming]], ve sus próximas citas. En [[customers.history]], toca una venta para abrirla.',
      'En [[customers.serviceNotes.title]], toca [[customers.serviceNotes.add]] para escribir lo que se hizo (fórmula de color, productos) y luego [[customers.serviceNotes.save]].',
      'Para cambiar el nombre, el teléfono, las preferencias o las notas, toca [[common.edit]] arriba.',
    ],
    problems: [
      {
        q: '¿Por qué solo veo algunas visitas?',
        a: 'Un empleado ve solo sus propias visitas y citas con el cliente, y las notas de servicio.',
      },
      {
        q: '¿Por qué no veo el botón Editar?',
        a: 'Solo el dueño, los gerentes y la recepción editan los datos de los clientes.',
      },
      {
        q: '¿Qué cuenta como visita?',
        a: 'Una venta con un servicio hecho, también si se pagó con un paquete o una membresía. Comprar solo un producto, un paquete o una tarjeta regalo no es una visita.',
      },
      {
        q: 'Un cliente compró una tarjeta regalo para un amigo. ¿Dónde está?',
        a: 'En [[giftCards.boughtFor]] en su página, con el nombre del amigo. Ese dinero es del amigo, así que no está en el saldo del cliente.',
      },
      {
        q: '¿Dónde guardo la dirección de un cliente?',
        a: 'Con el servicio a domicilio activado, la página del cliente tiene [[homeVisits.address.list]]. El dueño, los gerentes y recepción pueden añadirlas, cambiarlas y quitarlas.',
      },
      {
        q: '¿Qué es [[bring.oldVisits.title]]?',
        a: 'Visitas anteriores que trajiste con una importación. Son solo para leer: no cuentan como visitas, ventas ni fidelidad en Saloqo.',
      },
    ],
    searchWords: [
      'perfil del cliente',
      'ficha del cliente',
      'historial del cliente',
      'visitas anteriores',
      'notas del cliente',
      'sesiones restantes',
      'saldo del cliente',
      'formula de color',
      'historial',
    ],
  },
};
