/** Portuguese text of the "petCare" help articles (Release 6B): the English articles in ../petCare.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_PET_CARE: HelpTexts = {
  'bather-groomer': {
    title: 'Banhista e tosador: duas pessoas para um pet',
    short:
      'Uma pessoa pode dar o banho e outra fazer a tosa. Cada uma tem a sua parte do tempo no calendário e a sua parte da comissão. O cliente continua vendo um só horário e um só preço.',
    steps: [
      'O proprietário abre [[tabs.more]] → [[more.rows.services]], toca no serviço, liga [[pets.pair.title]] e digita a parte do banho no tempo e no preço. Um exemplo mostra quanto cada um recebe.',
      'Em um novo agendamento, escolha quem faz cada parte, ou toque em [[pets.pair.one]]. Se não escolher ninguém, o Saloqo pega duas pessoas livres e mostra os nomes junto do horário.',
      'No dia, quem dá o banho toca em [[pets.steps.startBath]] e depois em [[pets.steps.bathFinished]], e quem faz a tosa toca em [[pets.steps.startGroom]]. Cada toque salva quem e quando.',
      'Na finalização, confira os dois nomes. Se ninguém foi escolhido para a tosa, escolha a pessoa em [[pets.sale.whoGroomed]]; sem isso a venda não pode ser salva.',
      'Se houver gorjeta, escolha para quem é: quem fez a tosa, quem deu o banho, ou [[pets.tip.split]].',
    ],
    problems: [
      {
        q: 'Como a comissão é dividida?',
        a: 'Pela parte do banho no preço. Em um serviço de 200 com 40% para o banho, a comissão de quem dá o banho é calculada sobre 80 e a de quem faz a tosa sobre 120, cada uma com a sua porcentagem.',
      },
      {
        q: 'Posso mudar a divisão em uma só venda?',
        a: 'Um gerente ou o proprietário pode, na finalização. O serviço continua como está.',
      },
      {
        q: 'Dá para mudar a gorjeta depois da venda?',
        a: 'Sim, um gerente ou o proprietário: abra a venda e toque em [[pets.tip.change]]. Não depois de devolvida ou paga.',
      },
      {
        q: 'Outra pessoa pode fazer a tosa depois que o banho começou?',
        a: 'Sim, enquanto a tosa não tiver começado. Um gerente ou o proprietário toca no botão … do pet, depois em [[pets.pair.change]], e escolhe a pessoa. O banho continua com quem o fez, e a mudança fica no histórico.',
      },
      {
        q: 'E se o banho atrasar?',
        a: 'A fila e o início avisam quando o próximo horário vai ter que esperar. Nada é movido sozinho.',
      },
      {
        q: 'Duas pessoas vão à casa do cliente?',
        a: 'Não. Na visita em domicílio uma pessoa faz tudo.',
      },
    ],
    searchWords: [
      'banhista',
      'quem deu o banho',
      'duas pessoas um cachorro',
      'dividir comissao',
      'banho e tosa',
      'iniciar banho',
      'banho terminado',
      'dividir gorjeta',
    ],
  },
  'pet-report-card': {
    title: 'Escreva um boletim da visita para o tutor',
    short:
      'Quando o pet está pronto, você pode escrever um recado curto e sugerir a próxima data. O tutor recebe um link privado na mensagem do WhatsApp. É opcional.',
    steps: [
      'Abra [[tabs.queue]] e toque em [[pets.steps.ready]] no pet.',
      'Escreva o recado em [[pets.card.note]]. Confira a data em [[pets.card.next]], ou tire a data.',
      'Toque em [[pets.card.save]]. Se houver vários pets de uma família, cada um tem o seu boletim.',
      'Envie a mensagem de aviso pelo WhatsApp. O link vai nela, e quem envia é você.',
      'Para mudar depois, toque no botão … do pet e escolha [[pets.card.button]].',
    ],
    problems: [
      {
        q: 'O que o tutor vê?',
        a: 'O nome do pet, o seu salão, o recado, a próxima data e um botão para marcar de novo. Nem telefone, nem preço, nem sobrenome, e nunca as notas ou avisos da sua equipe.',
      },
      {
        q: 'Por quanto tempo o link funciona?',
        a: '30 dias. Salvar o boletim de novo dá mais 30 dias.',
      },
      {
        q: 'A próxima data marca um horário?',
        a: 'Não. É só uma sugestão. O tutor marca na sua página de agendamento, ou você marca.',
      },
      {
        q: 'Posso colocar uma foto?',
        a: 'Ainda não. Por enquanto o boletim é um recado e uma data.',
      },
    ],
    searchWords: [
      'boletim da visita',
      'recado para o dono do cachorro',
      'relatorio do banho',
      'data da proxima visita',
      'link do boletim',
      'como foi meu cachorro',
    ],
  },
  'pets-due': {
    title: 'Pets para voltar: lembre os tutores de voltar',
    short:
      'Esta lista mostra os pets que já passaram do tempo normal desde a última visita e não têm horário marcado. Você envia cada lembrete pelo seu próprio WhatsApp.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.petsDue]], ou toque nele no início.',
      'Toque em [[pets.due.send]]. O WhatsApp abre com uma só mensagem para todos os pets daquela pessoa, no idioma dela. Quem envia é você.',
      'Eles ficam como lembrados, com o seu nome e o dia, e saem da lista por duas semanas. [[pets.rebook.undo]] desfaz. Se você ligou, toque em [[pets.rebook.mark]].',
      'Se alguém não quer lembretes, abra a página da pessoa e ligue [[pets.rebook.no]].',
      'O proprietário define o tempo normal em [[more.rows.petSettings]], em [[pets.rebook.usual]]. Um pet pode ter o seu próprio tempo nos dados dele.',
    ],
    problems: [
      {
        q: 'O Saloqo envia algo sozinho?',
        a: 'Não. Toda segunda de manhã os gerentes recebem um aviso no app com quantos pets estão para voltar. Você envia cada mensagem.',
      },
      {
        q: 'Por que um pet não está na lista?',
        a: 'Ele tem horário marcado, foi lembrado nas últimas duas semanas, o tempo dele é 0, está marcado como [[pets.gone.button]], ou o tutor tem [[pets.rebook.no]] ligado.',
      },
      {
        q: 'Quais unidades eu vejo?',
        a: 'O gerente e a recepção veem a própria unidade. O proprietário vê todas e pode escolher uma.',
      },
      {
        q: 'As mensagens dos horários continuam com [[pets.rebook.no]]?',
        a: 'Sim. Só estes lembretes param.',
      },
    ],
    searchWords: [
      'pets para voltar',
      'marcar de novo',
      'lembrete de retorno',
      'proxima tosa',
      'trazer o cliente de volta',
      'sem lembretes',
      'nao quer mensagens',
      'lembrar proxima visita',
    ],
  },
  'grooming-van': {
    title: 'Van de banho e tosa: visite os pets em casa',
    short:
      'Um salão de pets também pode usar o atendimento em domicílio. Uma visita pode ser para vários pets de uma família: uma pessoa atende um depois do outro e o deslocamento é cobrado uma vez.',
    steps: [
      'O proprietário liga em [[tabs.more]] → [[more.rows.settings]] → [[more.rows.homeService]] e adiciona as áreas aonde vocês vão.',
      'Em cada serviço de pets, escolha onde ele é feito. Cada porte pode ter o seu [[pets.prices.homePrice]] e os seus [[pets.prices.homeMinutes]].',
      'Em um novo agendamento escolha [[homeVisits.places.home]], depois os pets, o endereço, o dia e um horário livre. Os clientes podem fazer o mesmo na sua página de agendamento.',
      'Quem dirige abre [[more.rows.homeVisits]]. [[homeVisits.steps.on_my_way]], [[homeVisits.steps.arrived]] e [[homeVisits.steps.done]] valem para todos os pets da visita.',
      'Para enviar outra pessoa, toque em [[pets.van.change]] antes de a visita começar.',
    ],
    problems: [
      {
        q: 'Duas pessoas podem ir na van?',
        a: 'A visita é planejada para uma pessoa. [[pets.pair.title]] funciona só no salão.',
      },
      {
        q: 'Um porte não tem preço em casa. O que é cobrado?',
        a: 'O preço desse porte no salão. Se o porte não tem nenhum preço, o preço do serviço em casa.',
      },
      {
        q: 'Posso mudar o horário de um só pet da visita?',
        a: 'Não, os pets de uma visita mudam juntos, com uma viagem e um só deslocamento.',
      },
      {
        q: 'Está em todos os planos?',
        a: 'O atendimento em domicílio faz parte do Advanced e do Team.',
      },
    ],
    searchWords: [
      'van de banho e tosa',
      'banho e tosa movel',
      'tosa em casa',
      'dar banho em casa',
      'trocar motorista',
      'varios pets em casa',
      'pet movel',
    ],
  },
  'pet-report': {
    title: 'O relatório de pets: visitas, portes e pets que voltaram',
    short:
      'Um mês do seu salão de pets: visitas por tipo e porte, quantos pets voltaram, quantos vieram após um lembrete e quantas vacinas vencem.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.reports]] e toque em [[reports.types.pets]] no topo.',
      'Escolha o mês. Uma visita é um pet em um dia, com horário marcado ou vendido no balcão.',
      '[[reports.pets.cameBack]] conta os pets que já tinham vindo antes. [[reports.pets.afterReminder]] conta os que vieram em até 30 dias após um lembrete.',
      'Imprima, compartilhe um PDF ou toque em [[reports.csv]] para uma planilha.',
    ],
    problems: [
      { q: 'Por que vejo um cadeado?', a: 'O relatório de pets faz parte do Advanced e do Team.' },
      {
        q: 'O que significa [[reports.pets.noSize]]?',
        a: 'O porte desses pets não foi salvo, então as visitas são contadas ali.',
      },
      { q: '[[reports.pets.due]] é do mês que escolhi?', a: 'Não. É a lista de hoje.' },
    ],
    searchWords: [
      'relatorio de pets',
      'quantos cachorros',
      'visitas por porte',
      'pets que voltaram',
      'estatisticas de pets',
      'relatorio banho e tosa',
    ],
  },
};
