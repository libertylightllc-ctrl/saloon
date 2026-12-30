/** Portuguese (Brazil) text of the "prepaid" help articles (Help A to Z, Part 3): the English articles in ../prepaid.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_PREPAID: HelpTexts = {
  'sell-package': {
    title: 'Vender um pacote para um cliente',
    short:
      'Os pacotes são vendidos na Venda, como um serviço: adicione o pacote, escolha o cliente e salve a venda.',
    steps: [
      'Abra [[tabs.sale]].',
      'Toque em [[sale.tabs.prepaid]] no topo.',
      'Em [[prepaid.packages.title]], toque em [[common.add]] no pacote.',
      'Toque em [[sale.checkout]].',
      'Em [[sale.customer]], escolha o cliente. Um pacote sempre pertence a um cliente.',
      'Escolha como ele paga e toque em [[sale.save]].',
    ],
    problems: [
      {
        q: 'Por que não vejo Pacotes e assinaturas na Venda?',
        a: 'Aparece quando o seu salão tem um pacote ou uma assinatura para vender. O proprietário cria um em Mais → [[more.rows.packages]].',
      },
      {
        q: 'Por que não consigo salvar a venda?',
        a: 'Um pacote precisa de um cliente: escolha um em [[sale.customer]] ou adicione um cliente novo ali.',
      },
    ],
    searchWords: [
      'vendo pacote',
      'vender pacotes',
      'vendo pacotes',
      'vender pacote',
      'combo',
      'sessões',
      'sessoes',
      'pré-pago',
      'pre pago',
      'vender sessões',
      'pacote de cortes',
      'pacote promocional',
      'cliente comprar pacote',
    ],
  },
  'make-package': {
    title: 'Criar um pacote (proprietário)',
    short:
      'Um pacote é um número de sessões vendido antecipadamente por um preço só, por exemplo 5 cortes de cabelo. O proprietário cria em Mais → Pacotes.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.packages]] (em [[tabs.customers]]).',
      'Toque em [[common.new]].',
      'Digite o [[prepaid.packages.name]].',
      'Em [[prepaid.packages.servicesAndSessions]], marque cada serviço e defina quantas sessões ele dá.',
      'Digite o [[services.fields.price]] que o cliente paga pelo pacote inteiro. O resumo mostra quanto ele economiza.',
      'Em [[prepaid.form.validity]], escolha quantos meses ele dura, ou [[prepaid.common.noExpiry]].',
      'Ligue [[prepaid.packages.allowSharing]] se a família ou os amigos puderem usar as sessões. Com mais de uma filial, escolha onde ele é vendido.',
      'Se quiser, digite as [[prepaid.memberships.terms]]: suas regras, que aparecem no recibo e no cartão do cliente.',
      'Toque em [[common.save]]. Agora ele aparece na Venda, em [[sale.tabs.prepaid]].',
    ],
    problems: [
      {
        q: 'Por que não vejo Pacotes em Mais?',
        a: 'Só o proprietário cria pacotes.',
      },
      {
        q: 'Por que Salvar está desligado?',
        a: 'Um pacote precisa de nome, de pelo menos um serviço e de um preço.',
      },
      {
        q: 'Mudei um pacote. Os clientes que já compraram também mudam?',
        a: 'Não. As mudanças valem só para novas vendas; os clientes ficam com o que pagaram.',
      },
      {
        q: 'Como vejo quem tem agora?',
        a: 'Toque na linha que diz quantos estão ativos no cartão dele: mostra os clientes e o que resta a cada um. A lista completa está em Mais → [[more.rows.reports]] → [[reports.types.prepaid]].',
      },
      {
        q: 'Pode ser usado em uma visita em domicílio?',
        a: 'Sim, enquanto [[homeVisits.prepaid.atHome]] estiver ativado. O cliente paga então só o deslocamento. O que já foi vendido mantém a regra.',
      },
      {
        q: 'Um pacote pode ser só para cães pequenos?',
        a: 'Sim, em um salão de pets. Embaixo de cada serviço, toque nos tamanhos que ele cobre. Sem escolher, vale para todos.',
      },
    ],
    searchWords: [
      'criar pacote',
      'novo pacote',
      'montar pacote',
      'combo',
      'pacote de sessões',
      'tratamentos',
      'sessoes pre pagas',
      'cadastrar pacote',
    ],
  },
  'use-package': {
    title: 'Usar uma sessão do pacote na finalização',
    short:
      'Adicione o serviço normalmente, escolha o cliente na finalização e toque em Usar pacote nesse serviço. A sessão sai do pacote e o serviço não custa nada.',
    steps: [
      'Abra [[tabs.sale]] e adicione o serviço que o cliente vai fazer.',
      'Toque em [[sale.checkout]].',
      'Em [[sale.customer]], escolha o cliente dono do pacote (ou alguém com quem ele é compartilhado).',
      'Embaixo do serviço, toque em [[prepaid.packages.use]]. Ele mostra quantas sessões sobram.',
      'Toque em [[sale.save]]. O recibo mostra quantas sessões sobram.',
    ],
    problems: [
      {
        q: 'Por que não vejo Usar pacote?',
        a: 'Escolha o cliente primeiro. O botão só aparece para um serviço incluído no pacote, enquanto ele tem sessões e não venceu.',
      },
      {
        q: 'Uma sessão foi usada por engano. Como devolvo?',
        a: 'O proprietário ou um gerente abre a página do cliente, encontra o pacote e devolve a sessão ([[prepaid.packages.returnSession]]).',
      },
      {
        q: 'Por que um profissional não consegue finalizar a venda?',
        a: 'Um profissional só recebe pagamentos quando o proprietário liga essa opção em Mais → [[more.rows.settings]] → [[more.rows.controls]].',
      },
      {
        q: 'Como sei o que o cliente já pagou antes?',
        a: 'No alto de [[tabs.sale]], toque em [[sale.chooseCustomer]]. Os serviços já pagos mostram [[sale.prepaid]] e quantos restam. Ao cobrar, [[prepaid.checkout.useFirst]] marca o que usar primeiro; você mesmo toca nele.',
      },
    ],
    searchWords: [
      'usar sessão',
      'descontar sessao',
      'baixar sessão',
      'resgatar pacote',
      'visita do pacote',
      'abater do pacote',
      'sessão pré-paga',
      'gratis com pacote',
    ],
  },
  'make-membership': {
    title: 'Criar uma assinatura (proprietário)',
    short:
      'Uma assinatura é um plano mensal: um número fixo de visitas, visitas ilimitadas ou uma % de desconto. O proprietário cria em Mais → Assinaturas, com taxa de adesão, meses mínimos, dias de pausa e condições opcionais.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.memberships]].',
      'Toque em [[common.new]] e digite o [[prepaid.memberships.name]].',
      'Escolha os [[prepaid.memberships.servicesItCovers]] e digite o [[prepaid.memberships.monthlyPrice]].',
      'Em [[prepaid.memberships.whatItGives]], escolha [[prepaid.memberships.visitsPerMonth]], [[prepaid.common.unlimited]] ou [[prepaid.common.percentOff]] e preencha o número.',
      'Defina o [[prepaid.memberships.graceDays]]: por quantos dias um pagamento atrasado ainda funciona. Escolha se quer [[prepaid.memberships.carryOver]].',
      'Se quiser: [[prepaid.memberships.joiningFee]], [[prepaid.memberships.minMonths]], [[prepaid.memberships.maxPause]] e [[prepaid.memberships.terms]]. Para Ilimitado, defina [[prepaid.memberships.dailyLimit]].',
      'Toque em [[common.save]]. Agora ela aparece na Venda, em [[sale.tabs.prepaid]].',
    ],
    problems: [
      {
        q: 'Por que a recepção não consegue pausar uma assinatura?',
        a: 'Só o proprietário e os gerentes pausam, e só quando o plano tem dias de pausa por ano definidos.',
      },
      {
        q: 'Por que Salvar está desligado?',
        a: 'Uma assinatura precisa de nome, de pelo menos um serviço e de um preço mensal.',
      },
      {
        q: 'Mudei uma assinatura. Os assinantes atuais também mudam?',
        a: 'Não. As mudanças valem só para novas vendas.',
      },
      {
        q: 'Como vejo quem tem agora?',
        a: 'Toque na linha que diz quantos estão ativos no cartão dele: mostra os clientes e o que resta a cada um. A lista completa está em Mais → [[more.rows.reports]] → [[reports.types.prepaid]].',
      },
      {
        q: 'Pode ser usado em uma visita em domicílio?',
        a: 'Sim, enquanto [[homeVisits.prepaid.atHome]] estiver ativado. O cliente paga então só o deslocamento. O que já foi vendido mantém a regra.',
      },
    ],
    searchWords: [
      'criar assinatura',
      'plano mensal',
      'mensalidade',
      'clube',
      'clube de assinatura',
      'membro',
      'taxa de adesão',
      'plano ilimitado',
      'associação',
      'subscrição',
    ],
  },
  'sell-membership': {
    title: 'Vender uma assinatura e receber o pagamento mensal',
    short:
      'Venda na Venda como um pacote: adicione a assinatura, escolha o cliente e salve a venda. Todo mês, receba o pagamento na finalização com Pagar assinatura. Nada é cobrado automaticamente.',
    steps: [
      'Abra [[tabs.sale]] e toque em [[sale.tabs.prepaid]].',
      'Em [[prepaid.memberships.title]], toque em [[common.add]] na assinatura. A taxa de adesão, se houver, é somada ao primeiro mês.',
      'Toque em [[sale.checkout]], escolha o cliente em [[sale.customer]], escolha como ele paga e toque em [[sale.save]].',
      'Todo mês: quando o pagamento vencer em até uma semana, ou estiver atrasado, escolha o cliente na finalização e toque em [[prepaid.checkout.payMembership]].',
      'Toque em [[sale.save]]. A página do cliente mostra a data do próximo pagamento em [[prepaid.common.nextPayment]].',
    ],
    problems: [
      {
        q: 'Por que não consigo vender para este cliente?',
        a: 'O cliente precisa ter um telefone primeiro, porque os lembretes vão pelo WhatsApp. Abra a página dele, toque em [[common.edit]] e adicione.',
      },
      {
        q: 'Por que aparece que a assinatura está pausada?',
        a: 'O pagamento mensal está atrasado e os dias de carência já passaram. Receba o pagamento com [[prepaid.checkout.payMembership]] e ela volta a funcionar.',
      },
      {
        q: 'Como lembro o cliente de pagar?',
        a: 'Abra a página do cliente. Quando o pagamento estiver perto, a assinatura mostra [[home.tomorrow.send]], que abre o WhatsApp com a mensagem.',
      },
    ],
    searchWords: [
      'vendo assinatura',
      'vender assinaturas',
      'vendo assinaturas',
      'vender assinatura',
      'mensalidade',
      'pagamento mensal',
      'renovar assinatura',
      'cobrar mensalidade',
      'plano mensal',
      'pagar assinatura',
      'aderir',
      'subscrição',
    ],
  },
  'pause-membership': {
    title: 'Pausar ou cancelar uma assinatura',
    short:
      'Abra a página do cliente e use os botões da assinatura dele: Pausar empurra o próximo pagamento para mais tarde; Cancelar assinatura para a renovação.',
    steps: [
      'Abra [[tabs.customers]] e toque no cliente.',
      'Encontre a assinatura em [[prepaid.memberships.title]].',
      'Para pausar: toque em [[prepaid.pause.button]], digite os [[prepaid.pause.days]] e toque em [[prepaid.pause.button]]. O próximo pagamento passa para mais tarde, nesse número de dias.',
      'Para cancelar: toque em [[prepaid.memberships.cancel]] e digite um motivo. O mês já pago vai até o fim.',
      'Para devolver também este mês, ligue [[prepaid.memberships.refundThisMonth]] e escolha como o dinheiro volta.',
      'Toque no botão vermelho para confirmar.',
    ],
    problems: [
      {
        q: 'Por que não vejo Pausar?',
        a: 'Só o proprietário e os gerentes pausam, só enquanto a assinatura está em dia, e só se o plano tem dias de pausa por ano com alguns ainda sobrando neste ano.',
      },
      {
        q: 'Por que não consigo cancelar?',
        a: 'Se os meses mínimos ainda não acabaram, só o proprietário pode cancelar, com um motivo. A recepção só pode cancelar devolvendo o dinheiro deste mês, com o PIN de um gerente ou do proprietário.',
      },
    ],
    searchWords: [
      'congelar assinatura',
      'suspender',
      'trancar plano',
      'parar assinatura',
      'encerrar mensalidade',
      'viagem',
      'ferias',
      'cancelar plano',
      'pausa',
    ],
  },
  'member-card': {
    title: 'O cartão do cliente: link, QR e cartão para imprimir',
    short:
      'Um cliente com pacote, assinatura ou fidelidade ganha um cartão digital grátis: um link privado com QR code que sempre mostra o que ele ainda tem. Envie pelo WhatsApp ou imprima a partir da página do cliente.',
    steps: [
      'Abra [[tabs.customers]] e toque no cliente.',
      'Role até [[prepaid.member.cardLink]] (embaixo dos pacotes e assinaturas, ou da fidelidade).',
      'Toque em [[card.send]] para enviar o link pelo WhatsApp, ou em [[card.open]] para ver. A mensagem vai no idioma do cliente quando o salão sabe qual é.',
      'Toque em [[card.print]] para ter um cartão para imprimir e entregar.',
      'O cliente pode guardar no celular: abrir o link e adicionar à tela inicial.',
      'Quando alguém da equipe com login lê o QR, a página do cliente abre.',
    ],
    problems: [
      {
        q: 'Por que não vejo Link do cartão?',
        a: 'Aparece para um cliente com pacote ou assinatura em vigor, ou quando a fidelidade está ligada. Só o proprietário, os gerentes e a recepção veem.',
      },
      {
        q: 'O link foi enviado para a pessoa errada. O que faço?',
        a: 'Toque em [[card.newLink]]. O link antigo para de funcionar; envie o novo.',
      },
      {
        q: 'Ele pode ir para a Apple Wallet ou o Google Wallet?',
        a: 'Não. É uma página da web; o cliente adiciona à tela inicial do celular.',
      },
      {
        q: 'O cartão também vai no recibo?',
        a: 'Sim: um link no WhatsApp e na tela, e um pequeno QR code no papel e no PDF. O proprietário pode desligar em Mais → [[more.rows.settings]] → [[more.rows.branch]] com [[branch.cardOnReceipts]].',
      },
    ],
    searchWords: [
      'cartão fidelidade',
      'cartao do membro',
      'carteirinha',
      'qr code',
      'cartão digital',
      'link do cartao',
      'imprimir cartão',
      'cartão de assinante',
    ],
  },
  loyalty: {
    title: 'Ativar a fidelidade: carimbos ou pontos (proprietário)',
    short:
      'Em Mais → Fidelidade, o proprietário escolhe um cartão de carimbos (comprando um número de serviços, o próximo é grátis ou com desconto), pontos pelo valor gasto, ou os dois.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.loyalty]].',
      'Em [[prepaid.loyalty.type]], escolha [[prepaid.loyalty.stampCard]], [[prepaid.loyalty.points]], [[prepaid.loyalty.stampsAndPoints]] ou [[prepaid.loyalty.off]].',
      'Para carimbos: defina [[prepaid.loyalty.stampsForReward]], a [[prepaid.loyalty.reward]] ([[prepaid.loyalty.freeService]] ou [[prepaid.common.percentOff]]) e os [[prepaid.loyalty.servicesThatEarn]].',
      'Para pontos: defina [[prepaid.loyalty.earnPoints]] e [[prepaid.loyalty.forEvery]], depois [[prepaid.loyalty.pointsForReward]] e [[prepaid.loyalty.rewardValue]].',
      'Se quiser, defina quando os carimbos ou pontos vencem e o [[prepaid.loyalty.minimumPoints]].',
      'Confira [[prepaid.loyalty.preview]] e toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'Por que não consigo salvar?',
        a: 'Um cartão de carimbos precisa de pelo menos um serviço que dê carimbos.',
      },
      {
        q: 'Os clientes perdem carimbos se eu mudar as regras?',
        a: 'Não. As mudanças valem daqui para frente; os carimbos e pontos já ganhos continuam.',
      },
      {
        q: 'Como o cliente ganha?',
        a: 'Escolha o cliente na finalização. Os carimbos e pontos são somados quando a venda é salva.',
      },
      {
        q: 'O que evita que os pontos expirem?',
        a: 'Qualquer compra, mesmo só um produto. Uma visita só conta quando um serviço é feito.',
      },
    ],
    searchWords: [
      'cartão de carimbos',
      'carimbo',
      'selos',
      'pontos',
      'programa de fidelidade',
      'decimo corte gratis',
      'recompensas',
      'cashback',
      'fidelizar cliente',
      'cartão fidelidade',
    ],
  },
  'use-reward': {
    title: 'Usar uma recompensa ou pontos na finalização',
    short:
      'Escolha o cliente na finalização. Quando uma recompensa de carimbos estiver pronta, toque em Usar recompensa no serviço; para gastar pontos, defina quantas recompensas em Usar pontos.',
    steps: [
      'Abra [[tabs.sale]], adicione os serviços e toque em [[sale.checkout]].',
      'Em [[sale.customer]], escolha o cliente. Os carimbos e pontos dele aparecem.',
      'Recompensa de carimbos pronta? Em [[prepaid.checkout.useReward]], toque no serviço em que ela deve ser usada.',
      'Pontos: a linha diz quanto valem. Ao lado de [[prepaid.checkout.usePoints]], toque em + para tirar recompensas inteiras da conta, ou toque em [[prepaid.checkout.useMaximum]] para o máximo que esta conta permite.',
      'Toque em [[sale.save]]. O recibo mostra os carimbos e pontos que sobram, e quanto valem os pontos.',
    ],
    problems: [
      {
        q: 'Por que não vejo Usar recompensa?',
        a: 'O cliente precisa ter carimbos suficientes, e o serviço precisa ser um que dá carimbos (uma unidade dele, ainda não paga por pacote ou assinatura).',
      },
      {
        q: 'Por que não consigo usar os pontos dele?',
        a: 'Os pontos só saem em recompensas inteiras, e só depois que o cliente tem o mínimo de pontos que o proprietário definiu.',
      },
      {
        q: 'Como adiciono um carimbo que o cliente não ganhou?',
        a: 'Na página do cliente, em [[prepaid.loyalty.title]], toque em [[prepaid.loyalty.addStamps]]. O proprietário e os gerentes informam um motivo; a recepção precisa do PIN de um gerente ou do proprietário.',
      },
    ],
    searchWords: [
      'resgatar recompensa',
      'servico gratis',
      'gastar pontos',
      'trocar pontos',
      'usar carimbos',
      'premio',
      'desconto fidelidade',
      'brinde',
    ],
  },
  'gift-cards': {
    title: 'Vender e usar um cartão-presente',
    short:
      'Venda um cartão-presente na Venda como Item personalizado, de qualquer valor; o cliente recebe um código. Para usar, digite o código na finalização em Pagar com cartão-presente.',
    steps: [
      'Para vender: abra Mais → [[more.rows.giftCards]] e toque em [[giftCards.sell]] (ou, em [[tabs.sale]], toque em [[sale.customItem]] e escolha [[sale.customKinds.gift_card]]).',
      'Digite o [[giftCard.amount]]. Se for presente, coloque de quem é, para quem é e uma mensagem se quiser; aparecem na página do cartão-presente. Toque em [[sale.addToBasket]].',
      'Toque em [[sale.checkout]], receba o pagamento e toque em [[sale.save]]. Entregue ao cliente o código que aparece, ou toque em [[giftCards.sendCard]]. O código e um QR code também saem impressos no recibo.',
      'Para usar: em [[sale.checkout]], digite o código em [[giftCard.name]] → [[giftCard.payWith]] e toque em [[giftCard.check]].',
      'O cartão paga até o valor que sobra nele. Pague o resto de outra forma e toque em [[sale.save]].',
      'Para ver todos os cartões e o que sobra em cada um, abra Mais → [[more.rows.giftCards]] e pesquise por código, cliente ou telefone.',
    ],
    problems: [
      {
        q: 'Os cartões-presente do meu app antigo valem aqui?',
        a: 'Sim, depois que o dono os importar em [[more.rows.bringData]]. Digite o código antigo em [[giftCard.name]] → [[giftCard.payWith]].',
      },
      {
        q: 'Por que não há imposto na venda do cartão-presente?',
        a: 'O imposto é cobrado quando o cartão é usado em serviços ou produtos, não quando é vendido.',
      },
      {
        q: 'Por que aparece que o código não foi encontrado?',
        a: 'Confira o código no recibo. Um cartão já usado por inteiro mostra que não tem mais saldo.',
      },
      {
        q: 'Por que não consigo reembolsar um cartão-presente?',
        a: 'Um cartão-presente é reembolsado inteiro, e só antes de qualquer parte dele ser usada.',
      },
      {
        q: 'O cartão-presente expira?',
        a: 'Só se o proprietário ligar: Mais → [[more.rows.giftCards]], em quanto tempo duram os cartões-presente. Vale para os vendidos depois disso. O dinheiro continua num cartão que terminou, e o proprietário pode dar uma nova data final. Veja antes a lei do seu país.',
      },
    ],
    searchWords: [
      'vale presente',
      'vale-presente',
      'gift card',
      'voucher',
      'cupom presente',
      'credito na loja',
      'saldo do cartão',
      'presentear',
      'cartao presente',
    ],
  },
  'gift-card-page': {
    title: 'A página do cartão-presente',
    short:
      'Cada cartão-presente tem sua própria página privada com o código, o saldo e a mensagem. Envie pelo WhatsApp a partir da venda ou em Mais → Cartões-presente.',
    steps: [
      'Logo depois de vender o cartão, toque em [[giftCards.sendCard]]. O WhatsApp abre com a mensagem; você escolhe quem recebe.',
      'Mais tarde: abra [[tabs.more]], toque em [[more.rows.giftCards]] e encontre o cartão.',
      'Toque em [[sale.sendWhatsApp]] para enviar, ou em [[giftCards.open]] para ver a página como a pessoa vê.',
      'A página mostra o código, o saldo, de quem é e para quem é, e o último dia, se houver. O QR code do recibo abre a mesma página.',
      'Enviou para a pessoa errada? O proprietário ou um gerente toca em [[giftCards.newCode]] e dá um motivo. O dinheiro continua; o código e o link antigos param de funcionar.',
      'Se o cartão tem data final, o proprietário pode mudar com [[prepaid.packages.newEndDate]] ou tocar em [[giftCards.removeEnd]].',
    ],
    problems: [
      {
        q: 'O Saloqo envia o cartão-presente sozinho?',
        a: 'Não. A equipe envia, ou o cliente abre pelo QR code do recibo.',
      },
      {
        q: 'Alguém consegue achar a página no Google?',
        a: 'Não. O link não pode ser adivinhado e pedimos aos buscadores que não o mostrem. Mas quem tem o link vê o código, por isso guarde em segredo.',
      },
      {
        q: 'Um cartão vendido antes não tem página?',
        a: 'Também tem. Abra em [[more.rows.giftCards]]. Cartões vendidos antes nunca recebem data final.',
      },
    ],
    searchWords: [
      'link cartao presente',
      'pagina cartao presente',
      'enviar cartao presente',
      'vale presente whatsapp',
      'qr cartao presente',
      'prorrogar cartao presente',
      'cartao presente vencido',
    ],
  },
  'prepaid-report': {
    title: 'Relatório Pré-pagos e fidelidade',
    short:
      'Um só relatório mostra cada cliente com pacote, assinatura, cartão-presente ou pontos, o que resta a cada um e, para o proprietário e o contador, o que o salão ainda deve. É na data de hoje e de todas as filiais.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.reports]] (o contador: [[tabs.reportsTab]]).',
      'Toque em [[reports.types.prepaid]] no alto.',
      'Escolha [[prepaid.report.sections.packages]], [[prepaid.report.sections.memberships]], [[prepaid.report.sections.gift_cards]] ou [[prepaid.report.sections.points]].',
      '[[prepaid.report.sections.packages]]: primeiro os que terminam em 30 dias. [[prepaid.report.sections.memberships]]: primeiro as atrasadas, depois as que vencem esta semana.',
      'Toque num cliente para abrir a página dele.',
      'Toque em [[reports.csv]] para uma planilha da lista que você vê, ou imprima.',
    ],
    problems: [
      {
        q: 'Por que não vejo os valores devidos?',
        a: 'Só o proprietário e o contador veem. Um gerente vê as listas das filiais em que trabalha.',
      },
      {
        q: 'O que significa estar igual aos meus livros?',
        a: 'O Saloqo soma o que resta em pacotes e cartões-presente e compara com seus livros. Se algum dia não baterem, o relatório diz a diferença; fale com o suporte.',
      },
      {
        q: 'Por que não há telefones?',
        a: 'Os telefones estão só na planilha do proprietário.',
      },
      {
        q: 'Os pontos estão nos meus livros?',
        a: 'Não. O valor dos pontos é uma estimativa: conta só recompensas completas, como se todas fossem usadas hoje.',
      },
    ],
    searchWords: [
      'quem tem pacote',
      'membros ativos',
      'lista de assinantes',
      'pacotes terminando',
      'assinaturas atrasadas',
      'dinheiro devido a clientes',
      'saldo total cartoes presente',
    ],
  },
};
