/** Help articles in Portuguese: stock, gift cards and packages from another app (Release 5B). */
import type { HelpTexts } from '../../model';

export const PT_BALANCES: HelpTexts = {
  'import-stock': {
    title: 'Traga seu estoque de outro app',
    short:
      'Abra [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.stock]] e escolha o arquivo. Você vê o total antes de salvar qualquer coisa.',
    steps: [
      'Abra [[more.rows.bringData]] e toque em [[bring.kind.stock]]. Se não tem uma lista, toque em [[bring.choose.blankFor]] e preencha.',
      'Escolha o arquivo e confira as colunas. [[bring.match.field.product]] e [[bring.match.field.qty]] são necessários.',
      'Se faltar o custo de alguns produtos, digite quanto um custa para você, ou use 0.',
      'Compare o total com o app antigo e toque no botão de importar. O estoque entra na filial em que você está.',
    ],
    problems: [
      {
        q: 'Por que um produto ficou de fora?',
        a: 'Cada linha diz o motivo. Um produto que já tem estoque no Saloqo nunca é substituído: use [[inventory.count]]. Um produto que aparece mais de uma vez com quantidades diferentes não entra até você corrigir o arquivo.',
      },
      {
        q: 'Isso conta como uma compra?',
        a: 'Não. Nenhuma conta ou despesa é criada, e suas vendas, lucro e caixa não mudam.',
      },
    ],
    searchWords: ['importar estoque', 'enviar produtos', 'produtos do excel', 'passar meus produtos', 'lista de produtos'],
  },
  'import-gift-cards': {
    title: 'Traga seus cartões-presente de outro app',
    short:
      'Abra [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.gift_cards]] e escolha o arquivo com o saldo de cada cartão. Os códigos antigos continuam valendo no seu salão.',
    steps: [
      'Abra [[more.rows.bringData]], toque em [[bring.kind.gift_cards]] e escolha o arquivo.',
      'Confira as colunas. Só [[bring.match.field.balance]] é necessário; [[bring.match.field.code]] é o código que seus clientes já têm.',
      'Diga de quem são os nomes do arquivo e se o imposto já foi cobrado na venda dos cartões.',
      'Compare o total com o app antigo e toque no botão de importar. Ninguém recebe mensagem.',
      'Quando o cliente pagar, digite o código antigo em [[giftCard.name]] → [[giftCard.payWith]] e toque em [[giftCard.check]].',
    ],
    problems: [
      {
        q: 'Cada cartão também recebe um código novo?',
        a: 'Sim. Os dois códigos ficam em [[more.rows.giftCards]]. A página do cartão mostra só o novo, e o antigo só vale quando sua equipe o digita no pagamento.',
      },
      {
        q: 'Por que alguns cartões ficaram de fora?',
        a: 'Cartões sem saldo ou com o último dia já passado não entram. Se dois cartões do arquivo têm o mesmo código, nenhum entra até você corrigir o arquivo. A lista diz o motivo de cada linha.',
      },
    ],
    searchWords: ['importar cartões-presente', 'código antigo', 'cartão do app antigo', 'vales antigos', 'passar vale-presente'],
  },
  'import-packages': {
    title: 'Traga pacotes com visitas restantes',
    short:
      'Abra [[tabs.more]] → [[more.rows.settings]] → [[more.rows.bringData]] → [[bring.kind.packages]] e escolha o arquivo com cada cliente, serviço e visitas restantes.',
    steps: [
      'Abra [[more.rows.bringData]], toque em [[bring.kind.packages]], escolha o arquivo e confira as colunas.',
      'Responda às perguntas sobre o imposto e, com várias filiais, onde os pacotes podem ser usados.',
      'Diga o que é cada serviço cujo nome não está na sua lista.',
      'Em [[bring.values.visits]], confira quanto uma visita custou ao cliente, sem imposto.',
      'Compare o total com o app antigo e toque no botão de importar. O pacote aparece na página do cliente e é usado no pagamento como qualquer outro.',
    ],
    problems: [
      {
        q: 'Um pacote tem dois serviços. O que escrevo?',
        a: 'Uma linha para cada serviço, com o mesmo cliente, nome do pacote e último dia. Elas formam um só pacote.',
      },
      {
        q: 'Por que o Saloqo pergunta quanto vale uma visita?',
        a: 'É o que você ainda deve ao cliente. Quando a visita é usada, esse valor vira uma venda na sua contabilidade.',
      },
    ],
    searchWords: ['importar pacotes', 'visitas restantes', 'sessões do app antigo', 'passar pacotes', 'visitas pagas'],
  },
  'cancel-balance': {
    title: 'Cancele um saldo que você importou',
    short:
      'Abra o cartão-presente ou o pacote do cliente, toque em [[openingBalance.cancel]] e escreva quanto devolveu e por quê. Só o dono pode fazer isso.',
    steps: [
      'Cartão-presente: abra [[tabs.more]] → [[more.rows.giftCards]] e busque pelo código antigo ou novo. Pacote: abra o cliente em [[tabs.customers]].',
      'Toque em [[openingBalance.cancel]]. Você vê o que resta e o máximo que pode devolver.',
      'Digite o [[openingBalance.back]], ou 0, e escolha como pagou.',
      'Escreva o motivo e toque em [[openingBalance.cancel]] de novo.',
    ],
    problems: [
      {
        q: 'Por que não há botão de reembolso?',
        a: 'Foi vendido no seu app antigo, então no Saloqo não há venda nem recibo para reembolsar.',
      },
      {
        q: 'Quanto posso devolver?',
        a: 'Num cartão-presente, no máximo o saldo. Num pacote, no máximo o valor das visitas restantes mais o seu imposto. A tela mostra o valor.',
      },
      {
        q: 'Posso desfazer?',
        a: 'Não. O cartão ou pacote fica na lista como [[status.cancelled]] e não pode mais ser usado.',
      },
    ],
    searchWords: ['reembolsar cartão importado', 'reembolsar pacote antigo', 'cancelar pacote importado', 'devolver dinheiro app antigo', 'cliente quer o dinheiro de volta'],
  },
  'opening-balances': {
    title: 'Saldos iniciais: como são registrados',
    short:
      'O estoque, os cartões-presente e os pacotes do app antigo entram na sua contabilidade como saldos iniciais. Suas vendas, lucro e caixa não mudam.',
    steps: [
      'O estoque soma ao que seu salão tem. A contrapartida é o capital do dono.',
      'Os cartões-presente e os pacotes somam ao que você deve aos clientes, até serem usados.',
      'O cartão-presente paga imposto quando é usado, como sempre no Saloqo. Uma visita do pacote é usada sem mais imposto, porque ele foi cobrado na venda do pacote.',
      'Se era diferente no app antigo, pergunte ao seu contador e marque [[bring.about.checked]]. A marca fica guardada com a importação.',
      'Para comparar com a contabilidade, abra [[more.rows.reports]] → [[reports.types.prepaid]].',
    ],
    problems: [
      {
        q: 'Por que não me perguntam sobre o imposto?',
        a: 'As perguntas são só para salões que cobram imposto, e só para cartões-presente e pacotes.',
      },
      {
        q: 'E se eu devolver mais ou menos do que restava?',
        a: 'A diferença vai para o capital do dono, não para o seu lucro.',
      },
    ],
    searchWords: ['saldo inicial', 'lançamento de abertura', 'imposto de cartões antigos', 'contador importação', 'dívida com clientes'],
  },
};
