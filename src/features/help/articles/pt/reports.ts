/** Portuguese (Brazil) text of the "reports" help articles (Help A to Z, Part 3): the English articles in ../reports.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_REPORTS: HelpTexts = {
  reports: {
    title: 'Relatórios: vendas, equipe, serviços',
    short:
      'Os relatórios mostram um mês de cada vez: vendas por dia, vendas e serviços por pessoa da equipe, fechamento de caixa, estoque e mais. Imprima, compartilhe um PDF ou exporte um CSV.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.reports]]. O contador toca em [[tabs.reportsTab]] embaixo.',
      'Toque em um relatório no topo, por exemplo [[reports.types.monthly]] ou [[reports.types.staff]].',
      'Escolha o mês.',
      '[[reports.types.monthly]] mostra vendas, gorjetas, serviços, reembolsos e despesas de cada dia. As gorjetas reembolsadas aparecem ao lado.',
      '[[reports.types.staff]] mostra os serviços, vendas, comissão, gorjetas e dias trabalhados de cada pessoa. Aqui as gorjetas são após os reembolsos.',
      '[[reports.types.prepaid]] mostra quem tem pacotes, assinaturas, cartões-presente e pontos, na data de hoje.',
      'Toque em [[reports.csv]] para ter uma planilha, ou compartilhe ou imprima um PDF.',
    ],
    problems: [
      {
        q: 'Por que vejo menos relatórios que o proprietário?',
        a: 'Um gerente vê os relatórios para tocar a filial, sem a contabilidade. Um profissional vê só a própria linha, em Mais → [[more.rows.myReport]].',
      },
      {
        q: 'Por que não vejo um relatório de impostos?',
        a: 'Os relatórios de impostos só aparecem quando o imposto está ligado na filial.',
      },
      {
        q: 'Por que não consigo exportar a lista de clientes?',
        a: 'Só o proprietário pode tirar a lista de clientes do app.',
      },
      {
        q: 'Quais dias aparecem em [[reports.control.title]]?',
        a: 'Todos os dias cujo dinheiro ainda falta contar. Também os contados com um dia posterior e os dias sem dinheiro; esses não precisam de nada.',
      },
    ],
    searchWords: [
      'relatorio',
      'relatório mensal',
      'vendas do mes',
      'faturamento',
      'resultado',
      'desempenho',
      'estatisticas',
      'exportar',
      'planilha',
      'excel',
      'vendas por funcionario',
    ],
  },
  compliance: {
    title: 'Conformidade: licenças e documentos com data de vencimento',
    short:
      'Guarde as datas de vencimento das suas licenças e dos documentos da equipe. Os papéis ficam na sua loja. O Saloqo avisa você antes de cada um vencer.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.compliance]].',
      'Em [[compliance.tabs.register]], toque em um registro, por exemplo uma licença ou o documento de uma pessoa da equipe.',
      'Toque em [[compliance.addDetails]] e escolha as datas: [[compliance.fields.issued]] e [[compliance.fields.expires]].',
      'Defina [[compliance.fields.reminder]] e toque em [[common.save]].',
      'Quando receber o novo documento, abra o registro e toque em [[compliance.renew]]. A versão antiga fica no histórico.',
      'Para um fiscal, abra [[compliance.tabs.binder]] e toque em [[compliance.binder.export]].',
    ],
    problems: [
      {
        q: 'Onde guardo a autorização de um salão pet?',
        a: 'Um salão pet tem o próprio registro: [[compliance.types.pet_permit]]. Em [[compliance.fields.localName]], digite como a sua cidade chama; esse nome aparece em todo lugar.',
      },
      {
        q: 'Por que não consigo adicionar ou mudar um registro?',
        a: 'O proprietário e os gerentes cuidam dos registros. O contador só pode olhar.',
      },
      {
        q: 'Onde guardo a cópia de um papel?',
        a: 'Na sua loja. O Saloqo guarda só as datas, sem cópias nem números. Se você tem cópias antigas aqui, o proprietário vê [[compliance.old.see]] e pode baixá-las.',
      },
      {
        q: 'Apaguei um registro por engano.',
        a: 'Nada se perde. Encontre o registro em [[compliance.removed]], no fim da lista, e toque em [[compliance.restore]].',
      },
      {
        q: 'Posso enviar uma cópia do meu alvará?',
        a: 'Não. O Saloqo não guarda cópias nem números, só as datas. Abra [[more.rows.compliance]], toque no alvará em [[compliance.tabs.register]], toque em [[compliance.addDetails]], escolha [[compliance.fields.expires]] e toque em [[common.save]]. Guarde o papel na sua loja.',
      },
      {
        q: 'Por que o WPS diz que não há salários?',
        a: '[[compliance.tabs.wps]] mostra o mês passado, e este mês depois que você aprova a folha. [[compliance.wps.none]] quer dizer que essa folha ainda não foi aprovada. O Saloqo conta só quem recebe pelo WPS.',
      },
    ],
    searchWords: [
      'alvara',
      'licença comercial',
      'vencimento',
      'validade',
      'documentos',
      'vistoria',
      'fiscalização',
      'renovar licença',
      'lembrete de vencimento',
      'visto',
      'enviar cópia do alvará',
      'cópia do alvará',
    ],
  },
  'hygiene-log': {
    title: 'Registro de higiene',
    short:
      'Uma vez por dia, alguém marca o checklist de higiene e assina. O Início mostra um lembrete até o registro de hoje ser assinado.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.hygiene]]. O proprietário e os gerentes tocam em [[more.rows.compliance]] e depois em [[compliance.tabs.hygiene]].',
      'Em [[compliance.hygiene.today]], marque cada tarefa feita.',
      'Adicione uma [[compliance.hygiene.note]] se quiser.',
      'Toque em [[compliance.hygiene.sign]].',
      'Veja os dias anteriores em [[compliance.hygiene.history]].',
    ],
    problems: [
      {
        q: 'Por que não consigo assinar o registro?',
        a: 'O registro de hoje já foi assinado. Amanhã você pode assinar de novo.',
      },
      {
        q: 'Por que o contador não consegue assinar?',
        a: 'O contador pode ver os registros de conformidade, mas não assina o registro de higiene.',
      },
    ],
    searchWords: [
      'limpeza',
      'higienização',
      'esterilizar',
      'desinfecção',
      'checklist',
      'lista de limpeza',
      'vigilancia sanitaria',
      'assinar',
      'diario de limpeza',
    ],
  },
  notifications: {
    title: 'Notificações e alertas no celular',
    short:
      'O sino no Início lista seus alertas: novos agendamentos, fechamentos de caixa, estoque baixo, licenças e mais. No site, ative as notificações para recebê-las mesmo com o Saloqo fechado.',
    steps: [
      'Em [[tabs.home]], toque no sino no topo para abrir [[notifications.title]].',
      'Toque em um alerta para abrir, ou toque em [[notifications.markAll]].',
      'No site: abra [[tabs.more]] → [[more.yourAccount]] e toque em [[webPush.title]].',
      'Toque em [[webPush.turnOn]] e permita as notificações quando o navegador perguntar.',
      'Toque em [[webPush.sendTest]] para conferir se funciona.',
      'No iPhone, adicione primeiro o Saloqo à tela de início ([[addToPhone.title]]) e depois abra por ali.',
    ],
    problems: [
      {
        q: 'Por que aparece Bloqueadas?',
        a: 'O navegador ou o celular está bloqueando o Saloqo. Siga os passos na tela para permitir e toque em [[webPush.checkAgain]].',
      },
      {
        q: 'Por que aparece Indisponível no meu iPhone?',
        a: 'As notificações precisam do iOS 16.4 ou mais novo, e o Saloqo precisa ser aberto pela tela de início.',
      },
      {
        q: 'Por que não recebo todos os alertas?',
        a: 'Cada alerta vai para as pessoas que precisam dele. Por exemplo, as novas reservas online vão para o proprietário, os gerentes, a recepção e a pessoa da equipe reservada.',
      },
      {
        q: 'Os alertas param quando eu saio?',
        a: 'Sim, naquele aparelho, enquanto você estiver fora da conta. Quando entrar de novo no mesmo aparelho, eles voltam sozinhos. Você mesmo desativou? Então continuam desativados. Outra pessoa que entre ali nunca recebe os seus alertas, e os seus outros aparelhos ficam como estão.',
      },
    ],
    searchWords: [
      'notificacao',
      'alerta',
      'avisos',
      'sino',
      'push',
      'ativar notificações',
      'som',
      'estoque baixo',
      'nao recebo aviso',
    ],
  },
  'team-alerts': {
    title: 'Alertas sobre sua equipe',
    short:
      'O proprietário e os gerentes podem saber quem ainda não chegou, quando alguém registra a entrada ou a saída e quando alguém da equipe entra em um dispositivo novo.',
    steps: [
      'Abra [[tabs.more]] → [[more.yourAccount]] e toque em [[webPush.title]]. Ou toque no sino em [[tabs.home]] e depois em [[teamAlerts.settings]].',
      'Em [[teamAlerts.title]], ative ou desative cada alerta.',
      '[[teamAlerts.notIn]] já vem ativado. O proprietário escolhe quantos minutos depois do início do turno.',
      '[[teamAlerts.clockedIn]] e [[teamAlerts.clockedOut]] ficam desativados até você ativar.',
      'Para receber em um celular, toque também nele em [[webPush.turnOn]]. Senão, você só os vê no sino.',
    ],
    problems: [
      {
        q: 'Minha equipe sabe destes alertas?',
        a: 'Sim, uma linha abaixo do botão de entrada diz isso. Avise também você mesmo: em alguns países o empregador é obrigado a fazer isso.',
      },
      {
        q: 'Por que não recebi um alerta se alguém não veio?',
        a: 'A pessoa precisa de um turno em Frequência e sua equipe precisa registrar a entrada. Não chega alerta em dia de folga, de licença ou com o salão fechado, e nunca antes do horário que sua filial conta como atraso.',
      },
      {
        q: 'Quem recebe estes alertas?',
        a: 'Os proprietários e os gerentes daquela filial. Cada um tem suas próprias opções. A recepção e o resto da equipe nunca os recebem.',
      },
      {
        q: 'Minha equipe é grande. Vou receber um alerta por pessoa?',
        a: 'Não. Todos do mesmo momento ficam em um só alerta, e há no máximo um alerta de cada tipo a cada 15 minutos por filial.',
      },
      {
        q: 'O que significa Novo dispositivo?',
        a: 'Alguém da equipe entrou em um celular ou computador que seu salão ainda não tinha usado. Se ninguém souber disso, troque a senha dessa pessoa. Nos primeiros dias, cada pessoa conhecida da equipe pode gerar um alerta assim ao entrar de novo. Isso é normal.',
      },
      {
        q: 'Em quais planos eles estão?',
        a: 'Novo dispositivo está em todos os planos. Os alertas de entrada e saída estão nos planos com Frequência.',
      },
    ],
    searchWords: [
      'ainda não chegou',
      'alerta funcionário atrasado',
      'quem registrou entrada',
      'alerta de entrada',
      'alerta de saída',
      'novo dispositivo',
      'funcionário não veio',
      'falta de funcionário',
      'alerta de frequência',
    ],
  },
  backup: {
    title: 'Backup e recuperação',
    short:
      'O proprietário pode baixar todos os dados do salão em um arquivo ZIP de planilhas (CSV). Guarde em um lugar privado.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.backup]].',
      'Toque em [[backup.download]].',
      'Espere enquanto ele lê cada lista.',
      'Salve ou compartilhe o arquivo ZIP em um lugar seguro.',
    ],
    problems: [
      {
        q: 'Por que não vejo Backup e recuperação?',
        a: 'Só o proprietário pode baixar um backup.',
      },
      {
        q: 'Como restauro um backup?',
        a: 'Não existe botão de restaurar. Nada financeiro é excluído, então um erro é corrigido com um reembolso ou um estorno. O backup é a sua própria cópia.',
      },
      {
        q: 'O que há no arquivo?',
        a: 'Todas as listas do seu salão: clientes, agendamentos, visitas em casa, vendas, equipe, estoque e os livros. PINs, links privados e fotos não estão nele.',
      },
    ],
    searchWords: [
      'copia de segurança',
      'cópia',
      'baixar dados',
      'exportar dados',
      'salvar dados',
      'zip',
      'csv',
      'restaurar',
      'recuperar dados',
    ],
  },
};
