/** Portuguese (Brazil) text of the "services" help articles (Help A to Z, Part 3): the English articles in ../services.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_SERVICES: HelpTexts = {
  'add-service': {
    title: 'Adicionar um serviço e o preço',
    short:
      'O proprietário adiciona serviços em Mais → Serviços. Dê ao serviço um nome, uma categoria e um preço e salve. Ele aparece na Venda e nos agendamentos na hora.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.services]].',
      'Toque em [[common.new]] no topo.',
      'Digite o [[services.fields.name]].',
      'Em [[services.fields.category]], toque na categoria a que ele pertence.',
      'Digite o [[services.fields.price]].',
      'Se quiser, digite quanto tempo leva em [[services.fields.duration]] e os [[services.fields.buffer]]. Os agendamentos usam isso para achar horários livres.',
      'Toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'Por que não vejo o botão Novo?',
        a: 'Só o proprietário adiciona e altera serviços. Os outros podem ver a lista, mas não podem mudar.',
      },
      {
        q: 'Por que não salva?',
        a: 'Um serviço precisa de nome, categoria e preço. Se a categoria que você quer não existe, adicione-a primeiro em [[services.categories]].',
      },
      {
        q: 'Por que existem serviços que eu nunca adicionei?',
        a: 'Um salão novo começa com alguns serviços iniciais. Mude os nomes e os preços e arquive os que você não oferece.',
      },
      {
        q: 'Como ofereço um serviço em domicílio?',
        a: 'Com o atendimento em domicílio ativado, o serviço mostra [[homeVisits.service.where]]. Escolha em domicílio ou ambos e, se quiser, um preço e minutos próprios.',
      },
      {
        q: 'O preço pode depender do tamanho do cachorro?',
        a: 'Sim, em um salão de pets. O serviço tem [[pets.prices.title]] e [[pets.prices.coatTitle]].',
      },
      {
        q: 'Pode custar mais para cabelo longo ou com um sênior?',
        a: 'Sim. Cabelo longo vai em [[addOns.title]]. Para um sênior, use [[staffPrices.title]].',
      },
    ],
    searchWords: [
      'novo serviço',
      'cadastrar servico',
      'corte de cabelo',
      'barba',
      'tabela de preços',
      'valor do servico',
      'duração',
      'tratamento',
      'procedimento',
      'menu de serviços',
    ],
  },
  'service-categories': {
    title: 'Categorias de serviço',
    short:
      'As categorias agrupam seus serviços, por exemplo Cabelo, Unhas ou Barba. Elas aparecem como abas na Venda. O proprietário adiciona e renomeia as categorias em Serviços → Categorias.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.services]].',
      'Toque em [[services.categories]].',
      'Toque em [[common.new]] para adicionar uma, ou toque em uma categoria para renomear.',
      'Digite o [[services.fields.categoryName]] e escolha um ícone.',
      'Toque em [[common.save]].',
      'Para colocar um serviço em uma categoria, abra o serviço e toque na categoria em [[services.fields.category]].',
    ],
    problems: [
      {
        q: 'Por que não consigo arquivar uma categoria?',
        a: '[[services.archiveCategory]] só aparece quando não há nenhum serviço ativo nela. Mova os serviços para outra categoria ou arquive-os primeiro.',
      },
      {
        q: 'Por que o nome não salva?',
        a: 'Outra categoria já tem esse nome. Escolha um nome diferente.',
      },
      {
        q: 'Por que não vejo uma categoria na Venda?',
        a: 'A Venda só mostra uma categoria quando ela tem pelo menos um serviço ativo.',
      },
    ],
    searchWords: [
      'grupo de servicos',
      'agrupar',
      'abas',
      'cabelo',
      'unhas',
      'barba',
      'renomear categoria',
      'organizar serviços',
      'secao',
    ],
  },
  'change-price': {
    title: 'Mudar um preço',
    short:
      'O proprietário muda um preço em Serviços: abra o serviço, digite o novo preço e salve. As novas vendas usam o novo preço. Vendas e recibos antigos mantêm o preço em que foram vendidos.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.services]].',
      'Toque no serviço.',
      'Digite o novo [[services.fields.price]].',
      'Toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'As vendas antigas mudam para o novo preço?',
        a: 'Não. Cada venda mantém o preço em que foi vendida, então recibos e relatórios antigos continuam iguais.',
      },
      {
        q: 'O novo preço vale para todas as minhas filiais?',
        a: 'Sim. Seus serviços e preços são os mesmos em todas as filiais do salão.',
      },
      {
        q: 'Como cobro um preço diferente só para um cliente?',
        a: 'Não mude a lista. Na finalização, toque no lápis ao lado do serviço e digite o preço desta venda, ou dê um [[sale.discount]].',
      },
    ],
    searchWords: [
      'alterar preço',
      'aumentar preco',
      'reajuste',
      'novo valor',
      'tabela de precos',
      'mudar valor',
      'preçário',
      'quanto custa',
      'atualizar preço',
    ],
  },
  'stop-service': {
    title: 'Parar de oferecer ou excluir um serviço',
    short:
      'Arquive um serviço que você não oferece mais: ele sai da Venda e dos agendamentos, e os recibos antigos continuam certos. Um serviço que nunca foi vendido, agendado ou usado em lugar nenhum pode ser excluído de vez.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.services]].',
      'Toque no serviço.',
      'Para parar de oferecer, toque em [[services.archive]].',
      'Para remover de vez, toque em [[services.delete]] e depois em [[services.delete]] de novo para confirmar.',
      'Para trazer de volta um serviço arquivado, toque em [[services.archived]] no topo e depois em [[services.restoreRow]] nele.',
    ],
    problems: [
      {
        q: 'Por que não consigo excluir um serviço?',
        a: 'Um serviço que tem vendas ou agendamentos, ou que está em um pacote, assinatura ou receita de produto, não pode ser excluído. Arquive-o: ele sai das listas, e os recibos e relatórios antigos continuam certos.',
      },
      {
        q: 'Para onde foi meu serviço?',
        a: 'Ele pode estar arquivado. Toque em [[services.archived]] no topo de Serviços para ver e restaurar.',
      },
    ],
    searchWords: [
      'apagar servico',
      'remover serviço',
      'excluir',
      'desativar servico',
      'esconder serviço',
      'arquivar',
      'nao oferece mais',
      'restaurar serviço',
    ],
  },
};
