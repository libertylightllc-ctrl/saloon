/** Portuguese (Brazil) text of the "pets" help articles (Release 6A): the English articles in ../pets.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_PETS: HelpTexts = {
  'pet-records': {
    title: 'Adicionar um pet e suas vacinas',
    short:
      'Em um pet shop de banho e tosa, a página de cada tutor mostra seus pets: nome, raça, peso, porte, pelagem, alergias, alertas e vacinas.',
    steps: [
      'Abra [[tabs.customers]] (em um salão de pets se chama [[pets.parents]]) e toque na pessoa.',
      'Em [[pets.title]], toque em [[pets.add]].',
      'Digite o nome e a raça, e o peso se souber. Para cães, o tamanho segue o peso; toque em outro tamanho para mudar.',
      'Adicione a pelagem, as alergias, os alertas e as notas e toque em [[common.save]].',
      'No cartão do pet, toque em [[pets.vaccines.title]] e depois em [[pets.vaccines.add]]. Escolha a vacina e a data de validade.',
    ],
    problems: [
      {
        q: 'Onde ficam as visitas anteriores de um pet?',
        a: 'No cartão dele: a data do último atendimento e um botão que abre todas as visitas, com o dia, os serviços e quem fez.',
      },
      {
        q: 'Quem vê os alertas e as notas?',
        a: 'Só a sua equipe. Eles nunca aparecem na página de agendamento, nas mensagens nem nos recibos.',
      },
      {
        q: 'O pet morreu ou se mudou. O que eu faço?',
        a: 'Toque no lápis do pet e depois em [[pets.gone.button]]. Ele sai das listas e não recebe lembretes; as visitas antigas ficam. [[pets.gone.back]] desfaz.',
      },
      {
        q: 'Posso adicionar foto do pet ou da carteira de vacinação?',
        a: 'Ainda não. Por enquanto, salve o nome da vacina e as datas.',
      },
    ],
    searchWords: [
      'adicionar pet',
      'cachorro novo',
      'gato',
      'ficha do pet',
      'carteira de vacinação',
      'raiva',
      'raça',
      'peso do cachorro',
      'alergia do pet',
    ],
  },
  'pet-prices': {
    title: 'Definir preços por porte e pelagem',
    short:
      'Um serviço para pets pode ter preço e minutos próprios para cada tamanho, e um extra pela pelagem. Os agendamentos, a página de agendamento e a Venda usam sozinhos o preço certo.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.services]] e toque no serviço.',
      'Confira se [[pets.prices.forPets]] está ligado.',
      'Em [[pets.prices.title]], digite o preço e os minutos de cada tamanho.',
      'Se uma pelagem dá mais trabalho, digite o extra em [[pets.prices.coatTitle]].',
      'Toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'E se eu deixar um tamanho vazio?',
        a: 'Esse tamanho custa o preço normal e leva os minutos normais.',
      },
      {
        q: 'Os agendamentos já feitos mudam?',
        a: 'Não. Eles mantêm o preço com que foram marcados.',
      },
      {
        q: 'Posso vender algo que não é para um pet?',
        a: 'Sim. Desligue [[pets.prices.forPets]]: o serviço passa a ter um só preço e é vendido sem pet.',
      },
    ],
    searchWords: [
      'preço por porte',
      'preço cachorro grande',
      'cachorro pequeno',
      'extra pelagem',
      'tabela de preços cães',
      'preço banho e tosa',
    ],
  },
  'pet-settings': {
    title: 'Ajustes de pets: portes e vacinas exigidas',
    short:
      'O proprietário define até que peso vai cada tamanho de cão, quais vacinas você pede e se um pet sem elas pode fazer check-in.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.petSettings]].',
      'Escolha quilos ou libras e digite o peso máximo de pequeno, médio e grande. [[pets.settings.giant]]',
      'Em [[pets.settings.requiredDog]] e [[pets.settings.requiredCat]], toque nas vacinas que você pede ou digite outra.',
      'Se quiser, ligue [[pets.settings.block]].',
      'Toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'Quais vacinas são exigidas no início?',
        a: 'As mais comuns: Rabies, DHPP e Bordetella para cães, Rabies e FVRCP para gatos, até você salvar a sua lista. Um pet sem elas mostra [[pets.vaccines.missingShort]], mesmo que nada seja bloqueado.',
      },
      {
        q: 'O que esse botão bloqueia?',
        a: 'Só a chegada e o início, quando falta uma vacina exigida ou ela venceu. O agendamento e o pagamento nunca são bloqueados.',
      },
      {
        q: 'O pet pode entrar mesmo assim?',
        a: 'Sim. Um gerente ou o proprietário escreve um motivo, que fica guardado na visita.',
      },
      {
        q: 'O tamanho dos pets salvos muda se eu mudar os pesos?',
        a: 'Não. Um pet salvo mantém o tamanho até alguém mudar o peso ou o tamanho dele.',
      },
    ],
    searchWords: [
      'portes de cachorro',
      'limite de peso',
      'vacina obrigatória',
      'raiva',
      'bloquear check-in',
      'libras',
      'quilos',
    ],
  },
  'pet-booking': {
    title: 'Agendar um ou mais pets',
    short:
      'Em um salão de pets o agendamento é feito para os pets, não só para a pessoa. Vários pets de uma família entram em um só agendamento, ao mesmo tempo ou um depois do outro.',
    steps: [
      'Abra [[tabs.queue]], toque em [[queue.new]] e escolha [[queue.appointment]].',
      'Escolha o [[pets.parent]] e toque nos pets que vêm.',
      'Confira o tamanho de cada pet e escolha os serviços. O preço e o tempo seguem o tamanho e a pelagem.',
      'Com mais de um pet, escolha [[pets.visit.after]] ou [[pets.visit.together]].',
      'Escolha o dia e um horário livre, adicione o pagamento antecipado, se houve e toque em [[queue.book]].',
    ],
    problems: [
      {
        q: 'Quantos pagamentos antecipados uma família faz?',
        a: 'Um só, para todos os pets. Ele é descontado da conta no pagamento.',
      },
      {
        q: 'Como movo ou cancelo todos os pets de uma vez?',
        a: 'Toque no botão … de um deles e escolha [[pets.group.move]] ou [[pets.group.cancel]]. Também dá para mover ou cancelar só um.',
      },
      {
        q: 'Os clientes podem agendar vários pets online?',
        a: 'Sim, até 6, na sua página de agendamento. O link privado mostra cada pet, e por ele dá para escolher os mesmos de novo.',
      },
    ],
    searchWords: [
      'agendar dois cachorros',
      'vários pets',
      'agendamento da família',
      'pets juntos',
      'agendar cachorro',
      'horário banho e tosa',
    ],
  },
  'pet-visit': {
    title: 'A visita do pet: chegada, pronto, retirado e uma só conta',
    short:
      'Quando os pets chegam, você confirma o tamanho e vê as vacinas. Quando um pet fica pronto, avise o tutor, receba um só pagamento por todos e marque a retirada.',
    steps: [
      'Abra [[tabs.queue]] e toque em [[queue.actions.checkIn]] em um pet. Todos os pets da família aparecem juntos.',
      'Confirme o tamanho e a pelagem. Se o preço mudar, você vê o antigo e o novo, e pode manter o antigo.',
      'Quando o trabalho começar, toque em [[queue.actions.start]].',
      'Quando um pet terminar, toque em [[pets.steps.ready]]. Você pode escrever um boletim da visita e depois enviar a mensagem de aviso pelo WhatsApp.',
      'Toque em [[queue.actions.complete]] para receber. Todos os pets que chegaram ficam em uma conta; desligue [[pets.sale.together]] para pagar só um.',
      'Quando o pet for embora, toque em [[pets.steps.pickedUp]].',
    ],
    problems: [
      {
        q: 'Por que o app pergunta quem vai cuidar do pet?',
        a: 'Ninguém foi escolhido para a visita. A venda e a comissão vão para a pessoa que você escolher. Em [[queue.actions.start]] dá para escolher depois; o pagamento precisa de um nome.',
      },
      {
        q: 'Dois pets de uma família estão prontos. Toco duas vezes?',
        a: 'Não. Um toque em [[pets.steps.ready]] ou [[pets.steps.pickedUp]] vale para todos os pets do agendamento que estão nesse ponto, com uma só mensagem. Para um pet só, toque no botão ….',
      },
      {
        q: 'Por que não consigo registrar a chegada de um pet?',
        a: 'Falta uma vacina exigida ou ela venceu, e o proprietário ligou [[pets.settings.block]]. Um gerente ou o proprietário pode deixar o pet entrar com um motivo.',
      },
      {
        q: 'Toquei em pronto por engano.',
        a: 'Toque no botão … do pet e escolha [[pets.steps.undo.ready]]. [[pets.steps.undo.pickedUp]] funciona do mesmo jeito.',
      },
      {
        q: 'É preciso pagar antes da retirada?',
        a: 'Não. O pagamento pode ser antes ou depois, como você preferir.',
      },
      { q: 'Que nome sai no recibo?', a: 'O do tutor, e cada serviço mostra o nome do pet.' },
    ],
    searchWords: [
      'pet pronto',
      'cachorro pronto',
      'retirado',
      'pet chegou',
      'porte mudou',
      'pagar dois cachorros',
      'uma só conta',
    ],
  },
  'pet-reminders': {
    title: 'Lembrar os tutores das vacinas',
    short:
      'A lista mostra os pets com vacinas que vencem neste mês ou no próximo. Envie a cada tutor uma mensagem pronta pelo seu próprio WhatsApp.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.vaccinations]].',
      'Escolha [[pets.due.thisMonth]] ou [[pets.due.nextMonth]].',
      'Toque em [[pets.due.send]] ao lado de um pet. O WhatsApp abre com a mensagem pronta; quem envia é você.',
      'Quando a nova carteira chegar, abra o pet e adicione a nova data em [[pets.vaccines.title]]. Ele então sai da lista.',
    ],
    problems: [
      {
        q: 'O Saloqo envia os lembretes sozinho?',
        a: 'Não. Uma vez por mês o proprietário e os gerentes recebem um aviso no app de que há vacinas vencendo. Você mesmo envia cada mensagem.',
      },
      {
        q: 'Por que um pet não está na lista?',
        a: 'Ele não tem data de validade salva, ou está marcado como [[pets.gone.button]].',
      },
      {
        q: 'Como sei se alguém já foi avisado?',
        a: 'A lista mostra a data em que a mensagem foi aberta.',
      },
    ],
    searchWords: [
      'lembrete de vacina',
      'vacina vencida',
      'vacinas vencendo',
      'lembrar pelo whatsapp',
      'próxima vacina',
    ],
  },
};
