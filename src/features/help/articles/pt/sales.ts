/** Portuguese (Brazil) text of the "sales" help articles (Help A to Z, Part 3): the English articles in ../sales.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_SALES: HelpTexts = {
  'quick-sale': {
    title: 'Fazer uma venda (Venda rápida)',
    short:
      'Abra Venda, toque nos serviços e produtos que o cliente consumiu, depois toque em Finalizar, escolha o cliente e como ele paga, e salve a venda.',
    steps: [
      'Abra [[tabs.sale]].',
      'Toque em cada serviço ou produto para adicionar. Use + e − para mudar a quantidade.',
      'Para algo que não está na lista, toque em [[sale.customItem]], digite o que é e o preço, e toque em [[sale.addToBasket]].',
      'Toque em [[sale.checkout]]. (Em um tablet ou computador, a finalização já fica aberta ao lado da lista.)',
      'Em [[sale.customer]], encontre o cliente ou deixe como cliente avulso.',
      'Toque na pessoa da equipe que fez o trabalho.',
      'Em [[sale.payment]], escolha [[sale.methods.cash]], [[sale.methods.card]] ou [[sale.methods.wallet]]. Em dinheiro, digite o que o cliente entregou em [[sale.cashReceived]] e o app mostra o troco.',
      'Toque em [[sale.save]] e depois compartilhe o recibo ou toque em [[sale.newSale]].',
    ],
    problems: [
      {
        q: 'Por que não vejo a aba Venda?',
        a: 'Os profissionais só recebem pagamento quando o proprietário permite em Mais → [[more.rows.settings]] → [[more.rows.controls]]. Contadores não fazem vendas.',
      },
      {
        q: 'Por que a venda não salva?',
        a: 'O caixa deste dia pode já estar fechado: receba no cartão ou peça ao proprietário ou a um gerente para devolver a contagem. Confira também se um pagamento dividido soma o valor devido.',
      },
      {
        q: 'O Saloqo recebe pagamentos com cartão online?',
        a: 'Não. Cartão aqui quer dizer que o cliente pagou na sua própria maquininha. O Saloqo registra o pagamento; ele não cobra o cartão.',
      },
      {
        q: 'O cliente paga com Pix. O que eu escolho?',
        a: 'O Saloqo não tem a opção Pix. Registre pagamentos por Pix como [[sale.methods.wallet]].',
      },
      {
        q: 'Onde adiciono cabelo longo ou lavagem a um serviço?',
        a: 'Toque em [[addOns.title]] embaixo do serviço no pagamento. Aparece quando o dono colocou algum nesse serviço.',
      },
    ],
    searchWords: [
      'pix',
      'pagamento pix',
      'transferência',
      'vender',
      'cobrar',
      'cobrança',
      'caixa',
      'pdv',
      'registrar venda',
      'checkout',
      'pagamento',
      'conta do cliente',
      'produto',
      'venda rapida',
    ],
  },
  'split-payment': {
    title: 'Receber cartão e dinheiro na mesma venda',
    short:
      'Na finalização, toque em Dividir o pagamento e digite quanto foi pago em dinheiro, cartão e carteira digital. As partes precisam somar o valor devido.',
    steps: [
      'Adicione os serviços e toque em [[sale.checkout]].',
      'Em [[sale.payment]], toque em [[sale.splitPayment]].',
      'Digite a parte em dinheiro em [[sale.methods.cash]].',
      'Digite a parte no cartão em [[sale.methods.card]] (e a parte na carteira digital, se houver, em [[sale.methods.wallet]]).',
      'Confira se a linha abaixo dos campos mostra que não falta nada a distribuir.',
      'Toque em [[sale.save]].',
    ],
    problems: [
      {
        q: 'Por que Salvar está cinza?',
        a: 'As partes ainda não somam o valor devido. Ajuste até não faltar nada a distribuir.',
      },
      {
        q: 'Qual parte vai para a gaveta do caixa?',
        a: 'Só a parte em dinheiro. As partes no cartão e na carteira digital não mudam o dinheiro esperado no fechamento de caixa.',
      },
    ],
    searchWords: [
      'pagamento dividido',
      'dividir pagamento',
      'metade dinheiro metade cartao',
      'duas formas de pagamento',
      'pix',
      'cartão e dinheiro',
      'misto',
      'parte em dinheiro',
      'dividir conta',
    ],
  },
  discount: {
    title: 'Dar desconto ou mudar um preço na venda',
    short:
      'Digite um valor em Desconto na finalização para tirar dinheiro da conta inteira, ou toque no lápis ao lado de um serviço para mudar o preço só nesta venda. Acima do limite de desconto da filial, um gerente escreve um motivo, e a recepção ou um profissional precisa do PIN de um gerente ou do proprietário.',
    steps: [
      'Adicione os serviços e toque em [[sale.checkout]].',
      'Para tirar dinheiro da conta inteira, toque em [[sale.discount]] e digite o valor, ou toque em uma porcentagem.',
      'Para mudar o preço de um serviço nesta venda, toque no lápis ao lado do serviço e digite o novo preço.',
      'Se aparecer um campo de motivo, escreva o porquê (pelo menos 3 letras). Ele fica guardado com a venda.',
      'Toque em [[sale.save]]. Se for preciso um PIN, um gerente ou o proprietário digita o PIN neste celular.',
    ],
    problems: [
      {
        q: 'Quem pode dar desconto?',
        a: 'O proprietário, qualquer valor. Um gerente, acima do limite, escreve um motivo. A recepção e os profissionais, acima do limite, precisam do PIN de um gerente ou do proprietário. O proprietário define o limite em Mais → [[more.rows.settings]] → [[more.rows.controls]] ([[controls.discountLimit]]).',
      },
      {
        q: 'Por que não vejo o lápis para mudar um preço?',
        a: 'Só o proprietário, os gerentes (com motivo) e a recepção (com o PIN de um gerente ou do proprietário) podem mudar um preço. Os profissionais não podem.',
      },
      {
        q: 'Por que aparece que o desconto é maior que a conta?',
        a: 'O desconto não pode ser maior que o valor da venda. Digite um valor menor.',
      },
    ],
    searchWords: [
      'desconto',
      'abatimento',
      'promoção',
      'baixar preço',
      'preço especial',
      'cortesia',
      'tirar valor da conta',
      'porcentagem',
      'desconto na conta',
    ],
  },
  tips: {
    title: 'Registrar uma gorjeta',
    short:
      'Digite a gorjeta em Gorjeta na finalização. A pessoa da equipe na venda fica com a gorjeta inteira, e não é tirada comissão sobre ela.',
    steps: [
      'Adicione os serviços e toque em [[sale.checkout]].',
      'Toque na pessoa da equipe que fez o trabalho. A gorjeta é dela.',
      'Toque em [[sale.tip]] e digite o valor. Em [[pets.tip.for]] a pessoa que fez o trabalho já está escolhida; toque em outro nome para mudar.',
      'Escolha como o cliente pagou e toque em [[sale.save]].',
      'Para pagar as gorjetas com o dinheiro da gaveta, abra [[more.rows.cashClosing]] e use [[closing.tips]].',
    ],
    problems: [
      {
        q: 'O pet teve duas pessoas: banho e tosa. De quem é a gorjeta?',
        a: 'Você escolhe na finalização: quem fez a tosa, quem deu o banho, ou [[pets.tip.split]]. Um gerente ou o proprietário pode mudar depois na venda com [[pets.tip.change]].',
      },
      {
        q: 'Por que não vejo o campo Gorjeta?',
        a: 'Uma venda só de pacotes ou assinaturas não tem gorjeta. Adicione o serviço à venda para registrar uma gorjeta.',
      },
      {
        q: 'A gorjeta é reembolsada quando reembolso a venda?',
        a: 'Só se você ligar [[sales.refundTip]] no reembolso.',
      },
      {
        q: 'O que é [[closing.unnamed.title]]?',
        a: 'Gorjetas para as quais ninguém foi escolhido. O proprietário abre [[more.rows.cashClosing]], toca em [[closing.unnamed.choose]] e atribui cada uma a uma pessoa. A venda e o recibo continuam iguais. Até a gorjeta ser paga, o proprietário pode abrir a venda e tocar em [[pets.tip.change]].',
      },
      {
        q: 'Por que as gorjetas em Relatórios e Contabilidade são diferentes?',
        a: '[[reports.kpi.tips]] é o que os clientes deram no mês, em uma filial. [[accounts.tips.owed]] é o que resta após reembolsos e gorjetas pagas, de todas as filiais.',
      },
    ],
    searchWords: [
      'gorjeta',
      'caixinha',
      'gorgeta',
      'agrado',
      'gratificação',
      'pagar gorjetas',
      'tip',
      'gorjeta do barbeiro',
      'gorjetas diferentes em relatorios e contabilidade',
      'gorjeta sem nome',
      'gorjetas nao batem',
    ],
  },
  receipt: {
    title: 'Compartilhar ou imprimir um recibo',
    short:
      'Logo depois de uma venda, toque no botão do recibo: compartilhe no celular, imprima no computador ou envie pelo WhatsApp. Para enviar de novo depois, abra a venda em Mais → Vendas.',
    steps: [
      'Depois de salvar uma venda, toque em [[sale.shareReceipt]] (celular), [[sale.printReceipt]] (computador) ou [[sale.sendWhatsApp]].',
      'Para enviar de novo depois, abra [[tabs.more]] e toque em [[more.rows.sales]].',
      'Toque na venda.',
      'Toque em [[sale.printReceipt]] / [[sale.shareReceipt]] ou em [[sale.sendWhatsApp]].',
      'O proprietário escolhe o que o balcão oferece depois de uma venda, e o tamanho do papel, em Mais → [[more.rows.settings]] → [[more.rows.branch]], em [[branch.receipt]] e [[branch.receiptPaper]].',
    ],
    problems: [
      {
        q: 'Por que não há botão de recibo depois de uma venda?',
        a: 'O proprietário colocou [[branch.receipt]] em [[branch.receiptModes.off]]. Você ainda pode abrir a venda em Mais → [[more.rows.sales]] e imprimir ou enviar.',
      },
      {
        q: 'Por que o WhatsApp pede para eu escolher uma conversa?',
        a: 'O cliente não tem telefone no cadastro, então você mesmo escolhe a conversa. Adicione o número dele para enviar direto da próxima vez.',
      },
      {
        q: 'Como dou uma nota fiscal com os dados do cliente?',
        a: 'Em uma venda com imposto, abra a venda em Vendas e toque em [[taxInvoice.title]].',
      },
      {
        q: 'O que o recibo diz sobre pacotes, assinaturas e pontos?',
        a: 'O que resta num pacote ou cartão-presente, o próximo pagamento da assinatura com valor e data (pago no salão) e quanto valem os pontos. Também tem um link para o cartão do cliente.',
      },
    ],
    searchWords: [
      'recibo',
      'comprovante',
      'cupom',
      'nota',
      'imprimir',
      'whatsapp',
      'enviar recibo',
      'reenviar',
      'segunda via',
      'talão',
    ],
  },
  refund: {
    title: 'Reembolsar uma venda (toda ou parte)',
    short:
      'Abra a venda em Mais → Vendas e toque em Reembolsar. Digite o valor (todo ou parte), escolha como o dinheiro volta e escreva um motivo. A venda nunca é excluída: o reembolso fica guardado com ela. A recepção precisa do PIN de um gerente ou do proprietário.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.sales]].',
      'Toque na venda.',
      'Toque em [[sales.refund]].',
      'Digite o [[sales.refundAmount]]. Ele começa no máximo que pode ser reembolsado.',
      'Escolha como o dinheiro volta: [[sale.methods.cash]], [[sale.methods.card]] ou [[sale.methods.wallet]].',
      'Escreva o [[sales.reason]] (pelo menos 3 letras).',
      'Se a venda inteira for reembolsada e os produtos puderem ser vendidos de novo, ligue [[sales.restock]].',
      'Toque no botão de reembolso para confirmar. Se for pedido um PIN, um gerente ou o proprietário digita.',
    ],
    problems: [
      {
        q: 'Por que não vejo Reembolsar?',
        a: 'Só o proprietário, os gerentes e a recepção podem reembolsar. Profissionais e contadores não podem. Uma venda já reembolsada por inteiro não tem o botão Reembolsar.',
      },
      {
        q: 'Por que o reembolso pede um PIN?',
        a: 'A recepção sempre precisa do PIN de um gerente ou do proprietário. Um gerente que reembolsa uma venda que ele mesmo registrou ou atendeu precisa do PIN de uma segunda pessoa.',
      },
      {
        q: 'Por que não consigo reembolsar a venda de um pacote?',
        a: 'Uma venda com pacote só é reembolsada por inteiro, antes de qualquer sessão ser usada.',
      },
    ],
    searchWords: [
      'devolver dinheiro',
      'devolução',
      'estorno',
      'estornar',
      'reembolso',
      'cancelar venda',
      'cliente insatisfeito',
      'reembolso parcial',
      'desfazer venda',
    ],
  },
  'find-sale': {
    title: 'Encontrar uma venda antiga',
    short:
      'Mais → Vendas lista as vendas recentes desta filial por dia, das mais novas para as mais antigas. Para uma venda mais antiga, abra o cadastro do cliente: as vendas anteriores dele estão listadas ali.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.sales]] (os profissionais veem [[more.rows.mySales]]).',
      'Role até o dia. Cada linha mostra o horário, o cliente, a pessoa da equipe e o total.',
      'Toque na venda para ver os itens, os pagamentos e os reembolsos.',
      'Para uma venda mais antiga, abra [[tabs.customers]], toque no cliente e role até as vendas anteriores.',
      'A partir de uma visita concluída na [[tabs.queue]], toque no botão … e em [[queue.viewSale]].',
    ],
    problems: [
      {
        q: 'Por que não encontro uma venda antiga em Vendas?',
        a: 'Vendas mostra só as vendas mais recentes desta filial. Procure no cadastro do cliente.',
      },
      {
        q: 'Por que só vejo as minhas próprias vendas?',
        a: 'Os profissionais só veem as próprias vendas, e só quando o proprietário deixa que eles recebam pagamento.',
      },
    ],
    searchWords: [
      'historico de vendas',
      'venda anterior',
      'procurar venda',
      'buscar venda',
      'vendas de ontem',
      'lista de vendas',
      'transações',
      'movimento',
    ],
  },
  tax: {
    title: 'Imposto: ativar, a alíquota e o número fiscal nos recibos',
    short:
      'Quando o salão é registrado para impostos (IVA, GST ou imposto sobre vendas, conforme o país), o proprietário ativa em Impostos e recibos. A alíquota vem da tabela de impostos do seu país, e seu número fiscal sai impresso em todos os recibos.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branch]].',
      'Em [[branch.tax]], toque em [[taxSettings.title]].',
      'Ligue [[taxSettings.registered]].',
      'Se for pedido, escolha sua [[taxSettings.region]].',
      'Digite seu número fiscal. O nome dele segue o seu país, por exemplo TRN nos Emirados Árabes ou número GST (GSTIN) na Índia.',
      'Onde seu país deixa escolher, defina [[taxSettings.pricesInclude]]: ligado se seus preços já incluem imposto, desligado para somar o imposto no caixa.',
      'Confira o recibo de exemplo e toque em [[common.save]].',
      'Se alguns serviços ou produtos têm imposto diferente, toque em [[taxSettings.items]] e escolha o tipo de imposto de cada um.',
    ],
    problems: [
      {
        q: 'Onde digito a alíquota do imposto?',
        a: 'Você não digita: a alíquota vem da tabela de impostos do seu país (e da sua província ou estado), então está sempre certa. Nos EUA, você digita sua alíquota combinada de imposto sobre vendas.',
      },
      {
        q: 'Por que aparece que meu número fiscal parece errado?',
        a: 'Ele não segue o formato comum do seu país. Ele salva mesmo assim; confira o número.',
      },
      {
        q: 'Por que não consigo abrir Impostos e recibos?',
        a: 'Só o proprietário pode mudar as configurações de imposto.',
      },
    ],
    searchWords: [
      'impostos',
      'iva',
      'vat',
      'gst',
      'taxa',
      'aliquota',
      'cnpj',
      'nif',
      'numero fiscal',
      'imposto sobre vendas',
      'trn',
    ],
  },
  'google-review': {
    title: 'Pedir uma avaliação no Google nos recibos (link e QR)',
    short:
      'Cole seu link de avaliações do Google em Configurações da filial. Os recibos passam a terminar com uma linha curta e um QR code: o cliente lê o QR code com a câmera do celular e abre sua página de avaliações no Google. Cada cliente vê isso no máximo uma vez a cada 90 dias.',
    steps: [
      'No Perfil da Empresa no Google, abra Ler avaliações → Receber mais avaliações e copie o link de avaliação.',
      'No Saloqo, abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branch]].',
      'Role até [[googleReview.title]].',
      'Cole o link em [[googleReview.link]] e toque em [[googleReview.save]].',
      'Toque em [[googleReview.open]] para conferir se abre sua página de avaliações no Google.',
      'Confira se [[googleReview.switch]] está ligado. Ele liga sozinho quando você salva seu primeiro link.',
      'A partir de agora, os recibos impressos e em PDF mostram a linha e um QR code, e os recibos pelo WhatsApp mostram o link. O cliente aponta a câmera do celular para o QR code e toca no link que aparece.',
    ],
    problems: [
      {
        q: 'Por que não consigo ligar a opção?',
        a: 'Adicione primeiro seu link de avaliações do Google e toque em [[googleReview.save]].',
      },
      {
        q: 'Por que meu link não salva?',
        a: 'Só são aceitos os links de avaliação do próprio Google: g.page, maps.app.goo.gl, search.google.com/local/writereview ou google.com/maps. Copie o link de novo no seu Perfil da Empresa no Google.',
      },
      {
        q: 'Por que este recibo não mostrou o QR code?',
        a: 'Cada cliente vê no máximo uma vez a cada 90 dias, então os próximos recibos dele não mostram. Uma venda sem cliente sempre mostra. As regras do Google também proíbem presentes ou descontos por avaliações, por isso o texto é fixo.',
      },
    ],
    searchWords: [
      'avaliacao',
      'avaliações',
      'review',
      'qr code',
      'qrcode',
      'codigo qr',
      'escanear',
      'ler qr',
      'configurar',
      'estrelas',
      'comentários no google',
      'opinião',
    ],
  },
};
