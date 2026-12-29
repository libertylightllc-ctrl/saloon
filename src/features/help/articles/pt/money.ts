/** Portuguese (Brazil) text of the "money" help articles (Help A to Z, Part 3): the English articles in ../money.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_MONEY: HelpTexts = {
  'cash-closing': {
    title: 'Fechar o dia (fechamento de caixa)',
    short:
      'No fim do dia, abra Fechamento, conte o dinheiro da gaveta, digite o que contou, marque a caixa e envie. O app mostra o dinheiro esperado e a diferença, se houver; o proprietário ou um gerente aprova e o dia fica travado.',
    steps: [
      'Abra a aba [[nav.short.cashClosing]]. O proprietário abre Mais → [[more.rows.cashClosing]].',
      'Veja o [[closing.expected]]: o saldo anterior mais as vendas em dinheiro de hoje, menos o dinheiro que saiu.',
      'Em [[closing.count]], conte a gaveta. Digite o total em [[closing.counted]], ou toque em [[closing.countNotes]], digite quantas cédulas e moedas há de cada valor e toque em [[closing.useCount]].',
      'Se a contagem estiver faltando ou sobrando, digite o [[closing.reason]]. Escreva com palavras, por exemplo “Troco dado duas vezes”.',
      'Proprietário ou gerente: se o dinheiro for agora para o banco ou para o proprietário, toque em [[closing.takenOut]], digite o valor e escolha para onde vai.',
      'Marque [[closing.confirm]].',
      'Toque em [[closing.submit]]. O proprietário toca em [[closing.approve]], e o dia fecha na hora.',
      'Se você contou 0 ou a diferença é grande, o app pede para contar de novo. Depois mostra o valor e pede o motivo.',
      'Depois, o proprietário ou outro gerente abre o dia e toca em [[closing.approve]], ou em [[closing.sendBack]] para recontar. Uma diferença grande espera pelo proprietário.',
    ],
    problems: [
      {
        q: 'Por que não vejo o dinheiro esperado?',
        a: 'O proprietário ligou a [[controls.blindCount]]. Conte primeiro; o dinheiro esperado e a diferença aparecem depois que você envia a contagem.',
      },
      {
        q: 'Por que não consigo aprovar minha própria contagem?',
        a: 'Outra pessoa aprova uma contagem que você fez: o proprietário ou outro gerente.',
      },
      {
        q: 'Por que aparece que um fechamento anterior está aguardando?',
        a: 'O dia anterior ainda está aguardando aprovação. O proprietário ou um gerente aprova esse primeiro, em [[closing.history]].',
      },
      {
        q: 'O que significa “Com” e um nome?',
        a: 'Dinheiro que um profissional recebeu em domicílio e ainda não entregou. Não está na gaveta nem no dinheiro esperado. Toque em [[homeVisits.cash.handedIn]] quando receber.',
      },
      {
        q: 'Por que preciso contar duas vezes?',
        a: 'A diferença chegou ao limite definido em [[more.rows.controls]]. Conte de novo, confira o valor e escreva o motivo. Só o proprietário pode aprovar esse dia.',
      },
      {
        q: 'Um dia só com vendas no cartão precisa ser fechado?',
        a: 'Não. Ele mostra [[closing.day.no_cash]]. Se um dia ficou para trás e o dinheiro foi contado depois, aparece com qual dia foi contado.',
      },
    ],
    searchWords: [
      'fechar caixa',
      'fim do dia',
      'contar dinheiro',
      'conferir caixa',
      'fechamento do dia',
      'gaveta',
      'sangria',
      'diferença de caixa',
      'quebra de caixa',
      'fecho de caixa',
      'contar duas vezes',
      'dia so com cartao',
    ],
  },
  'opening-cash': {
    title: 'Definir o saldo inicial do caixa',
    short:
      'O saldo inicial do caixa é o dinheiro que está na gaveta no dia em que você começa a usar o app. O proprietário define uma vez em Configurações da filial. Depois disso, cada dia começa com o que foi contado no último fechamento.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branch]].',
      'Encontre [[branch.openingCash]].',
      'Conte a gaveta e digite o [[branch.fields.openingCash]].',
      'Toque em [[branch.setOpeningCash]]. Ele aparece como [[closing.opening]] no primeiro fechamento de caixa.',
      'Depois, para colocar troco na gaveta, abra Fechamento de caixa e toque em [[closing.addCash.button]].',
    ],
    problems: [
      {
        q: 'Por que não consigo mudar o saldo inicial do caixa?',
        a: 'Ele é definido uma vez. Depois disso, a contagem de cada fechamento passa para o dia seguinte. Para colocar dinheiro na gaveta, use [[closing.addCash.button]] no Fechamento de caixa.',
      },
      {
        q: 'Por que não vejo Configurações da filial?',
        a: 'Só o proprietário define o saldo inicial do caixa. Gerentes e recepção usam [[closing.addCash.button]] no Fechamento de caixa.',
      },
    ],
    searchWords: [
      'troco',
      'fundo de caixa',
      'fundo de troco',
      'dinheiro na gaveta',
      'abertura de caixa',
      'abrir caixa',
      'saldo de abertura',
      'dinheiro inicial',
      'suprimento',
    ],
  },
  expenses: {
    title: 'Registrar uma despesa',
    short:
      'Abra Mais → Despesas, toque em Novo, digite o valor, escolha uma categoria e como foi pago, e toque em Salvar despesa. Dinheiro tirado da gaveta diminui o dinheiro esperado.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.expenses]].',
      'Toque em [[common.new]].',
      'Digite o [[expenses.amount]] e escolha uma [[expenses.category]] (o proprietário pode adicionar uma [[expenses.newCategory]]). Toque em “Todas” para ver todas.',
      'Em [[expenses.paidBy]], escolha [[expenses.methods.cash]], [[expenses.methods.card]] ou [[expenses.methods.bank]].',
      'Escolha a [[expenses.date]] e adicione uma [[expenses.note]].',
      'Se o seu salão é registrado para impostos e a conta mostra imposto, ligue a opção de imposto e confira o valor.',
      'Adicione uma [[receipts.photo]], se tiver, e toque em [[expenses.save]].',
    ],
    problems: [
      {
        q: 'Como apago uma despesa errada?',
        a: 'Despesas nunca são apagadas. O proprietário abre a despesa e toca em [[expenses.reverse]] com um motivo; ela continua registrada, marcada como estornada.',
      },
      {
        q: 'Por que aparece que não há dinheiro suficiente na gaveta?',
        a: 'A gaveta não pode pagar mais do que tem. Pague de outra forma, ou registre primeiro o dinheiro que você colocou com [[closing.addCash.button]] no Fechamento de caixa.',
      },
      {
        q: 'Por que não consigo escolher Dinheiro?',
        a: 'O contador só registra pagamentos com cartão e por banco; o dinheiro da gaveta é para o proprietário, os gerentes e a recepção.',
      },
    ],
    searchWords: [
      'adicionar despesa',
      'gasto',
      'gastos',
      'custo',
      'conta paga',
      'aluguel',
      'conta de luz',
      'energia',
      'saida de dinheiro',
      'renda',
    ],
  },
  'petty-cash': {
    title: 'Caixa pequeno',
    short:
      'Caixa pequeno é um pagamento pequeno direto da gaveta, como café ou produtos de limpeza. A recepção abre Mais → Caixa pequeno, tira uma foto do recibo e salva; acima do limite do proprietário, é preciso o PIN de um gerente ou do proprietário.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.pettyCash]] (o proprietário e os gerentes tocam em [[more.rows.expenses]]).',
      'Toque em [[common.new]].',
      'Digite o [[expenses.amount]] e escolha uma [[expenses.category]].',
      'Em [[receipts.photoNeeded]], toque em [[receipts.takePhoto]] ou [[receipts.choosePhoto]].',
      'Adicione uma [[expenses.note]] e toque em [[expenses.save]].',
      'Acima do limite, um gerente ou o proprietário escolhe o próprio nome e digita o PIN para aprovar.',
    ],
    problems: [
      {
        q: 'Por que Salvar está desligado?',
        a: 'A recepção precisa adicionar uma foto do recibo, um valor e uma categoria.',
      },
      {
        q: 'Por que é preciso um PIN?',
        a: 'O valor está acima do limite de caixa pequeno que o proprietário definiu em Mais → [[more.rows.settings]] → [[more.rows.controls]]. Um gerente ou o proprietário aprova com o PIN de troca rápida.',
      },
      {
        q: 'Por que aparece que não há dinheiro suficiente na gaveta?',
        a: 'O caixa pequeno sai da gaveta, então não pode ser maior do que a gaveta tem hoje.',
      },
    ],
    searchWords: [
      'caixinha',
      'despesa em dinheiro',
      'despesa pequena',
      'pagar com dinheiro da gaveta',
      'cafe',
      'limpeza',
      'vale',
      'retirada do caixa',
      'fundo fixo',
    ],
  },
  'suppliers-bills': {
    title: 'Fornecedores e contas: lançar uma conta e pagar',
    short:
      'Abra Mais → Fornecedores e contas, toque em Nova conta, escolha o fornecedor, adicione o que foi comprado e salve. Pague agora ou depois; os itens de estoque entram no estoque.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.suppliersBills]].',
      'Toque em [[purchases.newBill]]. O mesmo botão está em [[more.rows.inventory]].',
      'Em [[purchases.supplier]], escolha o fornecedor ou toque em [[purchases.newSupplier]].',
      'Digite o [[purchases.invoiceRef]] e escolha a [[purchases.billDate]].',
      'Em [[purchases.payment.title]], escolha [[purchases.payment.credit]] para pagar depois, ou como foi pago agora.',
      'Em [[purchases.lines]], adicione cada item: [[purchases.addStockItem]] para produtos que entram no estoque, [[purchases.addOtherLine]] para o resto.',
      'Adicione a [[purchases.photo]] e toque em [[purchases.saveBill]].',
      'Para pagar depois: abra a conta, toque em [[purchases.pay]], digite o [[purchases.amountPaid]], escolha como e toque em [[purchases.payAmount]].',
    ],
    problems: [
      {
        q: 'Por que não consigo pagar a conta?',
        a: 'O proprietário ou o contador registram os pagamentos a fornecedores. Um gerente só pode lançar contas.',
      },
      {
        q: 'Como desfaço uma conta errada?',
        a: 'O proprietário toca em [[purchases.reverse]] em uma conta que ainda não tem nada pago. O estoque que ela adicionou sai de novo; a conta continua registrada.',
      },
    ],
    searchWords: [
      'conta do fornecedor',
      'compra',
      'compras',
      'fatura',
      'nota fiscal',
      'pagar fornecedor',
      'distribuidor',
      'comprar estoque',
      'compra a prazo',
      'boleto',
    ],
  },
  accounting: {
    title: 'Contabilidade: lucro, balancete e livros',
    short:
      'A Contabilidade mostra como os números são formados: receitas, custos e resultado do mês, o imposto recebido, cada lançamento no diário e o balancete. Os livros são escritos para você por cada venda, despesa e conta.',
    steps: [
      'Abra Mais → [[more.rows.accounts]]. O contador abre a aba [[tabs.accountsTab]].',
      'Em [[accounts.tabs.overview]], veja o dinheiro esperado de hoje e o mês: [[accounts.revenue]], [[accounts.costs]] e [[accounts.result]].',
      '[[accounts.tips.owed]] mostra as gorjetas recebidas, reembolsadas e pagas, e o que a equipe ainda tem a receber.',
      'Abra [[accounts.tabs.journal]] para ver cada lançamento, com o que o causou.',
      'Abra [[accounts.tabs.balance]] para ver o débito e o crédito de cada conta. Deve aparecer [[accounts.balancedYes]].',
      'Abra [[accounts.tabs.history]] para ver quem fez o quê, e as entradas no app.',
      'Para travar um mês terminado ou exportar o razão, toque em [[accounts.months]].',
    ],
    problems: [
      {
        q: 'Por que não vejo Contabilidade?',
        a: 'Só o proprietário e o contador veem os livros.',
      },
      {
        q: 'Como corrijo um lançamento errado?',
        a: 'Os lançamentos nunca são editados. Reembolse a venda, ou estorne a despesa ou a conta; a correção entra como um novo lançamento.',
      },
    ],
    searchWords: [
      'lucro',
      'prejuizo',
      'dre',
      'demonstrativo de resultado',
      'livro razão',
      'diario',
      'balancete',
      'escrituração',
      'contador',
      'receita',
      'faturamento',
    ],
  },
  'close-period': {
    title: 'Fechar um mês nos livros',
    short:
      'Fechar um mês trava esse mês, para que nada mais seja lançado nele. Abra Contabilidade, toque em Meses e depois em Fechar em um mês terminado.',
    steps: [
      'Abra Mais → [[more.rows.accounts]] (o contador abre a aba [[tabs.accountsTab]]).',
      'Toque em [[accounts.months]] no topo.',
      'Ao lado de um mês terminado, toque em [[accounts.period.close]].',
      'Leia o aviso e toque em [[accounts.period.confirmClose]].',
      'Para exportar tudo para o seu contador, toque em [[accounts.exportLedger]].',
      'Para abrir de novo um mês fechado, o proprietário toca em [[accounts.period.reopen]], digita um [[accounts.period.reason]] e toca em [[accounts.period.confirmReopen]].',
    ],
    problems: [
      {
        q: 'Por que não vejo Fechar neste mês?',
        a: 'Só meses terminados podem ser fechados. O mês atual espera até acabar.',
      },
      {
        q: 'Por que aparece que os livros não estão equilibrados?',
        a: 'Confira primeiro o [[accounts.tabs.balance]]; débitos e créditos precisam ser iguais antes de o mês poder fechar.',
      },
      {
        q: 'Por que uma venda diz que o período está fechado?',
        a: 'Esse mês está travado. Use a data de hoje, ou peça ao proprietário para reabrir o mês.',
      },
    ],
    searchWords: [
      'fim do mes',
      'fechamento mensal',
      'travar mes',
      'fechar livros',
      'encerrar periodo',
      'reabrir mês',
      'exportar razão',
      'competência',
    ],
  },
  'home-cash': {
    title: 'Dinheiro das visitas em domicílio: Dinheiro entregue',
    short:
      'O dinheiro que o profissional recebe em domicílio fica no nome dele, não na gaveta, até ser entregue. O fechamento mostra “Com” e o nome do profissional.',
    steps: [
      'Abra a aba [[nav.short.cashClosing]]. O proprietário abre Mais → [[more.rows.cashClosing]].',
      'Veja [[homeVisits.cash.title]]: quem ainda está com dinheiro e quanto.',
      'Conte o dinheiro que o profissional entrega e toque em [[homeVisits.cash.handedIn]].',
      'Se faltar o dinheiro de uma visita, desmarque-a.',
      'Confirme e coloque o dinheiro na gaveta. Agora ele conta no dinheiro esperado de hoje.',
    ],
    problems: [
      {
        q: 'Esse dinheiro conta no dinheiro esperado?',
        a: 'Não até ser entregue. Então ele entra na gaveta daquele dia.',
      },
      {
        q: 'E se não for entregue hoje?',
        a: 'Você pode fechar o dia mesmo assim. Ele continua no nome do profissional no dia seguinte.',
      },
      {
        q: 'Posso receber o meu próprio dinheiro?',
        a: 'Não, outra pessoa da recepção recebe. Só o proprietário pode receber o próprio.',
      },
      {
        q: 'O profissional já voltou e eu registro o pagamento. E agora?',
        a: 'Ao cobrar, ative [[homeVisits.pay.inDrawer]] e o dinheiro vai direto para a gaveta.',
      },
    ],
    searchWords: [
      'dinheiro entregue',
      'dinheiro com o profissional',
      'dinheiro em domicilio',
      'recolher dinheiro da equipe',
      'dinheiro fora da gaveta',
      'entregar dinheiro',
    ],
  },
};
