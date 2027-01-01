/** Portuguese (Brazil) text of the "bookings" help articles (Help A to Z, Part 3): the English articles in ../bookings.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_BOOKINGS: HelpTexts = {
  'booking-page': {
    title: 'Sua página de reservas: ative e compartilhe o link',
    short:
      'Cada filial pode ter a própria página de reservas grátis, onde os clientes veem seus serviços, preços e horários livres e reservam. O proprietário ativa em Configurações da filial e compartilha o link. Não há comissão.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branch]].',
      'Role até [[booking.owner.title]].',
      'Ligue [[booking.owner.switch]]. Seu link aparece logo abaixo.',
      'Toque em [[booking.owner.copy]] (ou [[booking.owner.share]] no celular) e cole o link no Instagram, no WhatsApp ou no Google.',
      'Toque em [[booking.owner.open]] para ver a página como seus clientes veem.',
      'Para escolher outro link, toque em [[booking.owner.change]], digite e toque em [[booking.owner.saveLink]]. O link antigo continua funcionando.',
      'Se quiser, adicione uma [[booking.owner.cover]] e seu Instagram no mesmo cartão.',
    ],
    problems: [
      {
        q: 'Para onde vão as reservas online?',
        a: 'Direto para a [[tabs.queue]], marcadas como [[queue.badges.online]]. A equipe recebe um alerta.',
      },
      {
        q: 'Por que minha página de reservas não mostra horários livres?',
        a: 'Ela só oferece horários nos seus [[branch.fields.openDays]] e, quando a equipe tem turnos, só dentro dos turnos. Confira os dois em Configurações da filial e na escala da equipe. [[more.rows.hours]] e as pausas também param os agendamentos.',
      },
      {
        q: 'Por que meu novo link não salva?',
        a: 'Um link só pode ter letras, números e traços (de 3 a 40), e nenhum outro salão pode já ter esse link. Tente outro.',
      },
      {
        q: 'Os clientes podem marcar uma visita em casa?',
        a: 'Sim, com [[more.rows.homeService]] configurado. A página pergunta então salão ou domicílio, pede o endereço e o marcador e mostra a taxa antes dos horários.',
      },
      {
        q: 'Como o cliente agenda para os pets?',
        a: 'Em um salão de pets a página pergunta sobre cada pet: nome, tipo, tamanho e serviços, até 6 pets. Os preços seguem o tamanho. Os pets que você já conhece só aparecem pelo link de agendamento do próprio cliente.',
      },
      {
        q: 'Por que minha página não mostra os dias de funcionamento?',
        a: 'O horário normal ainda não foi definido. Abra [[more.rows.branch]] → [[hours.usual.title]]. Até lá, é possível agendar das 09:00 às 23:30.',
      },
      {
        q: 'Posso definir até quando dá para agendar, ou conferir cada agendamento antes?',
        a: 'Sim. Toque em [[bookingRules.title]] no mesmo cartão.',
      },
    ],
    searchWords: [
      'agendamento online',
      'agendar pela internet',
      'link de agendamento',
      'site de reservas',
      'marcação online',
      'instagram',
      'whatsapp',
      'cliente marcar sozinho',
      'agenda online',
      'reserva',
    ],
  },
  'booking-link-google': {
    title: 'Colocar seu link de reservas no Google',
    short:
      'Copie o link da sua página de reservas no Saloqo e cole no Perfil da Empresa no Google do seu salão, como link de agendamento ou de site. É grátis. O Saloqo não é ligado à reserva do próprio Google (Reserve with Google), então os clientes tocam no seu link e reservam na sua página do Saloqo.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branch]].',
      'Em [[booking.owner.title]], confira se [[booking.owner.switch]] está ligado.',
      'Toque em [[booking.owner.copy]].',
      'Abra o Perfil da Empresa no Google (pesquise o nome do seu salão no Google com a sua conta conectada, ou use o app do Perfil da Empresa no Google).',
      'Toque para editar o perfil e encontre o link de agendamento (horário marcado) ou o link do site.',
      'Cole ali o seu link do Saloqo e salve no Google.',
      'Pesquise seu salão no Google e toque no link para conferir se ele abre a sua página de reservas.',
    ],
    problems: [
      {
        q: 'Por que meus horários livres não aparecem dentro do Google?',
        a: 'O Saloqo não tem Reserve with Google. O Google mostra o seu link; o cliente toca nele e escolhe um horário na sua página de reservas do Saloqo.',
      },
      {
        q: 'Por que o link ainda não aparece no Google?',
        a: 'O Google pode levar um tempo para verificar e mostrar uma mudança no seu perfil.',
      },
    ],
    searchWords: [
      'google meu negocio',
      'perfil da empresa',
      'google maps',
      'botão agendar',
      'link no google',
      'reserve with google',
      'site do salão',
      'marcação',
      'agendamento',
    ],
  },
  'new-booking': {
    title: 'Fazer um agendamento',
    short:
      'Os agendamentos são feitos na Fila: toque em Novo, escolha Agendamento, depois o cliente, os serviços, a pessoa da equipe, o dia e o horário, e toque em Agendar.',
    steps: [
      'Abra [[tabs.queue]] e toque em [[queue.new]].',
      'Toque em [[queue.appointment]] no topo.',
      'Em [[sale.customer]], encontre o cliente ou adicione um novo.',
      'Em [[queue.services]], toque em um ou mais serviços. Eles ficam em grupos, e uma lista longa tem um campo de busca.',
      'Toque na pessoa da equipe, ou deixe em Qualquer.',
      'Escolha a [[queue.date]] e um [[queue.time]] livre.',
      'Se o cliente pagou antecipadamente, digite o valor em [[queue.deposit]] e escolha como foi pago.',
      'Toque em [[queue.book]]. Depois você pode mandar o horário para o cliente pelo WhatsApp.',
    ],
    problems: [
      {
        q: 'Por que não consigo tocar em Agendar?',
        a: 'Um agendamento precisa de pelo menos um serviço e de um horário livre. Se a pessoa da equipe estiver de licença, escolha outra.',
      },
      {
        q: 'Por que não há horários livres?',
        a: 'Não há horários livres nesse dia para esses serviços e essa pessoa. Tente outro dia ou outra pessoa da equipe.',
      },
      {
        q: 'Por que uma pessoa da equipe não consegue fazer agendamentos?',
        a: 'Os profissionais só agendam para si mesmos, e só quando o proprietário permite em Mais → [[more.rows.settings]] → [[more.rows.controls]].',
      },
      {
        q: 'Como agendo em um salão de pets?',
        a: 'Escolha o [[pets.parent]] e depois os pets que vêm, cada um com seus serviços. Vários pets entram em um agendamento.',
      },
      {
        q: 'Posso agendar para um grupo, ou a mesma visita a cada poucas semanas?',
        a: 'Sim. Toque em [[groups.title]] para vários convidados. Ligue [[repeat.title]] para repetir a mesma visita.',
      },
    ],
    searchWords: [
      'agendar',
      'marcar horario',
      'marcar cliente',
      'reservar',
      'horário marcado',
      'agenda',
      'marcação',
      'amanha',
      'compromisso',
      'reserva',
    ],
  },
  'walk-in': {
    title: 'Colocar um cliente sem agendamento na fila',
    short:
      'Quando um cliente chega sem agendamento, adicione-o como cliente sem agendamento: Fila → Novo → Adicionar à fila. Ele espera na fila até uma pessoa da equipe começar.',
    steps: [
      'Abra [[tabs.queue]] e toque em [[queue.new]].',
      'Deixe [[queue.walkIn]] escolhido no topo.',
      'Em [[sale.customer]], encontre o cliente ou digite um nome de cliente avulso.',
      'Toque nos serviços que ele quer (você também pode adicionar depois, na finalização). Eles ficam em grupos, e uma lista longa tem um campo de busca.',
      'Toque na pessoa da equipe que ele quer, ou deixe em Qualquer.',
      'Toque em [[queue.addToQueue]].',
    ],
    problems: [
      {
        q: 'Como vejo há quanto tempo as pessoas estão esperando?',
        a: 'O topo da [[tabs.queue]] mostra quantas pessoas estão esperando e a maior espera. Cada linha mostra o próprio tempo de espera.',
      },
      {
        q: 'Por que não consigo adicionar alguém com uma pessoa da equipe?',
        a: 'Essa pessoa está de licença agora. Escolha outra.',
      },
    ],
    searchWords: [
      'chegou sem marcar',
      'sem horario',
      'encaixe',
      'fila de espera',
      'cliente avulso',
      'por ordem de chegada',
      'espera',
      'walk in',
      'entrou na hora',
    ],
  },
  queue: {
    title: 'Usar a fila: começar, terminar, não compareceu',
    short:
      'Cada visita anda pela fila: Registrar chegada quando o cliente chega, Iniciar quando o serviço começa, Concluir para receber o pagamento. Um cliente que não vem é marcado como não compareceu.',
    steps: [
      'Abra [[tabs.queue]]. Use [[queue.days.today]], [[queue.days.tomorrow]] ou [[queue.days.week]] para escolher o dia.',
      'Quando um cliente agendado chegar, toque em [[queue.actions.checkIn]] na linha dele.',
      'Quando o serviço começar, toque em [[queue.actions.start]].',
      'Quando terminar, toque em [[queue.actions.complete]]. A finalização abre com os serviços e o cliente já preenchidos, nos preços que o agendamento mostrava.',
      'Se um cliente agendado não vier, toque no botão … na linha dele e depois em [[queue.actions.noShow]].',
      'Para cancelar um agendamento, toque no botão …, depois em [[queue.actions.cancel]], escreva um motivo e toque em [[queue.confirmCancel]].',
    ],
    problems: [
      {
        q: 'Marquei não compareceu por engano. Como desfaço?',
        a: 'No mesmo dia, toque no botão … na linha e toque em [[queue.actions.undoNoShow]]. Mais tarde, só o dono e os gerentes podem fazer isso, na página do cliente ou no calendário, com um motivo. A visita fica então em [[notClosed.heading]].',
      },
      {
        q: 'Toquei em [[queue.actions.start]] por engano. E agora?',
        a: 'O proprietário ou um gerente toca no botão … dessa visita. [[queue.actions.putBack]] deixa a visita como estava antes. [[queue.actions.cancelVisit]] cancela com um motivo, e não dá para desfazer. Uma visita com pagamento antecipado: primeiro desfaça o início e depois cancele. Depois que a conta é criada, só é possível reembolsar.',
      },
      {
        q: 'Por que não consigo marcar não compareceu ou cancelar?',
        a: 'Só o proprietário, os gerentes e a recepção podem marcar não compareceu ou cancelar um agendamento.',
      },
      {
        q: 'Por que um preço na finalização é diferente da minha tabela?',
        a: 'Um serviço agendado mantém o preço que tinha quando foi agendado, mesmo que o preço tenha mudado depois. Serviços adicionados na finalização custam o preço de hoje.',
      },
      {
        q: 'Por que não vejo Concluir?',
        a: 'Concluir abre a finalização, então só aparece para quem pode receber pagamento. Os profissionais só recebem pagamento quando o proprietário permite em Mais → [[more.rows.settings]] → [[more.rows.controls]].',
      },
      {
        q: 'O que são [[pets.steps.ready]] e [[pets.steps.pickedUp]]?',
        a: 'Em um salão de pets eles vêm depois de iniciar: primeiro o pet fica pronto e você pode avisar o tutor, depois ele vai para casa.',
      },
      {
        q: 'Uma visita voltou sozinha depois que toquei em [[queue.actions.start]]. Por quê?',
        a: 'A mudança aparece na hora, mas não pôde ser salva, por exemplo sem internet. A mensagem diz o motivo. Toque no botão de novo.',
      },
      {
        q: 'Por que alguns agendamentos mostram [[requests.badge]]?',
        a: 'O dono ligou [[bookingRules.approve]]. Toque em [[requests.confirm]] ou [[requests.decline]] antes do horário mostrado.',
      },
      {
        q: 'Como vejo todos no calendário?',
        a: 'Na fila, toque em [[queue.view.calendar]]. No celular aparece uma pessoa por vez: toque em um nome ou deslize. O número ao lado do nome são os agendamentos dela naquele dia, e quem tem agendamentos vem primeiro. Uma seta redonda na borda mostra que há mais nomes. As setas ao lado da data mudam o dia e mantêm a pessoa.',
      },
      {
        q: 'O que é [[notClosed.heading]]?',
        a: 'São visitas de dias anteriores que ninguém concluiu. Para um agendamento, toque em [[notClosed.bill]], [[queue.actions.noShow]] ou [[queue.actions.cancel]]. Para quem chegou sem agendar, toque em [[notClosed.bill]] ou [[notClosed.left]]. A conta leva a data de hoje e mostra também o dia da visita. O dono e os gerentes também podem tocar em [[notClosed.noBill]] e escrever um motivo, exceto se a visita tiver um depósito. Ela conta no dia da visita e não é uma venda. O cliente pagou? Então faça sempre a conta, ou o dinheiro vai faltar nas suas vendas e no caixa. O relatório mensal mostra ao dono quantas visitas foram concluídas sem conta, e o histórico mostra cada motivo. O Saloqo nunca encerra uma visita nem conta uma falta sozinho.',
      },
      {
        q: 'Meu salão precisa cancelar. O cliente recebe o pagamento antecipado de volta?',
        a: 'Sim, sempre por inteiro. Toque no botão … da visita, toque em [[queue.actions.cancel]] e escolha [[queue.whoCancels.salon]]. Depois devolva o dinheiro da forma como foi pago. Se já tinha passado o prazo para cancelar de graça, o proprietário recebe um alerta. Se o cliente cancelar, valem as suas horas de cancelamento grátis nas configurações da filial. Sugerimos 24 horas.',
      },
    ],
    searchWords: [
      'calendário',
      'outro profissional no calendário',
      'não encerradas',
      'agendamento antigo ainda aberto',
      'iniciei por engano',
      'faltou',
      'cliente nao veio',
      'nao compareceu',
      'falta',
      'cancelar agendamento',
      'desmarcar',
      'check in',
      'chegada',
      'atendimento',
      'concluir serviço',
      'o salão cancela',
      'devolver o pagamento antecipado',
      'devolver o sinal',
    ],
  },
  'online-booking-alerts': {
    title: 'Quem recebe os alertas de reservas online',
    short:
      'Quando um cliente reserva, muda ou cancela na sua página de reservas, os gerentes e a recepção da filial recebem um alerta, e também a pessoa da equipe que foi reservada. O proprietário recebe todos os alertas de agendamento, também dos feitos no app. Cada pessoa recebe um alerta, e nenhum pelo que ela mesma fez.',
    steps: [
      'Confira se todos que devem receber alertas têm o próprio login nessa filial.',
      'Para receber os alertas também neste aparelho, toque em [[webPush.card.turnOn]] no cartão [[webPush.card.title]] em [[tabs.home]].',
      'Ou abra [[tabs.more]] → [[more.yourAccount]], toque em [[webPush.title]] e ative os alertas.',
      'Toque no sino em [[tabs.home]] para ver os alertas que você já tem.',
    ],
    problems: [
      {
        q: 'Como desligo só o som?',
        a: 'No iPhone: Ajustes → Notificações → Saloqo e desative Sons. No Android: toque e segure um alerta do Saloqo e escolha Silencioso, ou abra Chrome → Configurações → Notificações → saloqo.com. O sino continua mostrando todos os alertas.',
      },
      {
        q: 'Quanto tempo um alerta fica, e por que recebi dois?',
        a: 'Um alerta de agendamento fica no sino por 30 dias, mesmo depois da visita. “[[notifications.moved]]” ou “[[status.cancelled]]” mostra o que aconteceu com o agendamento. Se um celular mostra cada alerta duas vezes, os alertas estão ativados em dois navegadores: desative em um deles.',
      },
      {
        q: 'Por que meu celular não mostrou o alerta?',
        a: 'Ative os alertas nesse aparelho em Mais → [[more.yourAccount]] → [[webPush.title]]. No iPhone, os alertas funcionam depois que o Saloqo está na tela de início.',
      },
      {
        q: 'Quem fica sabendo dos agendamentos feitos no app?',
        a: 'A pessoa da equipe que foi agendada e o proprietário. Um cliente que chega sem agendamento não gera alerta para o proprietário.',
      },
    ],
    searchWords: [
      'notificação',
      'notificacoes',
      'aviso',
      'alerta',
      'nova reserva',
      'sininho',
      'push',
      'receber aviso',
      'agendamento online',
    ],
  },
  'booking-notes': {
    title: 'Observações do agendamento',
    short:
      'Um agendamento pode ter uma observação curta: você digita ao fazer o agendamento, e os clientes podem deixar uma na sua página de reservas. O proprietário também pode adicionar uma nota de lembrete no fim de cada mensagem de agendamento.',
    steps: [
      'Ao fazer um agendamento ou adicionar um cliente sem agendamento, digite a observação em [[queue.notes]] antes de tocar em [[queue.book]].',
      'Os clientes que reservam online podem escrever um [[booking.fields.notes]] (até 300 letras).',
      'Para ler uma observação em um tablet ou computador, abra [[tabs.queue]] e toque na visita: a observação aparece em [[queue.notes]].',
      'Para uma nota no fim de cada mensagem de agendamento (por exemplo, onde estacionar), o proprietário abre [[tabs.more]] → [[more.rows.settings]] → [[more.rows.branch]], digita em [[branch.fields.reminderNote]] e toca em [[common.save]].',
    ],
    problems: [
      {
        q: 'Onde está a observação do cliente?',
        a: 'Ela fica guardada com o agendamento. Abra [[tabs.queue]] em um tablet ou computador e toque na visita para ler.',
      },
      {
        q: 'Por que não consigo mudar a nota do lembrete?',
        a: 'Só o proprietário muda Configurações da filial.',
      },
    ],
    searchWords: [
      'recado',
      'nota',
      'observacao',
      'comentario',
      'mensagem do cliente',
      'lembrete',
      'estacionamento',
      'pedido especial',
    ],
  },
  'home-service-setup': {
    title: 'Configurar o atendimento em domicílio: áreas e taxa',
    short:
      'Ative o atendimento em domicílio, coloque o marcador do salão no mapa, adicione as áreas aonde você vai com a taxa de deslocamento e escolha quais serviços faz em domicílio. Assim os clientes podem marcar uma visita em casa.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.homeService]].',
      'Ative [[homeVisits.setup.on]].',
      'Em [[homeVisits.setup.place]], toque no mapa onde fica o salão e depois em [[common.save]].',
      'Toque em [[homeVisits.areas.add]]. Dê um nome, escolha [[homeVisits.areas.radius]] ou [[homeVisits.areas.drawn]] e digite a taxa: fixa ou por distância.',
      'Se quiser, digite o [[homeVisits.areas.minOrder]] dessa área.',
      'Toque em [[homeVisits.setup.servicesRow]] e coloque cada serviço feito em casa em [[homeVisits.places.home]] ou [[homeVisits.places.both]]. Ele pode ter um preço próprio em domicílio.',
      'Defina os minutos normais de deslocamento, o imposto sobre a taxa e se os profissionais podem receber, e toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'Como a distância é medida?',
        a: 'Em linha reta, do marcador do salão ao do cliente, não pelas ruas.',
      },
      {
        q: 'Duas áreas se cruzam. Qual taxa vale?',
        a: 'A menor.',
      },
      {
        q: 'Por que os clientes não conseguem marcar em domicílio online?',
        a: 'A página precisa de quatro coisas: o atendimento em domicílio ativado, o marcador do salão, pelo menos uma área e pelo menos um serviço em domicílio. A tela mostra o que falta.',
      },
      {
        q: 'Um salão de pets pode usar o atendimento em domicílio?',
        a: 'Sim, com uma van de banho e tosa ou de carro. Uma visita pode ser para vários pets de uma família, e uma pessoa atende todos.',
      },
    ],
    searchWords: [
      'atendimento em domicilio',
      'salao movel',
      'taxa de deslocamento',
      'area de atendimento',
      'visita em domicilio',
      'cobrar por km',
      'ir na casa do cliente',
      'configurar domicilio',
    ],
  },
  'home-booking': {
    title: 'Marcar uma visita na casa do cliente',
    short:
      'Faça o agendamento como sempre e escolha Em domicílio. A taxa de deslocamento é calculada pelo marcador do cliente no mapa, ou você digita. Ela tem uma linha própria na conta.',
    steps: [
      'Abra [[tabs.queue]], toque em [[queue.new]] e depois em [[queue.appointment]].',
      'Escolha [[homeVisits.places.home]] no alto. Só aparecem os serviços feitos em casa, com o preço em domicílio.',
      'Escolha o cliente. Toque em um endereço salvo, ou preencha um novo e coloque o marcador no mapa.',
      'Veja a taxa de deslocamento. Para usar outro valor, ative [[homeVisits.quote.typeFee]].',
      'Confira os minutos de deslocamento e escolha os serviços, a pessoa, o dia e um horário livre.',
      'Toque em [[queue.book]].',
    ],
    problems: [
      {
        q: 'O endereço está fora das nossas áreas. Posso marcar mesmo assim?',
        a: 'Sim, a recepção pode: digite a taxa. Os profissionais e os clientes online não podem.',
      },
      {
        q: 'A taxa de deslocamento muda depois?',
        a: 'Não, fica como foi marcada. Só é calculada de novo se a recepção mudar o endereço antes de o profissional chegar.',
      },
      {
        q: 'O cliente pode marcar sozinho uma visita em domicílio?',
        a: 'Sim, na sua página de agendamento, dentro das suas áreas. Ela é confirmada na hora.',
      },
    ],
    searchWords: [
      'marcar em domicilio',
      'visita em casa',
      'endereco do cliente',
      'mudar endereco',
      'horario em casa',
      'agendamento em domicilio',
    ],
  },
  'home-visits': {
    title: 'Suas visitas em domicílio: rota, A caminho, pagamento',
    short:
      'Visitas em domicílio mostra as visitas do dia em ordem, com o endereço e a observação. Abra a rota, avise o cliente que você está a caminho e marque a chegada e o fim.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.homeVisits]].',
      'Leia o endereço e a observação. Toque em [[homeVisits.directions.google]] ou [[homeVisits.directions.apple]] para ver a rota.',
      'Ao sair, toque em [[homeVisits.steps.on_my_way]]. Depois você pode enviar a mensagem pronta pelo WhatsApp.',
      'Na porta, toque em [[homeVisits.steps.arrived]].',
      'Se você pode receber, toque em [[homeVisits.steps.pay]]. A taxa de deslocamento já está na conta.',
      'Se não, toque em [[homeVisits.steps.done]] ao terminar, e a recepção registra o pagamento.',
    ],
    problems: [
      {
        q: 'Por que não aparece a mensagem depois de “A caminho”?',
        a: 'A mensagem precisa do número do cliente. O dono permite vê-lo em [[tabs.more]] → [[more.rows.settings]] → [[more.rows.controls]].',
      },
      {
        q: 'Por que não vejo Receber pagamento?',
        a: 'O proprietário decide em Mais → [[more.rows.settings]] → [[more.rows.homeService]]. Só funciona nas suas próprias visitas.',
      },
      {
        q: 'Por que o endereço sumiu?',
        a: 'Os profissionais veem só os endereços das próprias visitas, por 30 dias. Uma visita cancelada não mostra nenhum.',
      },
      {
        q: 'O Saloqo envia a mensagem por mim?',
        a: 'Não. Ele abre o WhatsApp com o texto pronto, e você envia.',
      },
    ],
    searchWords: [
      'a caminho',
      'rota ate o cliente',
      'cheguei',
      'visitas de hoje',
      'receber em domicilio',
      'localizacao do cliente',
      'google maps',
    ],
  },
};
