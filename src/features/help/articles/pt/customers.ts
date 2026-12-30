/** Portuguese (Brazil) text of the "customers" help articles (Help A to Z, Part 3): the English articles in ../customers.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_CUSTOMERS: HelpTexts = {
  'add-customer': {
    title: 'Adicionar um cliente',
    short:
      'Abra Clientes, toque em Novo, digite o nome (e o telefone, se tiver) e toque em Salvar. Você também pode adicionar um cliente na finalização.',
    steps: [
      'Abra [[tabs.customers]].',
      'Toque em [[customers.new]] no topo.',
      'Digite o [[customers.fields.name]]. Adicione o [[customers.fields.phone]] se tiver: ele é necessário depois para vender um pacote ou uma assinatura.',
      'Adicione [[customers.fields.preferences]], [[customers.fields.notes]] ou um alerta em [[customers.fields.risk]], se quiser.',
      'Ligue [[customers.fields.marketing]] só se o cliente concordar.',
      'Toque em [[common.save]]. O cliente recebe um número de cliente e a página dele abre.',
    ],
    problems: [
      {
        q: 'Por que não vejo o botão Novo?',
        a: 'Só o proprietário, os gerentes e a recepção adicionam clientes. Um profissional encontra os próprios clientes em Mais → [[more.rows.myClients]].',
      },
      {
        q: 'Por que aparece que o telefone é de outra pessoa?',
        a: 'Outro cliente já tem esse telefone. Toque em [[customers.openProfile]] para usar esse cliente, ou em [[customers.saveAnyway]] se eles dividem um telefone da família.',
      },
      {
        q: 'Como adiciono um cliente durante uma venda?',
        a: 'Em [[sale.checkout]], em [[sale.customer]], toque em [[customers.new]], digite o nome e o telefone e toque em [[customers.add]].',
      },
      {
        q: 'Onde adiciono o pet de um cliente?',
        a: 'Em um salão de pets, [[tabs.customers]] se chama [[pets.parents]]. Abra a pessoa e toque em [[pets.add]] em [[pets.title]].',
      },
    ],
    searchWords: [
      'novo cliente',
      'cadastrar cliente',
      'cadastro',
      'registrar cliente',
      'cliente novo',
      'ficha do cliente',
      'clienta',
      'contato',
      'telefone do cliente',
    ],
  },
  'customer-numbers': {
    title: 'Números de cliente (C-0001) e como achar um cliente',
    short:
      'Cada cliente recebe um número próprio, como C-0042. Ele nunca muda e nunca é dado a outra pessoa, então é fácil diferenciar duas pessoas com o mesmo nome. Pesquise por nome, telefone ou número.',
    steps: [
      'Abra [[tabs.customers]] (um profissional abre Mais → [[more.rows.myClients]]).',
      'Toque na caixa de pesquisa e digite um nome, um telefone ou um número de cliente.',
      'Para um número, você pode digitar C-0042, C42, #42 ou só 42.',
      'Toque no cliente para abrir a página dele. O número aparece embaixo do nome.',
    ],
    problems: [
      {
        q: 'Onde mais o número aparece?',
        a: 'Na lista de clientes, na finalização quando você escolhe o cliente, na fila e na agenda, nos recibos e no cartão do cliente.',
      },
      {
        q: 'Pesquisei um número antigo e apareceu outro cliente. Por quê?',
        a: 'Esse cliente foi mesclado com outro. O número antigo agora encontra o cliente que ficou.',
      },
      {
        q: 'Por que não consigo pesquisar por telefone?',
        a: 'Um profissional só pesquisa por nome, a não ser que o proprietário deixe a equipe ver o telefone dos clientes em Mais → [[more.rows.settings]] → [[more.rows.controls]].',
      },
    ],
    searchWords: [
      'procurar cliente',
      'buscar cliente',
      'pesquisar',
      'achar cliente',
      'codigo do cliente',
      'id do cliente',
      'mesmo nome',
      'encontrar',
      'numero',
    ],
  },
  'same-phone': {
    title: 'Dois clientes com o mesmo telefone',
    short:
      'Quando você digita um telefone que outro cliente já tem, o app mostra quem tem. Abra esse cliente se for a mesma pessoa, ou toque em Salvar mesmo assim se eles dividem um telefone da família.',
    steps: [
      'Digite o telefone em [[customers.newTitle]] ou [[customers.editTitle]].',
      'Se alguém já tem esse número, uma caixa mostra o nome e o número de cliente dessa pessoa.',
      'É a mesma pessoa? Toque em [[customers.openProfile]] e use esse cliente em vez de criar um novo.',
      'É outra pessoa com o telefone da família (por exemplo, mãe e filha)? Toque em [[customers.saveAnyway]].',
      'Na finalização aparece a mesma caixa: toque no cliente nela para escolher.',
    ],
    problems: [
      {
        q: 'Já tenho dois cadastros para a mesma pessoa. E agora?',
        a: 'Mescle os dois: abra o cliente que você quer manter e toque em [[customers.merge.button]].',
      },
      {
        q: 'Por que aparece que o telefone não está certo?',
        a: 'O número é conferido para o seu país. Confira os dígitos, ou comece com + e o código do país.',
      },
    ],
    searchWords: [
      'telefone repetido',
      'numero duplicado',
      'celular igual',
      'telefone da familia',
      'mãe e filha',
      'numero ja existe',
      'whatsapp compartilhado',
      'telemóvel',
    ],
  },
  'merge-customers': {
    title: 'Mesclar dois clientes',
    short:
      'Abra o cliente que você quer manter, toque em Mesclar um duplicado e escolha o outro cadastro. As visitas, vendas, notas, pacotes, assinaturas, carimbos, pontos e cartões-presente dele passam para o cliente que fica.',
    steps: [
      'Abra [[tabs.customers]] e toque no cliente que você quer manter.',
      'Role até o final e toque em [[customers.merge.button]].',
      'Pesquise o outro cadastro da mesma pessoa e toque nele.',
      'Confira os nomes e toque em [[customers.merge.do]].',
      'O outro cadastro sai da lista de clientes. O número de cliente antigo dele agora encontra o cliente que ficou.',
    ],
    problems: [
      {
        q: 'Por que não vejo Mesclar um duplicado?',
        a: 'Só o proprietário e os gerentes podem mesclar clientes.',
      },
      {
        q: 'Posso desfazer uma mesclagem?',
        a: 'Não. Confira se os dois cadastros são da mesma pessoa antes de tocar em [[customers.merge.do]].',
      },
    ],
    searchWords: [
      'juntar clientes',
      'unir cadastros',
      'cliente duplicado',
      'duplicados',
      'cadastro repetido',
      'unificar',
      'fundir',
      'dois cadastros',
      'mesclagem',
    ],
  },
  'customer-history': {
    title: 'Visitas, saldo e notas de um cliente',
    short:
      'Abra a página do cliente para ver as visitas, o que ele ainda tem (pacotes, assinatura, carimbos, pontos, cartão-presente), os próximos agendamentos e as notas.',
    steps: [
      'Abra [[tabs.customers]] e toque no cliente (um profissional abre Mais → [[more.rows.myClients]]).',
      'No topo: [[customers.visits]], [[customers.lastVisit]] e [[customers.noShowsLabel]], com os alertas.',
      'Abaixo: [[giftCards.customerBalance]], [[prepaid.packages.title]], [[prepaid.memberships.title]] e [[prepaid.loyalty.title]], cada um com o que sobra.',
      'Em [[customers.upcoming]], veja os próximos agendamentos. Em [[customers.history]], toque em uma venda para abrir.',
      'Em [[customers.serviceNotes.title]], toque em [[customers.serviceNotes.add]] para escrever o que foi feito (fórmula de cor, produtos) e depois em [[customers.serviceNotes.save]].',
      'Para mudar o nome, o telefone, as preferências ou as observações, toque em [[common.edit]] no topo.',
    ],
    problems: [
      {
        q: 'Por que só vejo algumas visitas?',
        a: 'Um profissional vê só as próprias visitas e agendamentos com o cliente, e as notas de serviço.',
      },
      {
        q: 'Por que não vejo o botão Editar?',
        a: 'Só o proprietário, os gerentes e a recepção editam os dados do cliente.',
      },
      {
        q: 'O que conta como visita?',
        a: 'Uma venda com um serviço feito, mesmo pago com pacote ou assinatura. Comprar só um produto, um pacote ou um cartão-presente não é visita.',
      },
      {
        q: 'Um cliente comprou um cartão-presente para um amigo. Onde está?',
        a: 'Em [[giftCards.boughtFor]] na página dele, com o nome do amigo. Esse dinheiro é do amigo, por isso não está no saldo do cliente.',
      },
      {
        q: 'Onde salvo o endereço de um cliente?',
        a: 'Com o atendimento em domicílio ativado, a página do cliente tem [[homeVisits.address.list]]. O proprietário, os gerentes e a recepção podem adicionar, alterar e remover.',
      },
      {
        q: 'O que é [[bring.oldVisits.title]]?',
        a: 'Visitas anteriores que você trouxe com uma importação. São só para leitura: não contam como visitas, vendas nem fidelidade no Saloqo.',
      },
    ],
    searchWords: [
      'historico do cliente',
      'ficha do cliente',
      'perfil do cliente',
      'saldo',
      'anotações',
      'formula de cor',
      'tintura',
      'ultima visita',
      'quanto sobrou',
      'notas de servico',
    ],
  },
};
