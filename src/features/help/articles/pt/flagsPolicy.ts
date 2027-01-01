/** Help articles in Portuguese: Booking Flags and the cancellation policy (Release 7 C-1). */
import type { HelpTexts } from '../../model';

export const PT_FLAGS: HelpTexts = {
  'customer-flags': {
    title: 'Avisos de agendamento: pedir pagamento antecipado a um cliente ou parar os agendamentos online dele',
    short: 'O proprietário ou um gerente pode marcar um cliente que falta aos agendamentos. A recepção vê o aviso, mas não o motivo. O aviso fica até alguém remover.',
    steps: [
      'Abra [[tabs.customers]] e toque no cliente.',
      'Em [[customers.selling]] → [[flags.title]], toque em [[flags.set.deposit]] ou [[flags.set.blocked]].',
      'Escolha um motivo e salve.',
      'Para tirar, abra o cliente de novo e toque em [[common.remove]].',
    ],
    problems: [
      {
        q: 'O que um cliente bloqueado vê?',
        a: 'A página de agendamento diz: “[[errors.please_call]]” Ela nunca diz que a pessoa está bloqueada. Quem já tem agendamentos demais pela frente vê a mesma frase.',
      },
      {
        q: 'Minha equipe ainda pode agendar um cliente bloqueado?',
        a: 'Sim. O aviso é só para a sua página de agendamento. Os agendamentos já feitos também continuam.',
      },
      {
        q: 'Quem vê o motivo?',
        a: 'Só o proprietário e os gerentes. Você escolhe de uma lista curta, assim ninguém escreve nada ofensivo.',
      },
      {
        q: 'O que faz [[flags.deposit]]?',
        a: 'Sua equipe vê uma nota ao agendar para esse cliente e recebe um pagamento antecipado antes. Sua página de agendamento não pede pagamento antecipado.',
      },
      {
        q: 'Por que um bloqueio não funciona?',
        a: 'O cliente precisa de um número de telefone válido na página dele. A página de agendamento só conhece o número digitado, então outro número não fica bloqueado.',
      },
      {
        q: 'O aviso termina sozinho?',
        a: 'Não. A página do cliente mostra desde quando ele está lá, para você decidir.',
      },
      {
        q: 'Está em todos os planos?',
        a: 'Sim.',
      },
    ],
    searchWords: [
      'bloquear um cliente',
      'bloqueio de cliente ao agendar online',
      'lista negra',
      'cliente que não aparece',
      'faltas repetidas',
      'impedir agendamento online',
      'pedir sinal',
      'pedir pagamento antecipado',
      'desbloquear cliente',
    ],
  },
  'cancellation-policy': {
    title: 'Política de cancelamento: o cliente aceita seu texto antes de agendar online',
    short: 'Escreva sua própria política de cancelamento. Na sua página de agendamento o cliente lê e marca uma caixa antes de agendar. O agendamento guarda o texto daquele dia e a hora do aceite.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branch]].',
      'Em [[booking.owner.title]], toque em [[bookingRules.title]].',
      'Ative [[policy.title]].',
      'Escolha um idioma e escreva seu texto. Faça o mesmo em outros idiomas, se quiser.',
      'Toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'Onde vejo que um cliente aceitou?',
        a: 'Abra o agendamento na fila. Em [[policy.title]] você vê quando ele aceitou e o texto.',
      },
      {
        q: 'E se eu mudar o texto depois?',
        a: 'Os novos agendamentos usam o texto novo. Os já feitos ficam com o deles.',
      },
      {
        q: 'E os agendamentos feitos pela minha equipe?',
        a: 'Também guardam a política, mas sem a caixa marcada, porque o cliente não marcou.',
      },
      {
        q: 'O que um cliente vê em outro idioma?',
        a: 'Seu texto no idioma dele, se você escreveu. Se não, o inglês ou o primeiro idioma escrito.',
      },
      {
        q: 'A Saloqo confere minha política ou cobra dos meus clientes?',
        a: 'Não. O texto é seu, e a Saloqo nunca cobra dos seus clientes. Pergunte a um consultor local se não souber o que pode pedir.',
      },
      {
        q: 'Está em todos os planos?',
        a: 'Sim. Fica desligada até o proprietário ativar.',
      },
    ],
    searchWords: [
      'termos e condições',
      'cancelamento em cima da hora',
      'regras de cancelamento',
      'cliente aceita',
      'caixa de aceite',
      'sem reembolso',
      'política na página de agendamento',
    ],
  },
};
