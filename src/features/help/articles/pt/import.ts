/** Help articles in Portuguese: Bring Your Data (Release 5). */
import type { HelpTexts } from '../../model';

export const PT_IMPORT: HelpTexts = {
  'import-fresha': {
    title: 'Traga seus clientes do Fresha',
    short:
      'Baixe sua lista de clientes do Fresha em CSV ou Excel; depois abra Mais → [[more.rows.settings]] → [[more.rows.bringData]] e escolha o arquivo.',
    steps: [
      'No Fresha, em um computador, abra a lista de clientes e exporte em CSV ou Excel. É preciso a conta do proprietário ou a permissão "Can download clients".',
      'O menu de serviços e a lista de agendamentos são exportados do mesmo jeito. Cada lista é um arquivo separado.',
      'No Saloqo, abra Mais → [[more.rows.settings]] → [[more.rows.bringData]] e toque em [[bring.self.title]].',
      'Em [[bring.choose.from]], escolha [[bring.source.fresha]] e toque em [[bring.choose.button]].',
      'Confira o que é cada coluna, responda às perguntas e toque no botão de importar. Traga primeiro os serviços, depois os clientes e então as reservas.',
    ],
    problems: [
      {
        q: 'Onde fica exatamente o botão de exportar no Fresha?',
        a: 'A central de ajuda do Fresha mostra: procure lá por "Export your client list". Não conferimos todos os menus do Fresha, e eles podem mudar de lugar.',
      },
      {
        q: 'Posso trazer os cartões salvos do Fresha?',
        a: 'Não. O Fresha diz que cartões salvos não podem ser transferidos, e o Saloqo nunca importa números de cartão.',
      },
      {
        q: 'Por que ninguém entra como "aceitou ofertas"?',
        a: 'O Fresha marca "sim" sozinho para clientes importados nele, então isso não é prova. Marque [[bring.match.offersTick]] só se for verdade.',
      },
    ],
    searchWords: ['fresha', 'exportar do fresha', 'mudar do fresha', 'sair do fresha', 'lista de clientes do fresha'],
  },
  'import-booksy': {
    title: 'Traga seus clientes do Booksy',
    short:
      'Consiga sua lista de clientes do Booksy em um arquivo; depois abra Mais → [[more.rows.settings]] → [[more.rows.bringData]] e escolha-o. Ainda não conseguimos conferir os menus do Booksy.',
    steps: [
      'No Booksy, procure um botão de exportar na lista de clientes. Se não encontrar, peça ao suporte do Booksy sua lista de clientes em um arquivo.',
      'As reservas parecem vir só do suporte do Booksy, então peça junto.',
      'Os serviços não podem ser baixados. No Saloqo, toque em [[bring.choose.blank]], preencha a planilha e importe-a.',
      'Abra Mais → [[more.rows.settings]] → [[more.rows.bringData]], toque em [[bring.self.title]], escolha [[bring.source.booksy]] e toque em [[bring.choose.button]].',
      'Se o Saloqo não conhecer uma coluna, diga o que ela é.',
    ],
    problems: [
      {
        q: 'Meu arquivo do Booksy é diferente. Vai funcionar?',
        a: 'Sim, se for CSV ou Excel (.xlsx) com um cliente em cada linha. Você escolhe o que é cada coluna, seja qual for o título.',
      },
      {
        q: 'Não consigo um arquivo do Booksy. E agora?',
        a: 'Use [[bring.contacts.title]] para os clientes do seu telefone, ou digite uma lista no Excel e importe.',
      },
    ],
    searchWords: ['booksy', 'exportar do booksy', 'mudar do booksy', 'sair do booksy', 'lista de clientes do booksy'],
  },
  'import-file': {
    title: 'Importar um arquivo CSV ou Excel',
    short:
      'Abra Mais → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.self.title]], escolha o arquivo, confira as colunas, responda às perguntas e importe. Nada é salvo antes do último passo.',
    steps: [
      'Abra Mais → [[more.rows.settings]] → [[more.rows.bringData]] e toque em [[bring.self.title]], depois em [[bring.choose.button]]. CSV ou Excel (.xlsx), até 5 MB e 5.000 linhas.',
      'Em [[bring.choose.what]], confira se diz clientes, serviços ou reservas.',
      'Olhe cada coluna: você vê três valores reais do arquivo. Toque na coluna para mudar o que ela é, ou escolha [[bring.match.leaveOut]].',
      'Se for perguntado, diga se as datas começam pelo dia ou pelo mês.',
      'Nas reservas, diga o que é cada serviço e quem é cada pessoa quando o Saloqo não conhece o nome.',
      'Leia a conferência: quantos são novos, já estão aqui, precisam ser vistos ou ficam de fora, cada um com o motivo. [[bring.preview.sameForAll]] responde de uma vez a um tipo de pergunta.',
      'Toque no botão de importar e deixe a página aberta. No fim, você pode baixar as linhas que ficaram de fora.',
    ],
    problems: [
      {
        q: 'O que significa "Telefone danificado pelo Excel"?',
        a: 'O Excel transformou um número longo em algo como 9.71E+11 e os dígitos se perderam. Deixe a coluna do telefone como texto na lista original, exporte de novo e escolha esse arquivo.',
      },
      {
        q: 'A conexão caiu. Começo de novo?',
        a: 'Não. Ela continua sozinha da última linha salva. Se você fechou a página, abra [[more.rows.bringData]] e escolha o mesmo arquivo de novo.',
      },
      {
        q: 'Meus clientes recebem mensagem?',
        a: 'Não. Ninguém recebe mensagem, e nada é somado às suas vendas, pontos ou comissões. As visitas anteriores aparecem em [[bring.oldVisits.title]].',
      },
      {
        q: 'O cliente já está no Saloqo. O que acontece?',
        a: 'O mesmo telefone e nome é a mesma pessoa: só os campos vazios são preenchidos. Com outro nome, perguntamos a você. O que você já tem nunca é substituído.',
      },
      {
        q: 'Por que diz que a moeda está errada?',
        a: 'Os preços do arquivo estão em outra moeda que não a do seu salão, e o Saloqo não converte. Mude primeiro os preços no arquivo.',
      },
    ],
    searchWords: ['csv', 'excel', 'importar clientes', 'importar serviços', 'importar reservas', 'enviar arquivo', 'planilha'],
  },
  'import-team': {
    title: 'Deixe a equipe do Saloqo fazer',
    short:
      'Abra Mais → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.team.title]], escolha o arquivo, marque a permissão e envie. Você recebe uma notificação quando estiver pronto.',
    steps: [
      'Abra Mais → [[more.rows.settings]] → [[more.rows.bringData]] e toque em [[bring.team.title]].',
      'Diga o que há no arquivo, escolha-o e escreva o que devemos saber.',
      'Marque [[bring.team.consent]] e toque em [[bring.team.send]].',
      'Em [[bring.team.files]], toque no arquivo para ver como está, quem abriu e quando.',
      'Você pode tocar em [[bring.team.takeBack]] até a importação começar. O arquivo então é apagado.',
    ],
    problems: [
      {
        q: 'A equipe pode trazer meu estoque, cartões-presente ou pacotes?',
        a: 'Não. É dinheiro na sua contabilidade, então só você, como dono, pode trazer e conferir o total. Abra [[more.rows.bringData]].',
      },
      {
        q: 'Quem pode ver meu arquivo?',
        a: 'Só os administradores do Saloqo; cada abertura fica registrada e você vê. O arquivo nunca é enviado a uma IA nem a outra empresa.',
      },
      {
        q: 'Quando o arquivo é apagado?',
        a: 'Quando o trabalho termina, quando você o retira ou, no máximo, após 30 dias.',
      },
      {
        q: 'Posso enviar o arquivo por e-mail ou WhatsApp?',
        a: 'Melhor não. Arquivos com clientes vão só em [[more.rows.bringData]].',
      },
    ],
    searchWords: ['façam por mim', 'importem para mim', 'enviar meu arquivo', 'ajuda para trazer meus dados', 'equipe importa meus clientes'],
  },
  'import-contacts': {
    title: 'Adicionar clientes dos contatos do telefone',
    short:
      'Abra Mais → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.contacts.title]]. Onde o navegador permite, você escolhe pessoas do telefone; nos outros casos, escolhe um arquivo de contatos (.vcf).',
    steps: [
      'Abra Mais → [[more.rows.settings]] → [[more.rows.bringData]] e toque em [[bring.contacts.title]].',
      'Se aparecer [[bring.contacts.pick]] (Chrome no Android), toque e escolha só os seus clientes.',
      'No iPhone, abra o app Contatos, escolha as pessoas, compartilhe e salve o arquivo. Depois toque em [[bring.contacts.file]].',
      'Confira a lista e importe. Quem você já tem não é adicionado duas vezes.',
    ],
    problems: [
      {
        q: 'O Saloqo lê todos os meus contatos?',
        a: 'Não. Ele só recebe as pessoas que você escolhe, e só o nome, o telefone e o e-mail delas.',
      },
    ],
    searchWords: ['contatos', 'agenda do telefone', 'vcf', 'contatos do iphone', 'adicionar do telefone'],
  },
  'import-undo': {
    title: 'Desfazer uma importação',
    short:
      'Por 7 dias, abra Mais → [[more.rows.settings]] → [[more.rows.bringData]], toque na importação em [[bring.past.title]] e desfaça. O que foi usado depois fica, e você vê o motivo.',
    steps: [
      'Abra Mais → [[more.rows.settings]] → [[more.rows.bringData]].',
      'Em [[bring.past.title]], toque na importação. Ali você vê quantos dias faltam para desfazer.',
      'Toque em [[bring.undo.do]], leia o que acontece e toque de novo.',
      'Você vê [[bring.undo.removed]] e [[bring.undo.kept]].',
    ],
    problems: [
      {
        q: 'O que acontece com o estoque, os cartões-presente e os pacotes?',
        a: 'O que ninguém usou sai ou é cancelado, e a contabilidade volta ao que era. O que foi usado ou vendido fica e aparece na lista.',
      },
      {
        q: 'Por que alguns clientes ficaram?',
        a: 'Eles têm uma reserva nova, uma venda ou uma observação, ou alguém os mudou depois da importação. Nada em que você trabalhou é removido.',
      },
      {
        q: 'Já se passaram mais de 7 dias. O que posso fazer?',
        a: 'Não dá mais para desfazer. Você ainda pode editar clientes e serviços um por um.',
      },
    ],
    searchWords: ['arquivo errado', 'apagar importação', 'remover importação', 'importei por engano', 'reverter importação'],
  },
  'customer-details': {
    title: 'E-mail, aniversário, produtos a evitar e etiquetas de um cliente',
    short:
      'Abra o cliente, toque em [[common.edit]] e preencha os campos de que precisa. Todos são opcionais.',
    steps: [
      'Abra [[tabs.customers]], toque no cliente e depois em [[common.edit]].',
      'Digite o [[customers.fields.email]]. Para o [[customers.fields.birthday]], bastam o dia e o mês.',
      'Em [[customers.fields.avoid]], escreva só o produto, não o motivo. O aviso aparece na página do cliente.',
      'Em [[customers.fields.tags]], escreva palavras curtas separadas por vírgula, como VIP, Noiva.',
      'Toque em [[common.save]]. Os campos aparecem na página do cliente.',
    ],
    problems: [
      {
        q: 'Quem atende o cliente vê isso?',
        a: 'Produtos a evitar e etiquetas, sim, dos próprios clientes. O e-mail só se o proprietário deixar ver os telefones. O aniversário, não.',
      },
      {
        q: 'Tenho uma nota antiga de alergia. E agora?',
        a: 'Sua equipe ainda a vê. Toque em [[customers.oldAllergy.write]], salve o produto e depois toque em [[customers.oldAllergy.remove]]. Salões no Catar não têm o campo [[customers.fields.avoid]] por enquanto.',
      },
      {
        q: 'O que faz [[customers.oldAllergy.nothing]]?',
        a: 'Desliga o alerta antigo de alergia deste cliente. Toque nele quando não houver produto que sua equipe deva evitar. Se houver, toque em [[customers.oldAllergy.write]]. Os dois botões aparecem na página do cliente só enquanto um alerta antigo estiver ligado. No Catar, você só pode desligá-lo.',
      },
      {
        q: 'O cliente recebe um e-mail ou mensagem de aniversário?',
        a: 'Não. O Saloqo só guarda esses dados para você.',
      },
      {
        q: 'Posso anotar as alergias de um cliente?',
        a: 'Escreva só o produto a evitar, por exemplo “tintura sem amônia”, não o motivo. Abra o cliente, toque em [[common.edit]] e use [[customers.fields.avoid]]. Sua equipe vê isso na próxima visita. As alergias de um pet continuam na página do pet.',
      },
      {
        q: 'Por que não vejo o campo de produtos a evitar?',
        a: 'No Catar esse campo está desligado. Nos outros lugares, o proprietário, os gerentes e a recepção o veem ao editar um cliente.',
      },
    ],
    searchWords: ['nada a evitar', 'alerta antigo', 'aniversário', 'data de nascimento', 'produtos a evitar', 'alergia', 'etiqueta', 'cliente vip', 'e-mail do cliente'],
  },
};
