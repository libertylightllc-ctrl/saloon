/** Spanish text of the "staff" help articles (Help A to Z, Part 3): the English articles in ../staff.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const ES_STAFF: HelpTexts = {
  'add-staff': {
    title: 'Agrega a un empleado',
    short:
      'El dueño agrega a cada persona en Más → Personal con su puesto y su sueldo. Activa Puede iniciar sesión en la app para darle un acceso al mismo tiempo.',
    steps: [
      'Abre [[tabs.more]] y toca [[more.rows.staff]].',
      'Toca [[staff.add]].',
      'Escribe su [[staff.fields.name]] y elige su [[staff.fields.title]].',
      'Completa [[staff.fields.salary]], [[staff.fields.commission]], [[staff.fields.phone]] y [[staff.fields.startedOn]]. En los EAU, elige también si cobra por [[staff.wps]].',
      'Si va a usar la app, activa [[staff.canLogin]] y escribe un [[team.fields.username]] y una [[team.fields.password]].',
      'Toca [[common.save]]. Se abre su página, donde puedes fijar su [[staff.roster]].',
    ],
    problems: [
      {
        q: '¿Por qué no veo Agregar personal?',
        a: 'Solo el dueño agrega personal y fija su sueldo.',
      },
      {
        q: '¿Por qué no puedo tocar Guardar?',
        a: 'Revisa el nombre, el número de teléfono y la comisión (de 0 a 100). Un acceso necesita un usuario de 3 a 20 letras, números, puntos o guiones, y una contraseña de al menos 8 caracteres.',
      },
      {
        q: '¿Por qué dice que el usuario ya existe?',
        a: 'Cada usuario se puede usar una sola vez en tu salón. La persona ya está guardada: cambia el usuario y toca [[common.save]] otra vez para añadir el acceso.',
      },
    ],
    searchWords: [
      'nuevo empleado',
      'contratar',
      'agregar barbero',
      'agregar estilista',
      'agregar trabajador',
      'miembro del equipo',
      'nuevo personal',
      'empleada',
      'peluquero',
      'manicurista',
    ],
  },
  'staff-login': {
    title: 'Da un acceso a un empleado, y cómo inicia sesión',
    short:
      'El dueño crea el acceso en la página de la persona. Luego el personal inicia sesión con el código del salón, su usuario y su contraseña.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.staff]] y toca a la persona.',
      'En [[staff.loginTitle]], toca [[staff.createLogin]].',
      'En [[staff.appAccess]], elige qué puede hacer: [[roles.manager]], [[roles.cashier]] o [[roles.staff]].',
      'Escribe un [[team.fields.username]] y una [[team.fields.password]], y toca [[team.create]].',
      'Dale el código del salón (aparece arriba en [[more.rows.staff]]), su usuario y su contraseña.',
      'En la página de inicio de sesión, toca [[auth.signIn.staff]], escribe [[auth.fields.salonCode]], [[auth.fields.username]] y [[auth.fields.password]], y toca [[auth.signIn.action]].',
    ],
    problems: [
      {
        q: '¿Por qué no veo Crear acceso?',
        a: 'Solo el dueño crea accesos, y solo para alguien que todavía no tiene uno.',
      },
      {
        q: '¿Un acceso nuevo cuesta más?',
        a: 'Cuando los planes están activos, Starter y Advanced cubren 5 personas que inician sesión en cada sucursal. En Starter, cada persona más suma un precio pequeño; en Advanced, pasa a Team para tener más. La app te avisa antes de guardar. El personal sin acceso es gratis.',
      },
      {
        q: '¿Cómo creo un acceso para el contador?',
        a: 'Toca [[staff.add]] y elige el puesto Contador. El contador recibe solo un acceso, sin registro de sueldo. Es parte de Advanced y Team.',
      },
    ],
    searchWords: [
      'usuario',
      'login',
      'entrar',
      'iniciar sesion empleado',
      'codigo del salon',
      'crear usuario',
      'acceso a la app',
      'cuenta del empleado',
      'contrasena',
      'contable',
    ],
  },
  roles: {
    title: 'Los cinco tipos de acceso y lo que puede hacer cada uno',
    short:
      'Cada persona ve solo lo que su trabajo necesita. Hay cinco tipos de acceso: Dueño, Gerente, Recepción, Estilista / terapeuta y Contador.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.staff]] y toca [[logins.title]].',
      'Toca un tipo de acceso arriba para ver qué puede hacer, área por área.',
      '[[roles.owner]]: todo, en todas las sucursales.',
      '[[roles.manager]]: lleva el día: citas, ventas, reembolsos con motivo, aprobación de caja e informes de la sucursal. Sin sueldos, nómina, precios, accesos ni plan.',
      '[[roles.cashier]]: citas, cobros, clientes, caja chica y conteo de caja a ciegas. Los descuentos grandes y los reembolsos necesitan el PIN de un gerente.',
      '[[roles.staff]]: sus propias citas, las notas de sus clientes, sus propias ventas, comisión, propinas y recibos de sueldo.',
      '[[roles.accountant]]: contabilidad, informes, facturas de proveedores, gastos y nómina. No puede vender, reembolsar ni tocar la caja.',
    ],
    problems: [
      {
        q: '¿Cómo cambio el tipo de acceso de alguien?',
        a: 'El dueño abre a la persona en Más → [[more.rows.staff]] → [[staff.manageLogin]], elige el nuevo tipo y confirma. Sus registros se mantienen.',
      },
      {
        q: '¿Por qué un empleado no puede cobrar?',
        a: 'El personal solo cobra cuando el dueño lo activa en Más → [[more.rows.settings]] → [[more.rows.controls]].',
      },
    ],
    searchWords: [
      'permisos',
      'roles',
      'acceso',
      'que puede ver el personal',
      'derechos del gerente',
      'recepcion',
      'recepcionista',
      'cajero',
      'cajera',
      'encargado',
      'contable',
      'contador',
    ],
  },
  'staff-branches': {
    title: 'Personal en más de una sucursal',
    short:
      'Un acceso funciona en la sucursal donde se creó. Para agregar a alguien a otra sucursal, abre primero esa sucursal y agrégalo ahí.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.branches]].',
      'Toca [[branches.open]] junto a la sucursal.',
      'Abre [[tabs.more]] → [[more.rows.staff]] y toca [[staff.add]].',
      'Completa sus datos, activa [[staff.canLogin]] si va a usar la app y toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Una persona puede trabajar en dos sucursales con un solo acceso?',
        a: 'La app todavía no tiene un botón para esto. Escríbenos en Más → [[more.yourAccount]] → [[support.title]] y te ayudamos.',
      },
      {
        q: '¿Por qué no puedo cambiar de sucursal?',
        a: 'Solo el dueño ve todas las sucursales y abre otra en Más → [[more.rows.settings]] → [[more.rows.branches]].',
      },
    ],
    searchWords: [
      'mover personal',
      'trasladar empleado',
      'otra sucursal',
      'segunda sucursal',
      'personal de la sucursal',
      'dos locales',
      'otro local',
    ],
  },
  'staff-password': {
    title: 'Un empleado olvidó su contraseña',
    short:
      'El personal no puede restablecer su contraseña por correo. El dueño, o un gerente para la recepción y los estilistas de su sucursal, pone una nueva.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.staff]] y toca a la persona.',
      'En [[staff.loginTitle]], toca [[staff.manageLogin]].',
      'Escribe una [[team.newPassword]] de al menos 8 caracteres.',
      'Toca [[team.resetPassword]].',
      'Dile la nueva contraseña. Puede cambiarla luego en su perfil: [[tabs.more]] → [[more.yourAccount]] → su nombre → [[profile.password]].',
    ],
    problems: [
      {
        q: '¿Por qué no veo Contraseña e inicio de sesión?',
        a: 'El dueño puede hacerlo para cualquiera. Un gerente solo para accesos de Recepción y Estilista en una sucursal que comparten.',
      },
      {
        q: 'Olvidó su usuario o el código del salón',
        a: 'Los dos están en su página, en [[staff.loginTitle]]. El dueño también ve el código del salón arriba en [[more.rows.staff]] y en la página Más.',
      },
      {
        q: 'Dice [[errors.disabled]]',
        a: 'Su acceso fue desactivado. Toca [[staff.manageLogin]] → [[team.enable]].',
      },
    ],
    searchWords: [
      'restablecer contrasena',
      'nueva contrasena',
      'cambiar clave',
      'clave',
      'olvide la clave',
      'bloqueado',
      'no puede entrar',
      'no puedo iniciar sesion',
      'olvido contrasena',
    ],
  },
  'quick-switch': {
    title: 'PIN de cambio rápido y Cambiar de usuario en un teléfono compartido',
    short:
      'En un teléfono compartido del mostrador, cada persona fija una vez un PIN de 4 dígitos. Luego cualquiera puede cambiar a su usuario con su PIN en lugar de su contraseña.',
    steps: [
      'Abre [[tabs.more]] → [[more.yourAccount]] y toca [[more.rows.pin]].',
      'Escribe tu [[quickSwitch.pin]] y lo mismo otra vez en [[quickSwitch.pinAgain]].',
      'Toca [[quickSwitch.savePin]].',
      'Para cambiar, abre [[tabs.more]] y toca [[more.rows.switch]].',
      'Toca a la persona, escribe su PIN y toca [[quickSwitch.switch]].',
      'Quien aún no está en la lista inicia sesión una vez en [[quickSwitch.addTitle]] con su contraseña y luego fija su propio PIN.',
    ],
    problems: [
      {
        q: '¿Por qué no veo Cambiar de usuario?',
        a: 'Aparece después de fijar tu propio PIN en [[more.rows.pin]].',
      },
      {
        q: '¿Por qué no se acepta mi PIN?',
        a: 'Usa 4 dígitos que no sean todos iguales ni seguidos. Tras demasiados PIN incorrectos se bloquea 15 minutos: inicia sesión con la contraseña.',
      },
      {
        q: '¿Para qué más sirve el PIN?',
        a: 'Los dueños y gerentes lo escriben para aprobar en el momento un descuento grande, un cambio de precio o un reembolso.',
      },
    ],
    searchWords: [
      'codigo pin',
      'cambiar usuario',
      'dispositivo compartido',
      'telefono del mostrador',
      'tablet compartida',
      'cambiar cuenta',
      'pin de aprobacion',
      'clave rapida',
    ],
  },
  controls: {
    title: 'Controles: lo que puede hacer el personal (descuentos, precios, reembolsos)',
    short:
      'Los controles fijan, por sucursal, los límites de descuento y de caja chica sin el PIN de un gerente, las reglas del cierre de caja y lo que pueden hacer los estilistas.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.settings]] y toca [[more.rows.controls]].',
      'Fija el [[controls.discountLimit]]. Por encima, un gerente o el dueño aprueba con su PIN.',
      'Fija la [[controls.pettyCashLimit]] para la recepción.',
      'En [[controls.cash]], fija la diferencia que necesita un motivo, la diferencia que avisa al dueño y el [[controls.blindCount]]. Fija también desde qué diferencia la caja se cuenta dos veces y solo aprueba el dueño.',
      'Para los estilistas, activa o desactiva: cobrar, ver el teléfono de sus clientes y añadir sus propias citas.',
      'Toca [[controls.save]].',
    ],
    problems: [
      {
        q: '¿El personal puede cambiar un precio o reembolsar una venta?',
        a: 'No. Los estilistas nunca cambian precios ni reembolsan. La recepción necesita el PIN de un gerente o del dueño; un gerente da un motivo. Es igual en todos los salones.',
      },
      {
        q: '¿Por qué no veo Controles?',
        a: 'Solo el dueño los fija. Son para la sucursal que tienes abierta.',
      },
      {
        q: '¿Por qué dice que aquí nadie puede aprobar?',
        a: 'Primero, el dueño o un gerente de esta sucursal fija un PIN de cambio rápido en Más → [[more.yourAccount]] → [[more.rows.pin]].',
      },
    ],
    searchWords: [
      'limites',
      'limite de descuento',
      'permisos',
      'aprobacion',
      'reglas del personal',
      'pin del gerente',
      'restricciones',
      'autorizacion',
    ],
  },
  'staff-leaves': {
    title: 'Un empleado se va: desactiva su acceso',
    short:
      'Desactiva su acceso enseguida para que no pueda iniciar sesión. El dueño también puede quitarlo del personal; sus ventas y sueldos se guardan.',
    steps: [
      'Abre [[tabs.more]] → [[more.rows.staff]] y toca a la persona.',
      'Para que no inicie sesión, toca [[staff.manageLogin]] → [[team.disable]].',
      'Para quitarlo del personal (dueño), toca [[staff.remove.button]] y luego [[staff.remove.action]].',
      'Si tiene ventas, asistencia o sueldos registrados, se archiva en su lugar: queda oculto en las listas y con el acceso desactivado.',
      'Para detener su sueldo base en el día correcto (dueño), toca [[common.edit]], pon la [[staff.fields.leftOn]] y toca [[common.save]].',
    ],
    problems: [
      {
        q: '¿Por qué no puedo borrarlo del todo?',
        a: 'Los registros de ventas, asistencia y sueldos deben guardarse para tus registros, y en muchos países por ley, así que la persona se archiva.',
      },
      {
        q: 'Volvió. ¿Cómo lo deshago?',
        a: 'Ábrelo en [[staff.archivedSection]] y toca [[staff.remove.restore]], o [[staff.manageLogin]] → [[team.enable]].',
      },
      {
        q: '¿Por qué no puedo quitar a alguien?',
        a: 'Solo el dueño quita personal. Un gerente puede desactivar accesos de Recepción y Estilista en una sucursal que comparten.',
      },
    ],
    searchWords: [
      'despedir',
      'renuncia',
      'renunciar',
      'dejar el trabajo',
      'desactivar acceso',
      'quitar empleado',
      'eliminar empleado',
      'borrar empleado',
      'archivar',
      'baja',
    ],
  },
};
