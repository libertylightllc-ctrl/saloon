/** Portuguese (Brazil) text of the "pay" help articles (Help A to Z, Part 3): the English articles in ../pay.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_PAY: HelpTexts = {
  payroll: {
    title: 'Fazer a folha de pagamento',
    short:
      'Uma vez por mês: calcule a folha, confira, aprove e pague cada pessoa em dinheiro ou por transferência. Nos Emirados Árabes, para quem recebe pelo WPS você também marca quando o banco enviou.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.payroll]]. Escolha o mês no topo.',
      'Para lançar antes um bônus, desconto ou adiantamento, toque em [[payroll.adjustments]] e depois em [[common.new]].',
      'Toque em [[payroll.generate]]. O salário-base, a comissão, as licenças, os bônus, os descontos e os adiantamentos são somados para cada pessoa.',
      'Confira cada pessoa. Se algo mudou desde então, toque em [[payroll.regenerate]]. Quando a folha está desatualizada, um aviso no topo mostra a comissão de agora e a desta folha.',
      'O proprietário toca em [[payroll.approve]]. Nada entra nos livros antes disso.',
      'Toque em uma pessoa e depois em [[payroll.payBy.cash]] ou [[payroll.payBy.bank]]. Para uma transferência, você pode escolher o dia em que ela saiu.',
      'Só nos Emirados Árabes: para quem está marcado como [[staff.wpsYes]], abra o holerite e toque em [[payroll.wpsMark]] quando o banco tiver enviado o salário. Aí aparece [[payroll.wps.proven]].',
    ],
    problems: [
      {
        q: 'Já paguei a comissão. Ela é paga duas vezes?',
        a: 'Não. A comissão marcada como paga em [[more.rows.commission]] fica fora da folha daquele mês.',
      },
      {
        q: 'Por que não consigo aprovar a folha?',
        a: 'Só o proprietário aprova; o contador calcula. Se os dados de pagamento mudaram depois do cálculo, toque primeiro em [[payroll.regenerate]]. Antes do fim do mês, use [[payroll.early.approve]] e dê um motivo.',
      },
      {
        q: 'Por que não consigo mudar um mês aprovado?',
        a: '[[errors.payroll_approved]] Lance o bônus ou o desconto no próximo mês.',
      },
      {
        q: 'Existe um arquivo WPS para enviar ao banco?',
        a: 'Não. Você só marca cada salário pelo WPS quando o banco enviou. Guarde o papel do banco na sua loja. O WPS só aparece para salões nos Emirados Árabes; nos outros lugares, você paga e baixa cada holerite em PDF.',
      },
      {
        q: 'Por que a comissão é diferente em outras telas?',
        a: 'A folha guarda os números do momento em que foi calculada. [[more.rows.commission]] e Relatórios contam todas as vendas até agora. Toque em [[payroll.regenerate]].',
      },
    ],
    searchWords: [
      'folha',
      'salario',
      'salários',
      'pagar funcionarios',
      'pagamento da equipe',
      'holerite',
      'contracheque',
      'mensal',
      'adiantamento',
      'vale',
      'bonus',
      'ordenado',
      'folha desatualizada',
      'comissao diferente na folha',
    ],
  },
  commission: {
    title: 'Definir a comissão de uma pessoa da equipe',
    short:
      'Cada pessoa da equipe tem uma porcentagem de comissão no cadastro. Ela ganha sobre os serviços que faz, depois do desconto e sem imposto, e o total aparece em [[more.rows.commission]].',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.staff]].',
      'Toque na pessoa.',
      'Toque em [[common.edit]].',
      'Digite a [[staff.fields.commission]], por exemplo 30.',
      'Toque em [[common.save]].',
      'A comissão conta em cada venda em que a pessoa é escolhida como profissional do serviço.',
    ],
    problems: [
      {
        q: 'Por que não consigo mudar a comissão?',
        a: 'Só o proprietário edita os cadastros da equipe. O número precisa estar entre 0 e 100.',
      },
      {
        q: 'Por que não há comissão sobre gorjeta, pacote ou assinatura?',
        a: 'A gorjeta vai inteira para a pessoa da equipe, então não há comissão sobre ela. Ninguém ganha comissão sobre pacotes e assinaturas.',
      },
      {
        q: 'Posso dar porcentagens diferentes para serviços diferentes?',
        a: 'Não. Há uma porcentagem por pessoa. Você pode pagar um extra como bônus em [[payroll.adjustments]].',
      },
    ],
    searchWords: [
      'comissao',
      'comisão',
      'porcentagem',
      'percentual',
      'como é calculada',
      'calculo da comissao',
      'ganho do barbeiro',
      'repasse',
      'parceria',
    ],
  },
  'my-pay': {
    title: 'Meus ganhos: o que a pessoa da equipe vê',
    short:
      'Meus ganhos mostra sua comissão e suas gorjetas deste mês, qualquer adiantamento, bônus ou desconto, e seus holerites depois que o proprietário aprova um mês.',
    steps: [
      'Toque em [[tabs.pay]] embaixo.',
      'No topo, veja [[myPay.commission]], [[myPay.advances]] e [[myPay.tips]].',
      'Em [[myPay.thisMonth]], veja cada bônus, desconto ou adiantamento.',
      'Em [[myPay.payslips]], toque em um mês para ver o holerite completo.',
      'Toque em [[payroll.slip.download]] para guardar uma cópia.',
      'Para ver suas vendas, abra [[tabs.more]] e toque em [[more.rows.myReport]].',
    ],
    problems: [
      {
        q: 'Onde está a comissão que me pagaram?',
        a: 'Quando a comissão é paga à parte, [[myPay.title]] mostra o valor e o dia do pagamento.',
      },
      {
        q: 'Por que não vejo um holerite?',
        a: 'Seus holerites aparecem depois que o proprietário aprova um mês.',
      },
      {
        q: 'Por que minha comissão parece baixa?',
        a: 'A comissão só conta nos serviços em que você é escolhido na venda, depois do desconto e sem imposto. Peça à recepção para escolher você em cada serviço.',
      },
      {
        q: 'Por que não vejo Meus ganhos?',
        a: 'Meus ganhos é só para logins de profissionais. O proprietário e o contador veem o pagamento de todos em [[more.rows.payroll]].',
      },
    ],
    searchWords: [
      'quanto ganhei',
      'meu salario',
      'minha comissão',
      'minhas gorjetas',
      'holerite',
      'contracheque',
      'recibo de pagamento',
      'meu pagamento',
      'extrato',
    ],
  },
  attendance: {
    title: 'Registrar entrada e saída',
    short:
      'Os profissionais e a recepção registram a entrada no Início. O proprietário e os gerentes podem registrar para qualquer pessoa em Frequência e corrigir uma saída esquecida.',
    steps: [
      'Em [[tabs.home]], encontre [[attendance.myDay]] e toque em [[attendance.clockIn]] quando começar.',
      'Vai sair um pouco? Toque em [[attendance.startBreak]] e depois em [[attendance.endBreak]] quando voltar.',
      'No fim do dia, toque em [[attendance.clockOut]] e confirme.',
      'Proprietário ou gerente: abra [[tabs.more]] e toque em [[more.rows.attendance]] para ver quem está presente, atrasado ou de folga hoje.',
      'Toque no botão ao lado de uma pessoa para registrar por ela, digite o [[attendance.time]] e confirme.',
      'Nas saídas esquecidas, toque em [[attendance.missed.fix]] e digite a hora em que a pessoa saiu.',
    ],
    problems: [
      {
        q: 'Por que não vejo Meu dia no Início?',
        a: 'Aparece para profissionais e recepção que têm cadastro na equipe desta filial. O proprietário e os gerentes usam [[more.rows.attendance]].',
      },
      {
        q: 'Registrei a saída por engano. O que faço?',
        a: 'Toque em [[attendance.backToWork]]. Seu dia continua, e o tempo fora conta como intervalo.',
      },
      {
        q: 'Por que a recepção precisa de PIN para registrar a entrada de outra pessoa?',
        a: 'Registrar por outra pessoa precisa do PIN de um gerente ou do proprietário, para ninguém bater o ponto por um amigo.',
      },
    ],
    searchWords: [
      'bater ponto',
      'ponto',
      'ponto eletronico',
      'presença',
      'frequencia',
      'entrada',
      'saida',
      'intervalo',
      'atraso',
      'horas trabalhadas',
      'picar o ponto',
    ],
  },
  'leave-request': {
    title: 'Pedir licença',
    short:
      'Peça licença em Mais → Licenças. O proprietário ou um gerente aprova, e você recebe um alerta com a resposta.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.leave]].',
      'Se você vir abas, toque em [[leave.tabs.mine]]. Os dias usados e os que sobram aparecem aqui.',
      'Toque em [[leave.request]].',
      'Escolha o [[leave.fields.type]] e a data em [[leave.fields.from]].',
      'Escolha [[leave.fields.length]]. Para mais de um dia, escolha a data em [[leave.fields.to]].',
      'Adicione uma [[leave.fields.note]] se quiser e toque em [[leave.request]].',
    ],
    problems: [
      {
        q: 'Por que não consigo enviar meu pedido?',
        a: '[[errors.leave_overlaps]] Ou as datas estão fora do seu período no salão ou a mais de um ano no futuro.',
      },
      {
        q: 'Como retiro um pedido?',
        a: 'Abra o pedido e toque em [[leave.withdraw]] enquanto ele ainda está [[leave.status.requested]].',
      },
      {
        q: 'Por que um gerente não consegue aprovar a própria licença?',
        a: 'A licença do próprio gerente é decidida pelo proprietário.',
      },
    ],
    searchWords: [
      'folga',
      'ferias',
      'férias anuais',
      'dia de folga',
      'atestado',
      'doente',
      'licença médica',
      'tirar folga',
      'pedir ferias',
      'ausência',
    ],
  },
  'leave-approve': {
    title: 'Aprovar licenças e definir os tipos de licença',
    short:
      'Os pedidos de licença ficam aguardando em Mais → Licenças. O proprietário define os tipos de licença e os dias por ano de cada pessoa.',
    steps: [
      'Abra [[tabs.more]], toque em [[more.rows.leave]] e depois em [[leave.tabs.requests]].',
      'Toque em um pedido. Confira o [[leave.fields.pay]] e adicione uma [[leave.fields.note]] se quiser.',
      'Toque em [[leave.approve]] ou [[leave.decline]]. A pessoa recebe um alerta.',
      'Se ela tiver agendamentos nesses dias, toque em [[leave.bookingsButton]] e mude cada um.',
      'Para lançar uma licença você mesmo, toque em [[leave.tabs.branch]] e depois em [[leave.add]].',
      'Proprietário: para definir os tipos, abra [[tabs.more]] → [[more.rows.settings]], toque em [[more.rows.leaveTypes]] e depois em [[leave.settings.add]] ou em um tipo.',
      'Proprietário: para definir os dias por ano, abra [[more.rows.staff]], toque na pessoa e toque em [[leave.allowance.button]].',
    ],
    problems: [
      {
        q: 'Por que não consigo mudar o pagamento de uma licença?',
        a: '[[errors.leave_pay_approved]]',
      },
      {
        q: 'Por que não consigo aprovar minha própria licença?',
        a: 'A licença do próprio gerente é decidida pelo proprietário.',
      },
      {
        q: 'Por que não vejo Tipos de licença?',
        a: 'Só o proprietário define os tipos de licença e o ano de licenças.',
      },
    ],
    searchWords: [
      'aprovar ferias',
      'aprovar folga',
      'recusar licença',
      'pedidos de folga',
      'tipos de folga',
      'dias de ferias por ano',
      'saldo de ferias',
      'ausencias',
      'atestado',
    ],
  },
  approvals: {
    title: 'Aprovações: o que aguarda o proprietário',
    short:
      'O que está esperando por você aparece no Início, em Requer atenção. Aprovações é o registro do mês de cada aprovação com PIN e de cada ação acima do limite, com nomes e motivos.',
    steps: [
      'Abra [[tabs.home]] e veja em [[home.needsAttention]]: fechamentos de caixa, folha, estoque, contas e outras coisas que aguardam você.',
      'Os pedidos de licença aguardam em [[more.rows.leave]], em [[leave.tabs.requests]].',
      'As entregas aguardando preços aparecem em [[deliveries.title]].',
      'Para ver o que foi permitido, abra [[tabs.more]] e toque em [[more.rows.approvals]].',
      'Escolha o mês no topo.',
      'Cada linha mostra quem pediu, quem aprovou com o PIN e o motivo. Toque em uma venda para abrir.',
    ],
    problems: [
      {
        q: 'Por que a recepção recebe [[errors.approval_needed]]?',
        a: 'O limite dela foi atingido, por exemplo um desconto grande ou um reembolso. Um gerente ou o proprietário digita o PIN de troca rápida nesse aparelho.',
      },
      {
        q: 'Por que aparece que ninguém aqui pode aprovar?',
        a: 'O proprietário ou um gerente da filial precisa primeiro definir um PIN de troca rápida em Mais → [[more.yourAccount]] → [[more.rows.pin]].',
      },
      {
        q: 'Por que não vejo Aprovações?',
        a: 'Só o proprietário e os gerentes veem; um gerente vê a própria filial.',
      },
    ],
    searchWords: [
      'aprovar',
      'autorizações',
      'pendencias',
      'pendentes',
      'aguardando aprovação',
      'pin do gerente',
      'historico de aprovacoes',
      'requer atenção',
      'alertas do dono',
    ],
  },
  'pay-commission': {
    title: 'Marcar a comissão como paga',
    short:
      'Veja as vendas e a comissão de cada pessoa por dia e mês, e marque um mês como pago. Um mês só é pago uma vez, aqui ou em uma folha.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.commission]].',
      'Escolha o mês.',
      'Toque em [[commission.markPaid]] ao lado da pessoa.',
      'Escolha dinheiro ou banco e confirme. O dinheiro sai da gaveta hoje.',
      'A pessoa vê isso em [[myPay.title]].',
    ],
    problems: [
      {
        q: 'Por que não consigo marcar este mês como pago?',
        a: 'O mês precisa ter terminado. Quem já saiu pode ser pago na hora. Se aparecer [[commission.inPayroll]], a folha paga.',
      },
      {
        q: 'Marquei a pessoa errada',
        a: 'O proprietário toca em [[commission.undo]] e escreve um motivo. Os dois lançamentos ficam nos registros.',
      },
      {
        q: 'Diz que as vendas mudaram depois do pagamento',
        a: 'Uma venda foi reembolsada ou adicionada depois. Confira o novo valor e acerte a diferença com a pessoa.',
      },
      {
        q: 'A folha mostra outra comissão. Por quê?',
        a: 'Ela foi calculada antes das últimas vendas. Abra [[more.rows.payroll]] e toque em [[payroll.regenerate]]. Até lá, não pode ser aprovada.',
      },
    ],
    searchWords: ['pagar comissão', 'comissão paga', 'comissão diária', 'comissão por dia', 'comissão do barbeiro'],
  },
};
