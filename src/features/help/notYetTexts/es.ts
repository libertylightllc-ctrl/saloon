/** Things Saloqo doesn't have yet, in Spanish (Latin American), by id (see ../notYet.ts). */
import type { NotYetTexts } from '../notYet';

export const ES_NOT_YET: NotYetTexts = {
  sms_reminders: {
    title: 'Recordatorios por mensaje de texto (SMS)',
    answer:
      'Saloqo todavía no envía mensajes de texto. Hoy, Enviar recordatorio en una reserva abre WhatsApp con el recordatorio listo, y lo envías desde tu propio WhatsApp, gratis.',
    searchWords: [
      'sms',
      'mensaje de texto',
      'recordatorio sms',
      'sms automatico',
      'enviar sms',
      'mensajito',
    ],
  },
  whatsapp_automatic: {
    title: 'Mensajes automáticos de WhatsApp',
    answer:
      'Saloqo todavía no envía mensajes de WhatsApp por sí solo. Hoy abre WhatsApp con el mensaje listo, y tú tocas Enviar.',
    searchWords: [
      'whatsapp automatico',
      'api de whatsapp',
      'whatsapp business api',
      'bot de whatsapp',
      'respuesta automatica whatsapp',
    ],
  },
  marketing_campaigns: {
    title: 'Campañas de marketing y mensajes masivos',
    answer:
      'Saloqo todavía no envía campañas ni mensajes masivos (SMS, WhatsApp o correo). Hoy, la lista de clientes muestra el teléfono de cada cliente para tus propios mensajes.',
    searchWords: [
      'campaña',
      'mensajes masivos',
      'difusion',
      'promociones',
      'email marketing',
      'boletin',
      'mailchimp',
    ],
  },
  card_terminal: {
    title: 'Una terminal de tarjetas conectada a Saloqo',
    answer:
      'Saloqo todavía no se conecta a terminales de tarjetas. Cobra la tarjeta en tu propia terminal y luego elige [[sale.methods.card]] en la venta, para que Saloqo lo registre.',
    searchWords: [
      'terminal de tarjetas',
      'datafono',
      'terminal',
      'posnet',
      'conectar terminal',
      'lector de tarjetas',
      'pago sin contacto',
    ],
  },
  online_payments: {
    title: 'Pago en línea o anticipos al reservar',
    answer:
      'Los clientes todavía no pueden pagar en línea al reservar. Reservar es gratis; cobra el pago, o el anticipo, en el salón.',
    searchWords: ['pago en linea', 'pagar online', 'anticipo', 'seña', 'link de pago', 'prepago'],
  },
  wallet_pass: {
    title: 'Tarjeta en Apple Wallet o Google Wallet',
    answer:
      'Saloqo todavía no crea tarjetas de Apple Wallet ni de Google Wallet. Hoy, envía al cliente el enlace de su tarjeta; puede agregarlo a la pantalla de inicio de su teléfono.',
    searchWords: [
      'apple wallet',
      'google wallet',
      'billetera',
      'cartera del celular',
      'tarjeta de fidelidad wallet',
    ],
  },
  reserve_with_google: {
    title: 'Reservar con Google (reservas dentro de Google)',
    answer:
      'Saloqo todavía no forma parte de Reserve with Google. Hoy, pon el enlace de tu página de reservas en tu Perfil de Empresa de Google, para que los clientes reserven desde Google con un toque.',
    searchWords: [
      'reserve with google',
      'reservar en google',
      'boton de reserva google',
      'reservas google maps',
      'google maps',
    ],
  },
  store_apps: {
    title: 'Saloqo en App Store o Google Play',
    answer:
      'Saloqo todavía no está en App Store ni en Google Play. Funciona en el navegador de cualquier teléfono, tableta o computadora.',
    searchWords: [
      'app store',
      'play store',
      'google play',
      'descargar la app',
      'aplicacion para celular',
      'app android',
      'app iphone',
    ],
  },
  branded_app: {
    title: 'Una app o un sitio web con el nombre de mi salón',
    answer:
      'Saloqo todavía no crea una app ni un sitio web con el nombre de tu salón. Hoy, tu página de reservas muestra el nombre y el logo de tu salón.',
    searchWords: [
      'app propia',
      'mi propia app',
      'app con mi marca',
      'pagina web del salon',
      'sitio web propio',
      'crear pagina web',
    ],
  },
  online_shop: {
    title: 'Una tienda en línea de productos',
    answer:
      'Saloqo todavía no tiene tienda en línea. Vende productos en el salón con [[tabs.sale]].',
    searchWords: [
      'tienda en linea',
      'tienda online',
      'vender por internet',
      'ecommerce',
      'vender en linea',
      'tienda virtual',
    ],
  },
  marketplace: {
    title: 'Un marketplace donde nuevos clientes encuentren mi salón',
    answer:
      'Saloqo todavía no tiene marketplace, y no cobra comisión. Hoy, comparte el enlace de tu página de reservas en Instagram, WhatsApp y tu Perfil de Empresa de Google.',
    searchWords: [
      'marketplace',
      'directorio de salones',
      'conseguir clientes nuevos',
      'aparecer en una lista',
      'clientes nuevos',
      'publicar mi salon',
    ],
  },
  ai_receptionist: {
    title: 'Una recepcionista con IA que conteste llamadas o mensajes',
    answer:
      'Saloqo todavía no tiene recepcionista con IA. Hoy, los clientes reservan solos en tu página de reservas, y recepción ve cada reserva al instante.',
    searchWords: [
      'recepcionista ia',
      'recepcionista virtual',
      'contestar llamadas',
      'chatbot para clientes',
      'inteligencia artificial',
    ],
  },
  accounting_sync: {
    title: 'QuickBooks, Xero u otro programa contable',
    answer:
      'Saloqo todavía no se conecta a QuickBooks, Xero ni a otro programa contable. Hoy, el contador usa la contabilidad de Saloqo, y el dueño puede descargar cada registro en hojas de cálculo (CSV) para él.',
    searchWords: [
      'quickbooks',
      'xero',
      'programa contable',
      'software de contabilidad',
      'sincronizar contabilidad',
      'contpaq',
      'siigo',
    ],
  },
  offline_mode: {
    title: 'Trabajar sin internet',
    answer:
      'Saloqo necesita internet para guardar ventas y reservas. Si se cae la conexión, espera a que vuelva y guarda otra vez.',
    searchWords: [
      'sin internet',
      'offline',
      'sin conexion',
      'se cayo el internet',
      'modo sin conexion',
    ],
  },
  multi_currency: {
    title: 'Más de una moneda en un salón',
    answer:
      'Cada salón tiene una sola moneda, elegida con su país. Cobra otras monedas a tu propio tipo de cambio y registra el monto en la moneda del salón.',
    searchWords: [
      'varias monedas',
      'dos monedas',
      'moneda extranjera',
      'dolares y pesos',
      'tipo de cambio',
    ],
  },
  payroll_bank_transfer: {
    title: 'Pagar sueldos desde Saloqo directo al banco',
    answer:
      'Saloqo no envía dinero a los bancos. La nómina muestra cuánto pagar a cada persona; tú pagas a través de tu banco.',
    searchWords: [
      'pagar sueldos al banco',
      'transferencia de nomina',
      'deposito de sueldo',
      'pagar al personal en linea',
      'dispersion de nomina',
    ],
  },
  dark_mode: {
    title: 'Modo oscuro',
    answer: 'Saloqo todavía no tiene modo oscuro.',
    searchWords: ['modo oscuro', 'modo noche', 'tema oscuro', 'pantalla negra', 'fondo negro'],
  },
};
