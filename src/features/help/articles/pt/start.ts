/** Portuguese (Brazil) text of the "start" help articles (Help A to Z, Part 3): the English articles in ../start.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_START: HelpTexts = {
  'getting-started': {
    title: 'Primeiros passos: seu primeiro dia com o Saloqo',
    short:
      'Crie sua conta de proprietário e responda às cinco perguntas de configuração. Depois, o cartão [[home.setup.title]] no Início leva você por 11 etapas, uma de cada vez, e só marca uma etapa quando ela está mesmo feita.',
    steps: [
      'Na página de entrada, toque em [[auth.signIn.createAccount]] e crie sua conta de proprietário.',
      'Responda aos cinco passos de configuração: [[setup.steps.mode.title]], [[setup.steps.business.title]], [[setup.steps.country.title]], [[setup.steps.branch.title]] e [[setup.steps.tax.title]]. Depois toque em [[setup.create]].',
      'Abra [[tabs.home]]. O cartão [[home.setup.title]] mostra quantas das 11 etapas estão feitas e qual é a próxima.',
      'Toque em [[home.setup.action]]. Ele abre a tela da próxima etapa.',
      'As 11 etapas: adicionar os dados do seu salão (endereço, telefone e dias de funcionamento), revisar seus serviços, adicionar sua equipe, confirmar as configurações de imposto, definir o saldo inicial do caixa, contar seu estoque inicial, adicionar seus fornecedores, ligar o agendamento online, adicionar seu link de avaliações do Google, fazer sua primeira venda e fechar seu primeiro dia.',
      'Depois das 11 etapas, o cartão sugere mais duas que valem a pena: [[home.setup.steps.prepaid]] e [[home.setup.steps.loyalty]]. Toque em [[home.setup.notNow]] para escondê-lo por 7 dias.',
    ],
    problems: [
      {
        q: 'Por que não vejo [[home.setup.title]]?',
        a: 'Só o proprietário vê, para a filial aberta agora, e ele some quando todas as etapas estão feitas. [[home.setup.notNow]] esconde o cartão por 7 dias neste aparelho quando só restam as etapas novas ou as duas extras.',
      },
      {
        q: 'Por que ainda aparece [[home.setup.steps.services]]?',
        a: 'Este passo fica feito quando você olha seus serviços: altere, adicione ou exclua um em Mais → [[more.rows.services]]. Pelo menos um serviço precisa estar à venda.',
      },
      {
        q: 'Por que uma etapa que fiz não está marcada?',
        a: 'Cada etapa é verificada no seu salão, então só é marcada quando está mesmo feita. Os dados do salão precisam de endereço, telefone e dias de funcionamento. Os serviços precisam de preço acima de 0. A etapa da equipe conta a equipe desta filial, com ou sem acesso. O primeiro dia conta quando um fechamento é enviado, não um rascunho.',
      },
      {
        q: 'Por que ainda não consigo salvar vendas ou agendamentos?',
        a: 'Quando o período grátis do salão termina, nada novo pode ser salvo até o plano ser ativado. O proprietário abre Mais → [[more.rows.settings]] → [[more.rows.plan]].',
      },
    ],
    searchWords: [
      'configurar',
      'configuracao',
      'começar',
      'comecar',
      'primeira vez',
      'salão novo',
      'barbearia nova',
      'cadastro inicial',
      'como iniciar',
      'tutorial',
    ],
  },
  'salon-details': {
    title: 'Mudar o nome do salão, o logotipo e os contatos',
    short:
      'O nome do salão fica em Seu perfil. O nome da filial, o endereço, o telefone e o logotipo ficam em Configurações da filial, para a filial que você tem aberta.',
    steps: [
      'Para mudar o nome do salão: abra [[tabs.more]] → [[more.yourAccount]] e toque no seu nome no topo. Em [[profile.salon]], digite o novo [[profile.salonName]] e toque em [[profile.save]].',
      'Para mudar os dados da filial: abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branch]].',
      'Em [[branch.details]], altere o [[branch.fields.name]], o [[branch.fields.address]] ou o [[branch.fields.phone]].',
      'Para o logotipo: em [[branch.seller.title]], toque em [[branch.logo.add]] (ou [[branch.logo.change]]) e escolha uma imagem. O logotipo é salvo sozinho.',
      'No mesmo lugar você pode adicionar a [[branch.seller.legalName]] e o [[branch.seller.licenceNumber]]. Eles saem impressos nos recibos.',
      'Toque em [[common.save]] no final da tela.',
    ],
    problems: [
      {
        q: 'Por que não vejo Configurações da filial?',
        a: 'Só o proprietário pode mudar os dados do salão e da filial.',
      },
      {
        q: 'Por que os dados da minha outra filial não mudaram?',
        a: 'Configurações da filial mudam só a filial que você tem aberta. Abra a outra em Mais → [[more.rows.settings]] → [[more.rows.branches]] → [[branches.open]] e depois altere.',
      },
      {
        q: 'Por que meu número de telefone não salva?',
        a: 'Use o número completo. Se ainda for recusado, comece com + e o código do país.',
      },
    ],
    searchWords: [
      'renomear salão',
      'nome da empresa',
      'nome do negocio',
      'endereco',
      'telefone',
      'logo',
      'foto do salão',
      'número da licença',
      'barbearia',
      'contato',
    ],
  },
  branches: {
    title: 'Adicionar uma filial ou mudar os dados dela',
    short:
      'Adicione uma filial em Mais → Configurações → Filiais. Para mudar uma filial, abra-a ali primeiro; depois, Configurações da filial mudam essa filial.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branches]].',
      'Toque em [[branches.new]].',
      'Digite o [[branches.name]], o [[branch.fields.address]] e o [[branch.fields.phone]], e escolha o [[branch.mode]].',
      'Toque em [[branches.add]]. A nova filial começa com as mesmas configurações de imposto, recibo e dias de funcionamento da sua primeira filial.',
      'Para trabalhar em uma filial, toque em [[branches.open]] ao lado dela. O app inteiro passa a mostrar essa filial.',
      'Para mudar os dados dela, abra [[tabs.more]] → [[more.rows.settings]] → [[more.rows.branch]] e toque em [[common.save]] quando terminar.',
    ],
    problems: [
      {
        q: 'Por que não consigo adicionar uma filial?',
        a: 'Só o proprietário adiciona filiais. Cada filial precisa de um nome próprio, e um salão pode ter até 20 filiais.',
      },
      {
        q: 'Uma nova filial custa mais?',
        a: 'Quando os planos estão ativos, cada filial soma seu próprio preço mensal a partir do próximo pagamento. O app mostra o preço antes de você adicionar. Nada é cobrado nesse momento.',
      },
      {
        q: 'Por que minha equipe não está na nova filial?',
        a: 'Os logins ficam na filial em que foram criados. Abra a nova filial e adicione a equipe dela em Mais → [[more.rows.staff]].',
      },
    ],
    searchWords: [
      'nova filial',
      'segunda loja',
      'outra unidade',
      'outro endereço',
      'trocar de filial',
      'abrir filial',
      'varias filiais',
      'unidades',
      'loja',
    ],
  },
  'opening-hours': {
    title: 'Definir dias e horários de funcionamento',
    short:
      'O proprietário escolhe os dias em que a filial abre. Os turnos de cada pessoa da equipe decidem quais horários podem ser agendados, dentro do horário habitual da filial, se você definir um.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branch]] (só o proprietário).',
      'Em [[branch.fields.openDays]], toque em um dia para ligar ou desligar. Depois toque em [[common.save]].',
      'Para os horários, abra [[tabs.more]] → [[more.rows.staff]] e toque em uma pessoa da equipe.',
      'Ao lado de [[staff.roster]], toque em [[staff.editRoster]].',
      'Para cada dia em que a pessoa trabalha, defina [[staff.from]] e [[staff.to]] no formato 24 horas, como 09:00 e 18:30. Deixe as folgas em branco.',
      'Toque em [[staff.saveRoster]]. Faça o mesmo para cada pessoa da equipe.',
    ],
    problems: [
      {
        q: 'Posso definir horário de abertura e fechamento para a filial inteira?',
        a: 'Sim. A configuração pede uma vez para todos os dias abertos. Depois, o proprietário abre [[more.rows.branch]] → [[hours.usual.title]] para mudar cada dia. A fila, o calendário e a página de agendamento seguem esse horário. Até serem definidos, a página de agendamento não mostra [[booking.everyDay]].',
      },
      {
        q: 'Por que não consigo mudar os dias de funcionamento?',
        a: 'Só o proprietário pode. Um gerente pode mudar os turnos da equipe.',
      },
      {
        q: 'Por que alguém aparece como atrasado?',
        a: 'Registrar a entrada depois do início do turno (10 minutos, por padrão) conta como atraso. Quem não tem turnos nunca aparece como atrasado.',
      },
    ],
    searchWords: [
      'horario de funcionamento',
      'expediente',
      'horario de trabalho',
      'dia fechado',
      'feriado',
      'turnos',
      'escala',
      'folga',
      'agenda',
      'horário de abertura',
    ],
  },
  'special-hours': {
    title: 'Fechar em um feriado ou definir o horário do Ramadã',
    short:
      'Os horários especiais mudam o funcionamento só em algumas datas: um dia fechado, um feriado ou outro horário, como no Ramadã. Os clientes não podem agendar fora deles, e o horário normal volta sozinho.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.hours]].',
      'Toque em [[hours.add]]. Para um feriado, toque em [[hours.holidays.title]]. Para o mês inteiro do Ramadã, toque em [[hours.ramadan.title]].',
      'Escolha [[hours.kind.closed]] ou [[hours.kind.open]], depois [[hours.fields.from]] e [[hours.fields.to]].',
      'Com outro horário, defina [[hours.from]] e [[hours.to]]. Uma noite pode passar da meia-noite, até as 6 da manhã. Em [[hours.staff.title]], você pode dar a uma pessoa outro horário ou a folga.',
      'Toque em [[common.save]]. Os agendamentos que não cabem mais aparecem em [[hours.bookings.title]]. Mude ou cancele cada um e avise o cliente. Nada é cancelado sozinho.',
      'Toque em [[hours.share.title]] para enviar o horário pelo WhatsApp ou salvar uma imagem. Mude você também no Google.',
    ],
    problems: [
      {
        q: 'Por que não consigo adicionar horários especiais?',
        a: 'Só o proprietário e os gerentes podem. Os outros podem ver.',
      },
      {
        q: 'O que os clientes veem?',
        a: 'A página de agendamento mostra o horário de 14 dias antes até o último dia, e não oferece os horários fechados.',
      },
      {
        q: 'Quem trabalha nesses dias?',
        a: 'Quem normalmente trabalha naquele dia da semana trabalha no horário especial. Quem está de folga continua de folga. Um dia fechado nunca muda um salário.',
      },
      {
        q: 'Posso atender alguém em um dia fechado?',
        a: 'Sim. Só os agendamentos param. Clientes sem hora marcada e vendas continuam funcionando.',
      },
    ],
    searchWords: [
      'feriado',
      'natal',
      'ano novo',
      'carnaval',
      'ramadã',
      'fechar o salão',
      'dia fechado',
      'horario diferente',
      'fechado para ferias',
    ],
  },
  breaks: {
    title: 'Adicionar uma pausa de oração, almoço ou tarde',
    short:
      'Uma pausa interrompe os agendamentos no mesmo horário nos dias que você escolher, para a filial inteira ou para uma pessoa. Não há pausa até você adicionar uma.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.hours]] e toque em [[hours.tabs.breaks]].',
      'Toque em [[hours.breaks.add]] e escolha a pausa, por exemplo [[hours.breaks.names.friday_prayer]] ou [[hours.breaks.names.lunch]].',
      'Confira [[hours.breaks.days]], [[hours.from]] e [[hours.to]]. Em [[hours.breaks.who]], escolha [[hours.breaks.everyone]] ou uma pessoa.',
      'Toque em [[common.save]]. A pausa fica cinza no calendário e, durante ela, a fila diz quando todos voltam.',
    ],
    problems: [
      {
        q: 'Um cliente sem hora marcada pode vir durante uma pausa?',
        a: 'Sim. Uma pausa só interrompe os agendamentos. Você ainda pode adicionar um cliente sem hora marcada e fazer uma venda.',
      },
      {
        q: 'Como mudo ou removo uma pausa?',
        a: 'Toque na pausa na lista e mude, ou toque em [[hours.breaks.remove]]. Os dias passados ficam como estavam.',
      },
    ],
    searchWords: [
      'hora do almoço',
      'almoço',
      'intervalo',
      'descanso',
      'bloquear horário',
      'oração de sexta',
      'parar agendamentos',
      'pausa',
    ],
  },
  'day-end': {
    title: 'Aberto depois da meia-noite: quando o dia termina',
    short:
      'O dia termina à meia-noite. Se você trabalha até mais tarde, deixe o dia terminar até as 6 da manhã: as vendas da madrugada contam na mesma noite, também no fechamento e nos relatórios. Aqui você também define o horário habitual e o fuso horário da filial.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] → [[more.rows.branch]] e toque em [[hours.usual.title]] (só o proprietário).',
      'Em [[hours.usual.day]], escolha a hora e toque em [[common.save]]. O app diz a partir de que dia vale.',
      'Para uma filial em outro fuso horário, ative [[hours.usual.ownZone]], procure a cidade e toque em [[common.save]].',
      'Para um horário fixo, ative um dia em [[hours.usual.week]], defina [[hours.from]] e [[hours.to]] e toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'As vendas e os relatórios antigos mudam?',
        a: 'Não. Os dias que já terminaram nunca mudam.',
      },
      {
        q: 'E se eu fechar mais tarde só no Ramadã?',
        a: 'Deixe em [[hours.dayEnd.midnight]]. Em [[more.rows.hours]], o dia pode terminar mais tarde só nessas datas.',
      },
      {
        q: 'Preciso definir um horário habitual?',
        a: 'Não. Sem ele, os agendamentos seguem os turnos. Com ele, só são aceitos agendamentos dentro desse horário.',
      },
    ],
    searchWords: [
      'depois da meia-noite',
      'madrugada',
      'até tarde',
      'hora de fechar',
      'hora de abrir',
      'fuso horário',
      'fim do dia',
      'vendas da noite',
    ],
  },
  'salon-type': {
    title: 'Escolher o tipo de salão (e o que ele muda)',
    short:
      'O tipo de salão muda o visual do app e as palavras dele, para todos naquela filial. Por exemplo, a equipe é chamada de Barbeiro, Profissional ou Terapeuta.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branch]].',
      'Em [[branch.mode]], toque no tipo que combina: [[auth.salonType.gents]], [[auth.salonType.ladies]], [[auth.salonType.unisex]] ou [[auth.salonType.wellness]]. Para pets, escolha [[auth.salonType.pets]].',
      'Toque em [[branch.switchTo]] para confirmar.',
      'O app muda o visual e as palavras na hora para todos que entraram nesta filial. Seus serviços, clientes e vendas continuam como estão.',
    ],
    problems: [
      {
        q: 'Por que as palavras mudaram para a minha equipe?',
        a: 'O tipo de salão é definido por filial e vale para todos que trabalham nela.',
      },
      {
        q: 'Onde estão as Salas?',
        a: 'As salas de tratamento aparecem em Configurações da filial só em filiais do tipo [[auth.salonType.ladies]] e [[auth.salonType.wellness]].',
      },
      {
        q: 'Por que não consigo mudar o tipo de salão?',
        a: 'Só o proprietário pode mudar.',
      },
      {
        q: 'Posso mudar para [[auth.salonType.pets]] ou sair dele?',
        a: 'Só enquanto a filial não tiver vendas nem agendamentos abertos, porque os serviços são para pets. Se o salão já funciona, adicione uma nova filial.',
      },
    ],
    searchWords: [
      'modo do salão',
      'barbearia',
      'salão feminino',
      'salão masculino',
      'unissex',
      'spa',
      'mudar visual',
      'tema',
      'aparencia',
      'cores',
    ],
  },
  'add-to-phone': {
    title: 'Adicione o Saloqo ao seu celular',
    short:
      'Coloque o Saloqo na tela inicial com um ícone próprio, para ele abrir em tela cheia como um app. Não precisa baixar nada de uma loja.',
    steps: [
      'Abra www.saloqo.com no Safari ou no Chrome no iPhone, ou no Chrome no Android, e entre.',
      'Abra [[tabs.more]] → [[more.yourAccount]] e toque em [[addToPhone.title]].',
      'A página mostra os passos para o seu celular e navegador. Siga um por um.',
      'A partir de agora, abra o Saloqo pelo novo ícone.',
    ],
    problems: [
      {
        q: 'Por que aparece que este navegador não consegue adicionar o Saloqo?',
        a: 'Alguns navegadores não conseguem adicionar apps. Abra www.saloqo.com no Chrome, no Edge ou no Safari.',
      },
    ],
    searchWords: [
      'instalar',
      'tela inicial',
      'icone do app',
      'atalho',
      'baixar app',
      'instalar aplicativo',
      'aplicativo',
      'telemovel',
      'ecrã inicial',
    ],
  },
  language: {
    title: 'Mudar o idioma do app',
    short:
      'Cada pessoa escolhe o próprio idioma em Mais → Sua conta. O Saloqo está em inglês, árabe, hindi, urdu, espanhol, francês e português.',
    steps: [
      'Abra [[tabs.more]] → [[more.yourAccount]].',
      'Em [[more.app]], toque em [[language.title]].',
      'Escolha seu idioma. O app muda na hora.',
    ],
    problems: [
      {
        q: 'Por que o app reiniciou?',
        a: 'Trocar entre árabe ou urdu e qualquer outro idioma reinicia o app, para virar o layout da direita para a esquerda ou voltar.',
      },
      {
        q: 'Por que minha equipe não ficou com o meu idioma?',
        a: 'O idioma vale só para você. Cada pessoa escolhe o seu.',
      },
    ],
    searchWords: [
      'lingua',
      'portugues',
      'ingles',
      'espanhol',
      'arabe',
      'traduzir',
      'trocar idioma',
      'mudar lingua',
    ],
  },
};
