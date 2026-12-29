/** Help articles in Portuguese: Booking Rules, Approve First, add-ons, a price by person and the waitlist (Release 7 A-1). */
import type { HelpTexts } from '../../model';

export const PT_RULES: HelpTexts = {
  'booking-rules': {
    title: 'Regras de agendamento: até quando dá para agendar online',
    short:
      'O dono define até quanto tempo antes da visita dá para agendar online e com quantos dias de antecedência. As regras valem só para a sua página: sua equipe sempre pode agendar qualquer horário.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branch]].',
      'Em [[booking.owner.title]], toque em [[bookingRules.title]].',
      'Escolha [[bookingRules.notice]]. Com 2 horas, um cliente às 10:00 vê horários a partir das 12:00.',
      'Escolha [[bookingRules.ahead]], até 180 dias.',
      'Se quiser, ligue [[bookingRules.approve]] ou [[bookingRules.waitlist]].',
      'Toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'Como impedir agendamentos com menos de 2 horas?',
        a: 'Coloque [[bookingRules.notice]] em 2 horas. Sua página esconde todos os horários mais próximos.',
      },
      {
        q: 'O que acontece se eu não mudar nada?',
        a: 'Sua página continua igual: 30 minutos de antecedência, e ninguém espera resposta.',
      },
      {
        q: 'As regras travam a minha equipe?',
        a: 'Não. Recepção, gerentes e equipe podem agendar qualquer horário livre.',
      },
      {
        q: 'Os agendamentos que já tenho mudam?',
        a: 'Não. As regras valem só para novos agendamentos online.',
      },
      { q: 'Cada unidade tem suas regras?', a: 'Sim. Mude para a outra unidade e ajuste lá.' },
    ],
    searchWords: [
      'antecedência mínima',
      'agendamento de última hora',
      'quantos dias antes',
      'agendar com antecedência',
      'menos de 2 horas',
      'limite de agendamento',
      'regras de agendamento',
      'agendar tarde',
    ],
  },
  'approve-bookings': {
    title: 'Conferir cada agendamento online antes de confirmar',
    short:
      'Com [[bookingRules.approve]] ligado, um agendamento online espera sua equipe confirmar ou recusar. Enquanto isso o horário fica guardado. Fica desligado até o dono ligar.',
    steps: [
      'O dono abre [[more.rows.branch]] → [[bookingRules.title]], liga [[bookingRules.approve]] e escolhe [[bookingRules.answer]].',
      'Quando alguém agenda, a recepção e os gerentes recebem um aviso. O cliente vê “[[booking.approval.waiting]]”.',
      'Abra [[tabs.queue]]. Os agendamentos em espera ficam no topo, cada um com o prazo para responder.',
      'Toque em [[requests.confirm]] ou [[requests.decline]]. Ao recusar, você pode escrever um motivo que só sua equipe vê.',
      'Envie ao cliente a mensagem de WhatsApp já pronta.',
    ],
    problems: [
      {
        q: 'E se ninguém responder a tempo?',
        a: 'O horário volta a ficar livre, sua equipe recebe um aviso e a página pede que o cliente ligue para você.',
      },
      {
        q: 'Por quanto tempo o horário fica guardado?',
        a: '12 horas, ou o que você definir de 1 a 48. Nunca depois de uma hora antes da visita.',
      },
      {
        q: 'Quem pode responder?',
        a: 'O dono, os gerentes e a recepção. O profissional vê o agendamento, mas não pode responder.',
      },
      {
        q: 'Os agendamentos feitos pela equipe também esperam?',
        a: 'Não. Só os da sua página de agendamento.',
      },
      {
        q: 'O Saloqo envia a mensagem sozinho?',
        a: 'Não. Ele abre o WhatsApp com o texto pronto, e você envia.',
      },
    ],
    searchWords: [
      'aprovar agendamentos',
      'confirmar agendamento',
      'aceitar ou recusar agendamento',
      'pedido de agendamento',
      'conferir um agendamento antes de confirmar',
      'recusar agendamento',
      'agendamento pendente',
      'confirmação manual',
    ],
  },
  'add-ons': {
    title: 'Adicionais: cobrar mais por cabelo longo, lavagem ou tratamento',
    short:
      'Um serviço pode ter adicionais, cada um com seu preço e seus minutos. Os clientes escolhem na sua página, e sua equipe pode adicionar no pagamento.',
    steps: [
      'Abra [[tabs.more]], toque em [[more.rows.services]] e depois no serviço.',
      'Em [[addOns.title]], toque em [[addOns.addGroup]] e dê um nome, como Comprimento do cabelo.',
      'Escolha [[addOns.pickOne]] ou [[addOns.pickAny]]. Ligue [[addOns.required]] se o cliente precisa escolher.',
      'Escreva cada adicional com [[addOns.extraPrice]] e [[addOns.extraMinutes]]. Toque em [[addOns.addItem]] para mais.',
      'Toque em [[common.save]]. Sua página mostra o novo total e só os horários com tempo suficiente.',
      'No pagamento, toque nos adicionais embaixo do serviço. Cada um tem sua linha no recibo.',
    ],
    problems: [
      {
        q: 'Como cobro mais por cabelo longo?',
        a: 'Crie um grupo chamado Comprimento do cabelo com Curto a 0 e Longo com seu preço extra, e escolha [[addOns.pickOne]].',
      },
      {
        q: 'Um pacote ou assinatura paga os adicionais?',
        a: 'Não. O serviço está coberto, e o adicional é pago normalmente.',
      },
      {
        q: 'E se eu mudar o preço de um adicional depois?',
        a: 'Os agendamentos já feitos mantêm o preço. Recibos antigos nunca mudam.',
      },
      {
        q: 'Posso usar adicionais com pets e visitas em domicílio?',
        a: 'Sim, funcionam do mesmo jeito.',
      },
      { q: 'Posso reembolsar só o adicional?', a: 'Sim. Reembolse o valor dele na venda.' },
    ],
    searchWords: [
      'adicionais',
      'extras',
      'cabelo longo',
      'cobrar mais',
      'preço extra',
      'comprimento do cabelo',
      'serviço extra',
      'opções de um serviço',
    ],
  },
  'price-by-person': {
    title: 'Um preço ou tempo diferente para cada profissional',
    short:
      'Um profissional sênior pode custar mais ou levar mais tempo. O dono define preço e minutos por pessoa dentro do serviço. Vazio significa o preço normal.',
    steps: [
      'Abra [[tabs.more]], toque em [[more.rows.services]] e depois no serviço.',
      'Desça até [[staffPrices.title]].',
      'Ao lado da pessoa, escreva o preço, os minutos ou os dois. Deixe os outros vazios.',
      'Toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'O que os clientes veem na minha página?',
        a: '“A partir de” e o menor preço até escolherem uma pessoa; depois, o preço e o tempo exatos dela.',
      },
      {
        q: 'E se escolherem qualquer um?',
        a: 'Ficam com o preço e o tempo normais. O preço se mantém, não importa quem faça o trabalho.',
      },
      {
        q: 'Qual preço vale no pagamento?',
        a: 'O da pessoa que você escolher para o serviço. Um preço agendado fica como foi agendado.',
      },
      { q: 'Serve para serviços de pets?', a: 'Não. Eles usam um preço por porte e pelagem.' },
      {
        q: 'Está em todos os planos?',
        a: 'Faz parte do Advanced e do Team. Se você mudar para o Starter, os preços salvos ficam, mas não dá para adicionar novos.',
      },
    ],
    searchWords: [
      'preço profissional sênior',
      'preço diferente por profissional',
      'profissional mais caro',
      'preço do barbeiro',
      'preço por funcionário',
      'barbeiro sênior',
      'preço por pessoa',
      'mais tempo',
    ],
  },
  waitlist: {
    title: 'A lista de espera: preencher um agendamento cancelado',
    short:
      'Quando um dia está cheio, os clientes podem entrar na lista de espera. Se um agendamento é cancelado ou mudado e serve para alguém, sua equipe recebe um aviso e oferece o horário no WhatsApp.',
    steps: [
      'O dono abre [[more.rows.branch]] → [[bookingRules.title]] e liga [[bookingRules.waitlist]].',
      'Em um dia cheio, sua página mostra [[booking.waitlist.join]]. O cliente escolhe uma parte do dia.',
      'Para colocar alguém você mesmo, abra [[tabs.more]] → [[more.rows.waitlist]] e toque em [[waitlist.add]].',
      'Quando um horário fica livre, você recebe um aviso. Toque nele para abrir a lista.',
      'Toque em [[waitlist.offer]], escolha o horário e envie a mensagem.',
      'Quando a pessoa disser sim, faça o agendamento normalmente, ou ela agenda na sua página.',
    ],
    problems: [
      {
        q: 'O horário oferecido fica guardado?',
        a: 'Não. É de quem agendar primeiro, e a mensagem diz isso.',
      },
      {
        q: 'Uma cliente quer sexta, mas está cheio. O que faço?',
        a: 'Coloque-a na lista de espera de sexta. Você recebe um aviso quando um horário que serve fica livre.',
      },
      {
        q: 'Por quanto tempo alguém fica na lista?',
        a: 'Até agendar naquele dia, você tirar, a pessoa sair ou o dia acabar.',
      },
      {
        q: 'Quem recebe o aviso?',
        a: 'A recepção e os gerentes. O dono recebe quando não há mais ninguém.',
      },
      {
        q: 'Está em todos os planos?',
        a: 'Faz parte do Advanced e do Team. Funciona para pets, mas não para visitas em domicílio.',
      },
    ],
    searchWords: [
      'lista de espera',
      'dia cheio',
      'sem horários',
      'tudo agendado',
      'sexta cheia',
      'agendamento cancelado',
      'preencher horário vago',
      'esperar horário',
    ],
  },
};
