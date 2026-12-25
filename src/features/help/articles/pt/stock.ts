/** Portuguese (Brazil) text of the "stock" help articles (Help A to Z, Part 3): the English articles in ../stock.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_STOCK: HelpTexts = {
  'add-product': {
    title: 'Adicionar um produto ou ferramenta',
    short:
      'O proprietário adiciona todos os produtos e ferramentas em Mais → Estoque e ferramentas. Os produtos de revenda com preço de venda podem então ser vendidos na Venda.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.inventory]].',
      'Toque em [[inventory.add]] no topo.',
      'Digite o [[inventory.fields.name]].',
      'Em [[inventory.fields.kind]], escolha [[inventory.kinds.consumable]] (usado nos serviços), [[inventory.kinds.retail]] (vendido aos clientes) ou [[inventory.kinds.tool]].',
      'Em [[inventory.fields.unit]], escolha como você conta o item, por exemplo [[inventory.units.pcs]] ou [[inventory.units.ml]].',
      'Preencha [[inventory.fields.reorder]] e [[inventory.fields.packSize]]. Para um produto de revenda, digite também o [[inventory.fields.price]].',
      'Toque em [[common.save]]. O novo item abre, sem nada em estoque até você lançar o estoque inicial ou receber uma entrega.',
    ],
    problems: [
      {
        q: 'Por que não vejo Adicionar item?',
        a: 'Só o proprietário adiciona e edita itens. Os outros podem ver a lista (a recepção e os profissionais veem como [[more.rows.stock]]).',
      },
      {
        q: 'Por que não consigo salvar o item?',
        a: 'Todo item precisa de nome, e um produto de revenda precisa de preço de venda. Cada nome só pode ser usado uma vez: [[errors.item_exists]]',
      },
      {
        q: 'Como paro de usar um item sem perder o histórico?',
        a: 'Abra o item, toque em [[common.edit]] e desligue [[inventory.fields.active]]. Ele sai das listas, mas mantém as movimentações.',
      },
    ],
    searchWords: [
      'novo produto',
      'cadastrar produto',
      'shampoo',
      'tinta',
      'material',
      'ferramentas',
      'tesoura',
      'maquina',
      'produto de revenda',
      'stock',
      'inventario',
    ],
  },
  'opening-stock': {
    title: 'Contar seu estoque inicial',
    short:
      'Quando você começa com o Saloqo, lance o que está nas prateleiras agora e quanto custou cada item. Faça isso uma vez, depois de adicionar seus itens.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.inventory]].',
      'Toque em [[inventory.opening.title]].',
      'Para cada item na prateleira, digite a [[inventory.opening.qty]] que você tem agora.',
      'Digite o [[inventory.opening.cost]]: quanto você pagou por um, na unidade em que o item é contado.',
      'Deixe em branco os itens que você não tem. Você pode contá-los depois.',
      'Toque em [[inventory.opening.save]]. O valor total entra nos seus livros como estoque inicial.',
    ],
    problems: [
      {
        q: 'Posso trazer meu estoque de um arquivo?',
        a: 'Sim: abra [[more.rows.bringData]] e toque em [[bring.kind.stock]]. Os itens que você já contou aqui não mudam.',
      },
      {
        q: 'Por que não consigo salvar?',
        a: 'Digite uma quantidade acima de 0 em pelo menos um item, e um custo para cada item que tem quantidade.',
      },
      {
        q: 'Já salvei o estoque inicial. Como corrijo um número?',
        a: 'Cada item é contado uma vez por filial. Um item já contado mostra [[inventory.opening.done]], e salvar de novo é recusado. Para corrigir um número, use [[inventory.count]].',
      },
      {
        q: 'Por que não vejo Estoque inicial?',
        a: 'Só o proprietário lança o estoque inicial.',
      },
    ],
    searchWords: [
      'primeira vez',
      'estoque de abertura',
      'saldo inicial do estoque',
      'quantidade inicial',
      'lançar estoque',
      'começar estoque',
      'inventario inicial',
      'stock inicial',
      'existencias',
    ],
  },
  'stock-count': {
    title: 'Contar o estoque e corrigir diferenças',
    short:
      'Conte o que está na prateleira e digite. O Saloqo ajusta o estoque para a sua contagem e mostra quanto o valor mudou.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.inventory]].',
      'Toque em [[inventory.count]].',
      'Para cada item que você contou, digite o que está na prateleira. Embaixo de cada item você vê o que os livros dizem e a diferença.',
      'Deixe em branco os itens que você não contou: eles são ignorados.',
      'Adicione uma [[inventory.countNote]], se quiser, por exemplo quem contou.',
      'Toque em [[inventory.countSave]].',
    ],
    problems: [
      {
        q: 'Por que não vejo Contagem de estoque?',
        a: 'Só o proprietário e os gerentes contam o estoque.',
      },
      {
        q: 'Como tiro um item quebrado ou vencido?',
        a: 'O proprietário abre o item, toca em [[inventory.adjust]], escolhe [[inventory.adjustOut]] e digita o motivo. Toda mudança precisa de um motivo.',
      },
      {
        q: 'Por que um item está abaixo de zero?',
        a: 'Foi vendido ou usado mais do que os livros tinham, muitas vezes porque uma entrega não foi lançada. Conte o item para colocar o número real.',
      },
    ],
    searchWords: [
      'inventario',
      'balanço',
      'conferir estoque',
      'contar produtos',
      'contagem',
      'diferença de estoque',
      'ajuste de estoque',
      'produto vencido',
      'quebrado',
      'stock',
    ],
  },
  deliveries: {
    title: 'Receber uma entrega',
    short:
      'Quem está na porta registra o que chegou, sem preços. Depois, o proprietário, um gerente ou o contador coloca os preços da fatura: isso cria a conta do fornecedor e coloca os itens no estoque.',
    steps: [
      'Abra [[tabs.more]], toque em [[more.rows.inventory]] (a recepção vê [[more.rows.stock]]) e depois em [[deliveries.receive]].',
      'Em [[deliveries.from]], escolha o fornecedor, ou toque em [[deliveries.otherSupplier]] e digite o nome dele.',
      'Em [[deliveries.items]], toque em cada item que chegou. Digite a [[purchases.qtyPacks]] e confira [[purchases.packHolds]].',
      'Adicione a [[deliveries.notePhoto]] e toque em [[deliveries.save]]. Nada entra no estoque ainda.',
      'Para colocar os preços (proprietário, gerente ou contador): abra [[deliveries.title]] e toque na entrega em [[deliveries.status.waiting]].',
      'Em [[deliveries.addPrices]], digite o [[purchases.unitPrice]] de uma embalagem de cada item, conforme a fatura.',
      'Toque em [[deliveries.savePrices]]. A conta é salva como não paga, e o estoque sobe.',
    ],
    problems: [
      {
        q: 'Por que não consigo salvar a entrega?',
        a: 'Cada item precisa de quantas embalagens chegaram e de quanto uma embalagem contém. A recepção também precisa adicionar uma foto da nota de entrega ou da fatura.',
      },
      {
        q: 'Por que o estoque não subiu?',
        a: 'Uma entrega só entra no estoque depois de ter preço. Até lá, ela aparece como [[deliveries.status.waiting]].',
      },
      {
        q: 'Uma entrega foi lançada por engano. O que faço?',
        a: 'Abra a entrega e toque em [[deliveries.cancel]], com um motivo. Enquanto ela aguarda os preços, quem recebeu, o proprietário, um gerente ou o contador pode cancelar.',
      },
    ],
    searchWords: [
      'mercadoria chegou',
      'recebimento',
      'pedido chegou',
      'fornecedor entregou',
      'nota de entrega',
      'romaneio',
      'entrada de estoque',
      'encomenda',
      'chegada de produtos',
    ],
  },
  'product-list': {
    title: 'Adicionar produtos com nome e preço',
    short:
      'No Starter você tem uma lista simples de produtos para vender. Adicione um nome e um preço e venda na Venda rápida. O estoque não é contado.',
    steps: [
      'Abra [[tabs.more]] e toque em [[sale.products]].',
      'Toque em [[common.add]].',
      'Digite o nome e o preço de venda e toque em [[common.save]].',
      'Em [[tabs.sale]], toque no produto para somar à conta.',
    ],
    problems: [
      {
        q: 'Onde conto o estoque?',
        a: 'Contar estoque, entregas e contas de fornecedores fazem parte do Advanced e do Team.',
      },
      {
        q: 'Vim do Advanced. Meus produtos continuam lá?',
        a: 'Sim. Ficam na lista e podem ser vendidos. As quantidades ficam guardadas se você voltar. Os materiais e ferramentas de antes ficam abaixo, só para consulta.',
      },
    ],
    searchWords: ['xampu', 'vender produto', 'adicionar produto', 'preço do produto', 'produtos simples'],
  },
};
