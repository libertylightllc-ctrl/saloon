/** Help articles in Portuguese: Send Booking Link and Remind Me (Release 7 B-1). */
import type { HelpTexts } from '../../model';

export const PT_REMIND: HelpTexts = {
  'send-booking-link': {
    title: 'Enviar um link de agendamento a um cliente no WhatsApp',
    short: 'Escolha os serviços e a pessoa, e o WhatsApp abre com uma mensagem pronta no idioma do cliente. O cliente abre sua página de agendamento com sua escolha feita e escolhe o horário.',
    steps: [
      'Abra [[tabs.customers]] e toque no cliente.',
      'Toque em [[customers.selling]] → [[bookLink.title]].',
      'Escolha serviços e, se quiser, uma pessoa. Você também pode deixar os dois em aberto.',
      'Toque em [[sale.sendWhatsApp]] e envie a mensagem no WhatsApp. Ou toque em [[bookingMessage.copy]].',
    ],
    problems: [
      {
        q: 'Por que não há botão [[bookLink.title]]?',
        a: 'O agendamento online está desligado nesta unidade. O dono liga em [[more.rows.branch]], em [[booking.owner.title]].',
      },
      {
        q: 'O link mostra o nome ou o número do cliente?',
        a: 'Não. Ele leva só sua página de agendamento, os serviços e a pessoa.',
      },
      {
        q: 'O cliente pode mudar os serviços?',
        a: 'Sim. Sua escolha é só o começo.',
      },
      {
        q: 'E se um serviço não está mais na página?',
        a: 'A página abre sem ele e o cliente escolhe de novo.',
      },
      {
        q: 'Posso enviar a um cliente bloqueado?',
        a: 'Pode, mas a página vai pedir que ele ligue para você.',
      },
      {
        q: 'Está em todos os planos?',
        a: 'Sim.',
      },
    ],
    searchWords: [
      'mandar link ao cliente',
      'enviar link de agendamento',
      'convidar cliente para agendar',
      'link no whatsapp',
      'cliente agendar online',
    ],
  },
  'customer-reminders': {
    title: 'Me Lembrar: seus clientes recebem um lembrete no celular',
    short: 'O cliente pode tocar em [[remind.title]] na página do próprio agendamento. O celular ou computador mostra uma notificação um dia e 2 horas antes da visita. É grátis e não precisa de app nem conta.',
    steps: [
      'O cliente agenda online ou abre o link do agendamento que você enviou.',
      'Na página do agendamento, ele toca em [[remind.title]] e permite as notificações.',
      'No iPhone, ele primeiro adiciona a página à Tela de Início, abre por lá e toca em [[remind.title]]. A página mostra os passos.',
      'Para parar, ele toca em [[remind.off]] na mesma página.',
    ],
    problems: [
      {
        q: 'Quando chega?',
        a: 'Um dia antes e 2 horas antes. Entre 21:00 e 8:00 nada toca: esse lembrete chega às 21:00 da noite anterior.',
      },
      {
        q: 'E se a visita for mudada ou cancelada?',
        a: 'A visita mudada é lembrada no novo horário. A cancelada não tem lembrete.',
      },
      {
        q: 'O que diz a notificação?',
        a: 'O nome do seu salão, o dia e a hora. Não tem o nome do cliente nem o serviço, porque outras pessoas podem ver a tela.',
      },
      {
        q: 'Posso ver quem ativou?',
        a: 'Não. O Saloqo guarda o endereço do aparelho só para esse agendamento e apaga um dia depois da visita.',
      },
      {
        q: 'Ainda devo enviar meu próprio lembrete?',
        a: 'Sim, se a visita for importante. Um celular desligado ou com notificações bloqueadas pode não mostrar.',
      },
      {
        q: 'Está em todos os planos?',
        a: 'Sim.',
      },
    ],
    searchWords: [
      'esqueceu o agendamento',
      'lembrete para clientes',
      'aviso antes do horário',
      'cliente esquece o horário',
      'lembrete automático',
    ],
  },
};
