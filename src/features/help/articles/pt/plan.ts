/** Portuguese (Brazil) text of the "plan" help articles (Help A to Z, Part 3): the English articles in ../plan.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_PLAN: HelpTexts = {
  'plan-billing': {
    title: 'Seu plano e como pagar',
    short:
      'O proprietário vê o plano, paga e baixa as faturas em Mais → Configurações → Plano e cobrança. Cada filial tem um preço mensal que cobre um número de pessoas que entram no app. Ele não se renova sozinho: o proprietário recebe um lembrete 14 dias antes do fim, 3 dias antes e no último dia.',
    steps: [
      'No site (www.saloqo.com), abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.plan]].',
      'Confira seu plano e até quando ele vale, em [[plan.name]].',
      'Escolha seu plano e 3, 6 ou 12 meses.',
      'Para pagar com cartão, toque em [[plan.card.action]]. O plano é ativado assim que o pagamento passa.',
      'Para pagar por transferência bancária, envie o dinheiro com o código do seu salão como referência e toque em [[plan.requestAction]]. O plano é ativado quando o pagamento chega.',
      'Baixe a fatura de cada pagamento em [[plan.invoices.title]] → [[plan.invoices.download]].',
    ],
    problems: [
      {
        q: 'Meu plano se renova sozinho?',
        a: 'Não. O proprietário recebe um lembrete 14 dias antes do fim, 3 dias antes e no último dia, no Início e com um alerta. Para continuar, escolha um plano de novo em [[more.rows.plan]]. Se pagar antes, você não perde nenhum dia.',
      },
      {
        q: 'Posso escolher um plano durante o período grátis?',
        a: 'Sim, quando quiser. Você não perde nenhum dia grátis: o tempo pago começa no dia seguinte ao fim do período grátis.',
      },
      {
        q: 'Por que não consigo tocar nos botões de pagamento?',
        a: 'Confirme primeiro seu endereço de e-mail: abra o link que enviamos. Se você já pediu um plano, não há nada para enviar de novo; ele é ativado quando o pagamento chega.',
      },
      {
        q: 'A equipe que nunca entra no app conta?',
        a: 'Não. Só contam as pessoas com login. A equipe sem login não paga nada.',
      },
    ],
    searchWords: [
      'renovo plano',
      'renovar plano',
      'assinatura do app',
      'mensalidade',
      'pagar',
      'preço',
      'quanto custa',
      'fatura',
      'cobrança',
      'renovar',
      'pagamento',
      'valor do plano',
    ],
  },
  'plan-inactive': {
    title: 'O app diz que o plano não está ativo',
    short:
      'Quando o período grátis termina ou o plano não está pago, nada novo pode ser salvo. Tudo o que já foi salvo continua e ainda pode ser visto. Só o proprietário pode ativar o plano.',
    steps: [
      'Se você não é o proprietário, peça a ele para ativar o plano.',
      'Proprietário: abra www.saloqo.com e depois [[tabs.more]] → [[more.rows.settings]] → [[more.rows.plan]].',
      'Escolha um plano e quantos meses, e pague com cartão ou por transferência bancária.',
      'Se você já pagou e ainda não está ativo, abra [[tabs.more]] → [[more.yourAccount]] → [[support.title]] e escreva para nós.',
    ],
    problems: [
      {
        q: 'Meus dados sumiram?',
        a: 'Não. Tudo o que você salvou continua, e você ainda pode ver. Só o trabalho novo não pode ser salvo até o plano ser ativado.',
      },
      {
        q: 'Aparece [[plan.grace.line]]',
        a: 'Um pagamento com cartão foi contestado no banco. O salão continua aberto até essa data. O proprietário pode pagar de novo em [[more.rows.plan]].',
      },
    ],
    searchWords: [
      'nao consigo salvar',
      'bloqueado',
      'vencido',
      'expirou',
      'teste acabou',
      'periodo gratis acabou',
      'inativo',
      'assinatura vencida',
      'plano expirado',
    ],
  },
  'sign-in-problems': {
    title: 'Não consigo entrar / esqueci minha senha',
    short:
      'Os proprietários entram com o e-mail e podem redefinir a senha por e-mail. A equipe entra com o código do salão e o nome de usuário; o proprietário ou um gerente define uma nova senha para ela.',
    steps: [
      'Proprietário: na página de entrada, toque em [[auth.signIn.owner]] e depois em [[auth.signIn.forgot]].',
      'Digite seu e-mail e toque em [[auth.forgot.send]].',
      'Digite o [[auth.fields.code]], sua [[auth.fields.newPassword]] duas vezes e toque em [[auth.forgot.reset]].',
      'Equipe: toque em [[auth.signIn.staff]] e digite o [[auth.fields.salonCode]], o [[auth.fields.username]] e a [[auth.fields.password]].',
      'Equipe que esqueceu a senha: peça ao proprietário ou ao seu gerente para definir uma nova.',
      'Já entrou? Mude sua própria senha em [[tabs.more]] → [[more.yourAccount]] → seu nome → [[profile.password]].',
    ],
    problems: [
      {
        q: 'Aparece [[errors.wrong_password]]',
        a: 'Confira se você escolheu certo entre [[auth.signIn.owner]] e [[auth.signIn.staff]]. A equipe também precisa do código do salão certo.',
      },
      {
        q: 'Aparece [[errors.disabled]]',
        a: 'O proprietário desligou seu login ou tirou você da equipe. Fale com o proprietário.',
      },
      {
        q: 'Aparece [[errors.unknown_salon]]',
        a: 'Confira o código do salão com o proprietário. Ele pode ter mudado o código; seu nome de usuário e sua senha continuam os mesmos.',
      },
    ],
    searchWords: [
      'login',
      'logar',
      'esqueci a senha',
      'redefinir senha',
      'recuperar senha',
      'bloqueado',
      'codigo do salao',
      'nao consigo entrar',
      'senha errada',
      'acesso',
    ],
  },
  'delete-account': {
    title: 'Excluir seu salão ou sua conta',
    short:
      'Só o proprietário pode excluir a conta. Isso fecha o salão: todos os logins param de funcionar, inclusive os da sua equipe. Os registros que a lei tributária exige são guardados por pelo menos cinco anos.',
    steps: [
      'Abra [[tabs.more]] → [[more.yourAccount]].',
      'Em [[more.account]], toque em [[account.delete.row]].',
      'Leia o que acontece. Para guardar uma cópia dos seus dados, toque primeiro em [[account.delete.backupFirst]].',
      'Digite [[account.delete.word]] na caixa.',
      'Toque em [[account.delete.action]].',
    ],
    problems: [
      {
        q: 'Por que não vejo Excluir minha conta?',
        a: 'Só o proprietário pode excluir a conta. Para impedir que uma pessoa da equipe entre, veja "Uma pessoa sai da equipe".',
      },
      {
        q: 'Posso abrir o salão de novo depois?',
        a: 'Não. Depois que o proprietário exclui a conta, o salão não pode ser reaberto.',
      },
    ],
    searchWords: [
      'fechar conta',
      'apagar salão',
      'remover conta',
      'cancelar',
      'encerrar',
      'fechar empresa',
      'apagar dados',
      'deletar conta',
      'eliminar conta',
    ],
  },
  help: {
    title: 'Ajuda: o botão "?", pesquisar na ajuda e falar com a equipe',
    short:
      'Toda tela tem um "?" com ajuda para aquela tela. Você pode pesquisar toda a ajuda e, se ainda tiver dúvidas, escrever para a equipe do Saloqo em Ajuda e suporte.',
    steps: [
      'Toque no "?" no topo da tela. Você vê primeiro a ajuda [[help.forThisScreen]].',
      'Para encontrar outra coisa, digite em [[help.search]].',
      'Em um artigo, toque em [[help.takeMeThere]] para abrir a tela certa. Se aparecer [[help.inYourSalon]], ele mostra o que ainda falta configurar no seu salão; [[help.checkFix]] abre isso.',
      'Ainda com dúvidas? Toque em [[help.askTeam]], ou abra [[tabs.more]] → [[more.yourAccount]] → [[support.title]].',
      'Digite sua pergunta em [[support.message]] e toque em [[support.send]]. Nosso assistente responde na hora, e uma pessoa da equipe entra quando é preciso.',
      'Você também pode tocar em [[support.whatsapp]].',
    ],
    problems: [
      {
        q: 'Onde vejo a resposta?',
        a: 'Em Mais → [[more.yourAccount]] → [[support.title]]. Você também recebe uma notificação a cada resposta.',
      },
      {
        q: 'Aparece que a conversa foi encerrada',
        a: 'Escreva de novo e ela abre outra vez.',
      },
    ],
    searchWords: [
      'suporte',
      'contato',
      'duvida',
      'pergunta',
      'problema',
      'chat',
      'whatsapp',
      'atendimento',
      'falar com alguem',
      'socorro',
    ],
  },
  'plans-prices': {
    title: 'Starter, Advanced e Team: planos e preços',
    short:
      'Há três planos. Cada filial paga conforme quantas pessoas entram nela. Plano e cobrança mostra o preço do seu salão antes de você pagar.',
    steps: [
      'No site (www.saloqo.com), abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.plan]].',
      'Escolha 3, 6 ou 12 meses no topo. Os preços mudam junto.',
      'O Starter cobre até 5 pessoas que entram no app em uma filial, e cada pessoa a mais soma um preço pequeno. O Advanced é para filiais com até 5 pessoas.',
      'Team é para uma filial com 6 a 10 pessoas. Cada pessoa acima de 10 soma um preço pequeno.',
      'Toque em um plano para ver quanto paga agora e até que dia ele vale.',
    ],
    problems: [
      {
        q: 'Os impostos estão incluídos?',
        a: 'Não. [[plan.taxLine]] No cartão, o imposto aparece antes do pagamento.',
      },
      {
        q: 'Tenho duas filiais de tamanhos diferentes. Quanto pago?',
        a: 'Todas as filiais ficam em um só plano e cada uma paga pelas suas pessoas. No Starter, uma filial paga um preço pequeno por pessoa acima de 5. No Team, uma filial menor, com até 5 pessoas, paga o preço do Advanced.',
      },
      {
        q: 'Eu já pagava antes destes planos. Meu preço muda?',
        a: 'Não. Você mantém o preço anterior e todos os recursos enquanto renovar em até 30 dias após cada data de término. Também pode escolher um plano novo.',
      },
    ],
    searchWords: ['quanto custa', 'preço', 'planos', 'mensalidade', 'valor', 'qual plano', 'custo'],
  },
  'billing-periods': {
    title: 'Pagar 3, 6 ou 12 meses',
    short:
      'Você paga adiantado 3, 6 ou 12 meses. 6 meses custam 10% menos e 12 meses 20% menos. Nada se renova sozinho.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.plan]].',
      'Escolha [[plan.length.3]], 6 ou 12 meses.',
      'Confira o total e a data de término.',
      'Pague com [[plan.card.action]], ou faça uma transferência e toque em [[plan.requestAction]].',
    ],
    problems: [
      {
        q: 'Posso pagar um mês só?',
        a: 'Não. O menor período é de 3 meses. O preço aparece por mês para você comparar.',
      },
      {
        q: 'Vão cobrar meu cartão de novo?',
        a: 'Não. Não há renovação automática. O app avisa antes da data de término e você escolhe de novo.',
      },
      {
        q: 'E se eu renovar antes?',
        a: 'O novo tempo entra depois dos seus dias pagos; você não perde nada.',
      },
    ],
    searchWords: [
      'período de cobrança',
      'pagar só um mês',
      'pagar por um mês',
      'trimestral',
      'anual',
      'um mês',
      'renovação automática',
      'desconto',
      'renovar',
    ],
  },
  'starter-includes': {
    title: 'O que o plano Starter inclui',
    short:
      'O Starter cuida do dia: fila, agendamentos, vendas, fechamento, clientes, serviços e comissão. Salários, estoque, pacotes e relatórios completos estão no Advanced e no Team.',
    steps: [
      'No Starter: fila e clientes sem hora, agendamentos e sua página de agendamento on-line.',
      'Venda rápida com recibos, despesas, fechamento diário e relatório de impostos.',
      'Clientes, serviços e uma lista simples de produtos com nome e preço.',
      'Comissão de cada pessoa por dia e mês, escala da equipe e [[myPay.title]].',
      'No Advanced e no Team: salários, ponto e folgas, estoque e contas de fornecedores, pacotes, assinaturas, fidelidade, cartões-presente, atendimento em domicílio, preço por profissional, lista de espera, agendamentos em grupo, tempo livre dentro de um serviço, relatório de pets, lembretes de licenças, registro de limpeza, contabilidade, relatórios completos e acesso de contador.',
      'Uma tela fora do seu plano mostra [[plan.locked.title]] e [[plan.locked.action]].',
    ],
    problems: [
      {
        q: 'Mudei para o Starter. Onde estão meus registros antigos?',
        a: 'Tudo o que foi salvo fica e pode ser lido. Os clientes podem usar os pacotes e cartões-presente que compraram, e você pode reembolsar.',
      },
      {
        q: 'Posso vender produtos no Starter?',
        a: 'Sim. Adicione o nome e o preço na lista de produtos e venda na Venda rápida. O estoque não é contado.',
      },
    ],
    searchWords: [
      'parte do advanced',
      'recurso bloqueado',
      'bloqueado',
      'comparar planos',
      'plano básico',
      'limites do starter',
    ],
  },
  'upgrade-plan': {
    title: 'Mudar para um plano superior ou inferior',
    short:
      'A mudança para cima começa hoje e os dias não usados são descontados do preço. A mudança para baixo começa quando o tempo pago termina.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.plan]], ou toque em [[plan.locked.action]] em uma tela bloqueada.',
      'Escolha o plano e 3, 6 ou 12 meses.',
      'Leia a linha abaixo do preço: ela mostra o desconto e a nova data de término.',
      'Pague com cartão, ou por transferência e toque em [[plan.requestAction]].',
    ],
    problems: [
      {
        q: 'Preciso de uma 6ª pessoa na minha filial',
        a: 'No Starter, é só criar o acesso: cada pessoa acima de 5 soma um preço pequeno a partir do próximo pagamento. O Advanced permite 5 pessoas por filial, então mude primeiro para o Team. Equipe sem acesso é grátis.',
      },
      {
        q: 'Por que não consigo escolher este plano?',
        a: 'Se uma filial tem mais de 5 pessoas, o Advanced não serve: escolha Starter ou Team. Se você já pagou uma mudança que não começou, espere ela começar. Se os dias restantes valem mais que o novo preço, escolha um período maior.',
      },
      {
        q: 'Recebo dinheiro de volta ao baixar de plano?',
        a: 'Não. O plano atual vale até o último dia pago, e então o inferior começa.',
      },
    ],
    searchWords: [
      'plano superior',
      'trocar de plano',
      'mudar plano',
      'mais funcionários',
      'sexta pessoa',
      'baixar plano',
    ],
  },
  'price-country': {
    title: 'Do que depende seu preço',
    short: 'Seu preço depende de onde seu salão funciona, não de onde você está ao pagar.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.plan]] para ver o preço do seu salão.',
      'O preço final aparece ali antes do pagamento.',
      'Se o app pedir um celular do país do salão, digite e toque em [[plan.choose.addPhone]].',
    ],
    problems: [
      {
        q: 'O país está errado. Como mudo?',
        a: 'Antes do primeiro pagamento, mude no app. Depois de um pagamento, só a equipe do Saloqo pode mudar: escreva para nós em [[support.title]].',
      },
      {
        q: 'Meu número é de outro país',
        a: 'Troque por um número do país do salão, ou escreva para nós em [[support.title]] e ajudaremos.',
      },
    ],
    searchWords: [
      'preço por país',
      'número de celular',
      'preço no meu país',
      'mudar de país',
      'quanto custa',
    ],
  },
};
