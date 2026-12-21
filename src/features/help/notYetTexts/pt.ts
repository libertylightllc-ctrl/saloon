/** Things Saloqo doesn't have yet, in Portuguese (Brazil), by id (see ../notYet.ts). */
import type { NotYetTexts } from '../notYet';

export const PT_NOT_YET: NotYetTexts = {
  sms_reminders: {
    title: 'Lembretes por mensagem de texto (SMS)',
    answer:
      'O Saloqo ainda não envia SMS. Hoje, Enviar lembrete em um agendamento abre o WhatsApp com o lembrete pronto, e você envia pelo seu próprio WhatsApp, de graça.',
    searchWords: [
      'sms',
      'mensagem de texto',
      'lembrete por sms',
      'sms automático',
      'enviar sms',
      'torpedo',
    ],
  },
  whatsapp_automatic: {
    title: 'Mensagens automáticas no WhatsApp',
    answer:
      'O Saloqo ainda não envia mensagens no WhatsApp sozinho. Hoje ele abre o WhatsApp com a mensagem pronta, e você toca em Enviar.',
    searchWords: [
      'whatsapp automático',
      'api do whatsapp business',
      'robô de whatsapp',
      'bot whatsapp',
      'disparo automático whatsapp',
    ],
  },
  marketing_campaigns: {
    title: 'Campanhas de marketing e mensagens em massa',
    answer:
      'O Saloqo ainda não envia campanhas nem mensagens em massa (SMS, WhatsApp ou e-mail). Hoje, a lista de clientes mostra o telefone de cada cliente para as suas próprias mensagens.',
    searchWords: [
      'campanha',
      'disparo em massa',
      'mensagem em massa',
      'promoção',
      'email marketing',
      'newsletter',
    ],
  },
  card_terminal: {
    title: 'Uma maquininha de cartão conectada ao Saloqo',
    answer:
      'O Saloqo ainda não se conecta a maquininhas de cartão. Passe o cartão na sua própria maquininha e depois escolha [[sale.methods.card]] na venda, para o Saloqo registrar.',
    searchWords: [
      'maquininha',
      'maquininha de cartão',
      'integrar maquininha',
      'leitor de cartão',
      'pagamento por aproximação',
      'stone',
      'cielo',
    ],
  },
  online_payments: {
    title: 'Pagamento online ou sinal na reserva',
    answer:
      'Os clientes ainda não podem pagar online quando reservam. Reservar é grátis; receba o pagamento, ou o sinal, no salão.',
    searchWords: [
      'pagamento online',
      'pagar online',
      'sinal',
      'pagamento antecipado',
      'link de pagamento',
    ],
  },
  wallet_pass: {
    title: 'Cartão no Apple Wallet ou Google Wallet',
    answer:
      'O Saloqo ainda não cria cartões do Apple Wallet nem do Google Wallet. Hoje, envie ao cliente o link do cartão dele; ele pode adicioná-lo à tela inicial do celular.',
    searchWords: [
      'apple wallet',
      'google wallet',
      'carteira digital',
      'cartão fidelidade no celular',
      'carteira do celular',
    ],
  },
  reserve_with_google: {
    title: 'Reserve com o Google (reservas dentro do Google)',
    answer:
      'O Saloqo ainda não faz parte do Reserve with Google. Hoje, coloque o link da sua página de reservas no seu Perfil da Empresa no Google, para os clientes reservarem pelo Google com um toque.',
    searchWords: [
      'reserve with google',
      'reserve com o google',
      'agendar pelo google',
      'botão de reservar no google',
      'google maps',
    ],
  },
  store_apps: {
    title: 'Saloqo na App Store ou no Google Play',
    answer:
      'O Saloqo ainda não está na App Store nem no Google Play. Ele funciona no navegador de qualquer celular, tablet ou computador.',
    searchWords: [
      'app store',
      'play store',
      'google play',
      'baixar o app',
      'aplicativo android',
      'aplicativo iphone',
    ],
  },
  branded_app: {
    title: 'Um app ou site com o nome do meu salão',
    answer:
      'O Saloqo ainda não cria um app nem um site com o nome do seu salão. Hoje, a sua página de reservas mostra o nome e o logo do seu salão.',
    searchWords: [
      'app próprio',
      'aplicativo com minha marca',
      'site do salão',
      'criar site',
      'meu próprio app',
    ],
  },
  online_shop: {
    title: 'Uma loja online de produtos',
    answer: 'O Saloqo ainda não tem loja online. Venda os produtos no salão com [[tabs.sale]].',
    searchWords: [
      'loja online',
      'loja virtual',
      'e-commerce',
      'vender pela internet',
      'vender online',
    ],
  },
  marketplace: {
    title: 'Um marketplace onde novos clientes encontram meu salão',
    answer:
      'O Saloqo ainda não tem marketplace e não cobra comissão. Hoje, compartilhe o link da sua página de reservas no Instagram, no WhatsApp e no seu Perfil da Empresa no Google.',
    searchWords: [
      'marketplace',
      'aparecer para novos clientes',
      'conseguir clientes novos',
      'guia de salões',
      'vitrine de salões',
    ],
  },
  ai_receptionist: {
    title: 'Uma recepcionista com IA que atende ligações ou mensagens',
    answer:
      'O Saloqo ainda não tem recepcionista com IA. Hoje, os clientes reservam sozinhos na sua página de reservas, e a recepção vê cada agendamento na hora.',
    searchWords: [
      'recepcionista ia',
      'recepcionista virtual',
      'atender ligações',
      'chatbot para clientes',
      'resposta automática',
      'inteligência artificial',
    ],
  },
  accounting_sync: {
    title: 'QuickBooks, Xero ou outro sistema contábil',
    answer:
      'O Saloqo ainda não se conecta ao QuickBooks, ao Xero nem a outro sistema contábil. Hoje, o contador usa a contabilidade do próprio Saloqo, e o proprietário pode baixar cada registro em planilhas (CSV) para ele.',
    searchWords: [
      'quickbooks',
      'xero',
      'sistema contábil',
      'programa de contabilidade',
      'integrar contabilidade',
      'conta azul',
    ],
  },
  offline_mode: {
    title: 'Trabalhar sem internet',
    answer:
      'O Saloqo precisa de internet para salvar vendas e agendamentos. Se a conexão cair, espere voltar e salve de novo.',
    searchWords: ['offline', 'sem internet', 'sem conexão', 'internet caiu', 'modo offline'],
  },
  multi_currency: {
    title: 'Mais de uma moeda no mesmo salão',
    answer:
      'Cada salão tem uma só moeda, escolhida com o país. Receba outras moedas pela sua própria cotação e registre o valor na moeda do salão.',
    searchWords: ['várias moedas', 'duas moedas', 'moeda estrangeira', 'dólar e real', 'câmbio'],
  },
  payroll_bank_transfer: {
    title: 'Pagar salários pelo Saloqo direto no banco',
    answer:
      'O Saloqo não envia dinheiro para bancos. A folha de pagamento gera o arquivo (WPS onde se aplica); você envia o arquivo ao seu banco.',
    searchWords: [
      'pagar salários no banco',
      'transferência de salário',
      'depósito de salário',
      'pagar funcionários online',
      'folha no banco',
    ],
  },
  dark_mode: {
    title: 'Modo escuro',
    answer: 'O Saloqo ainda não tem modo escuro.',
    searchWords: ['modo escuro', 'modo noturno', 'tema escuro', 'tela preta', 'fundo preto'],
  },
};
