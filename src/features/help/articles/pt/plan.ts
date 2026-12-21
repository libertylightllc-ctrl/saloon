/** Portuguese (Brazil) text of the "plan" help articles (Help A to Z, Part 3): the English articles in ../plan.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_PLAN: HelpTexts = {
  'plan-billing': {
    title: 'Seu plano e como pagar',
    short:
      'O proprietário vê o plano, paga e baixa as faturas em Mais → Plano e cobrança. Cada filial tem um preço mensal que cobre um número de pessoas que entram no app.',
    steps: [
      'No site (www.saloqo.com), abra [[tabs.more]] e toque em [[more.rows.plan]].',
      'Confira seu plano e até quando ele vale, em [[plan.name]].',
      'Escolha 1, 6 ou 12 meses.',
      'Para pagar com cartão, toque em [[plan.card.action]]. O plano é ativado assim que o pagamento passa.',
      'Para pagar por transferência bancária, envie o dinheiro com o código do seu salão como referência e toque em [[plan.requestAction]]. O plano é ativado quando o pagamento chega.',
      'Baixe a fatura de cada pagamento em [[plan.invoices.title]] → [[plan.invoices.download]].',
    ],
    problems: [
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
      'assinatura do app',
      'mensalidade',
      'pagar',
      'preço',
      'quanto custa',
      'fatura',
      'cobrança',
      'renovar',
      'codigo piloto',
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
      'Proprietário: abra www.saloqo.com e depois [[tabs.more]] → [[more.rows.plan]].',
      'Escolha quantos meses e pague com cartão ou por transferência bancária.',
      'Se você já pagou e ainda não está ativo, abra [[tabs.more]] → [[support.title]] e escreva para nós.',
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
      'Já entrou? Mude sua própria senha em [[tabs.more]] → seu nome → [[profile.password]].',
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
      'Abra [[tabs.more]].',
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
      'Ainda com dúvidas? Toque em [[help.askTeam]], ou abra [[tabs.more]] → [[support.title]].',
      'Digite sua pergunta em [[support.message]] e toque em [[support.send]]. Nosso assistente responde na hora, e uma pessoa da equipe entra quando é preciso.',
      'Você também pode tocar em [[support.whatsapp]].',
    ],
    problems: [
      {
        q: 'Onde vejo a resposta?',
        a: 'Em Mais → [[support.title]]. Você também recebe uma notificação a cada resposta.',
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
};
