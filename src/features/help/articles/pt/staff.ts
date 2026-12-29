/** Portuguese (Brazil) text of the "staff" help articles (Help A to Z, Part 3): the English articles in ../staff.ts, same steps and same [[word]] keys. */
import type { HelpTexts } from '../../model';

export const PT_STAFF: HelpTexts = {
  'add-staff': {
    title: 'Adicionar uma pessoa à equipe',
    short:
      'O proprietário adiciona cada pessoa em Mais → Equipe, com o cargo e o salário. Ligue Pode entrar no app para dar um login a ela ao mesmo tempo.',
    steps: [
      'Abra [[tabs.more]] e toque em [[more.rows.staff]].',
      'Toque em [[staff.add]].',
      'Digite o [[staff.fields.name]] e escolha o [[staff.fields.title]].',
      'Preencha [[staff.fields.salary]], [[staff.fields.commission]], [[staff.fields.phone]] e [[staff.fields.startedOn]]. Nos Emirados Árabes, escolha também se a pessoa recebe pelo [[staff.wps]].',
      'Se a pessoa for usar o app, ligue [[staff.canLogin]] e digite um [[team.fields.username]] e uma [[team.fields.password]].',
      'Toque em [[common.save]]. A página da pessoa abre, e ali você pode definir a [[staff.roster]].',
    ],
    problems: [
      {
        q: 'Por que não vejo Adicionar membro da equipe?',
        a: 'Só o proprietário adiciona pessoas à equipe e define o salário.',
      },
      {
        q: 'Por que não consigo tocar em Salvar?',
        a: 'Confira o nome, o telefone e a comissão (de 0 a 100). Um login precisa de um nome de usuário de 3 a 20 letras, números, pontos ou traços, e de uma senha com pelo menos 8 caracteres.',
      },
      {
        q: 'Por que aparece que o nome de usuário já existe?',
        a: 'Cada nome de usuário só pode ser usado uma vez no seu salão. A pessoa já foi salva: mude o nome de usuário e toque em [[common.save]] de novo para adicionar o login.',
      },
    ],
    searchWords: [
      'novo funcionario',
      'funcionária',
      'contratar',
      'cadastrar barbeiro',
      'adicionar cabeleireira',
      'profissional',
      'colaborador',
      'membro da equipe',
      'nova pessoa',
      'empregado',
    ],
  },
  'staff-login': {
    title: 'Dar um login a uma pessoa da equipe, e como ela entra',
    short:
      'O proprietário cria o login na página da pessoa. Depois, a equipe entra com o código do salão, o nome de usuário e a senha.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.staff]] e toque na pessoa.',
      'Em [[staff.loginTitle]], toque em [[staff.createLogin]].',
      'Em [[staff.appAccess]], escolha o que ela pode fazer: [[roles.manager]], [[roles.cashier]] ou [[roles.staff]].',
      'Digite um [[team.fields.username]] e uma [[team.fields.password]] e toque em [[team.create]].',
      'Passe para ela o código do salão (que aparece no topo de [[more.rows.staff]]), o nome de usuário e a senha.',
      'Na página de entrada, ela toca em [[auth.signIn.staff]], digita o [[auth.fields.salonCode]], o [[auth.fields.username]] e a [[auth.fields.password]], e toca em [[auth.signIn.action]].',
    ],
    problems: [
      {
        q: 'Por que não vejo Criar login?',
        a: 'Só o proprietário cria logins, e só para quem ainda não tem login.',
      },
      {
        q: 'Um novo login custa mais?',
        a: 'Quando os planos estão ativos, o Starter e o Advanced cobrem 5 pessoas que entram no app em cada filial. No Starter, cada pessoa a mais soma um preço pequeno; no Advanced, mude para o Team para ter mais. O app avisa antes de você salvar. Pessoas da equipe sem login não pagam nada.',
      },
      {
        q: 'Como crio um login de contador?',
        a: 'Toque em [[staff.add]] e escolha o cargo Contador. O contador recebe só um login, sem registro de salário. Isso faz parte do Advanced e do Team.',
      },
    ],
    searchWords: [
      'usuario',
      'senha da equipe',
      'acesso funcionario',
      'codigo do salao',
      'criar usuario',
      'acesso ao app',
      'conta da equipe',
      'entrar no app',
      'logar',
    ],
  },
  roles: {
    title: 'Os cinco tipos de acesso e o que cada um pode fazer',
    short:
      'Cada pessoa vê só o que o trabalho dela precisa. Há cinco tipos de acesso: Proprietário, Gerente, Recepção, Profissional e Contador.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.staff]] e toque em [[logins.title]].',
      'Toque em um tipo de acesso no topo para ver o que ele pode fazer, área por área.',
      '[[roles.owner]]: tudo, em todas as filiais.',
      '[[roles.manager]]: cuida do dia — agendamentos, vendas, reembolsos com motivo, aprovação do caixa e relatórios da filial. Sem salários, folha de pagamento, preços, logins ou plano.',
      '[[roles.cashier]]: agendamentos, finalização de vendas, clientes, caixa pequeno e contagem às cegas do caixa. Descontos maiores e reembolsos precisam do PIN de um gerente.',
      '[[roles.staff]]: os próprios agendamentos, as notas dos seus clientes, as próprias vendas, comissão, gorjetas e holerites.',
      '[[roles.accountant]]: contabilidade, relatórios, contas de fornecedores, despesas e folha de pagamento. Não pode vender, reembolsar nem mexer na gaveta do caixa.',
    ],
    problems: [
      {
        q: 'Como mudo o tipo de acesso de alguém?',
        a: 'O proprietário abre a pessoa em Mais → [[more.rows.staff]] → [[staff.manageLogin]], escolhe o novo tipo e confirma. Os registros dela continuam.',
      },
      {
        q: 'Por que uma pessoa da equipe não consegue receber pagamentos?',
        a: 'A equipe só recebe pagamentos quando o proprietário liga essa opção em Mais → [[more.rows.settings]] → [[more.rows.controls]].',
      },
    ],
    searchWords: [
      'permissoes',
      'perfil de acesso',
      'funções',
      'o que a equipe ve',
      'direitos do gerente',
      'recepcionista',
      'caixa',
      'nivel de acesso',
      'cargos',
      'estilista',
    ],
  },
  'staff-branches': {
    title: 'Equipe em mais de uma filial',
    short:
      'Um login funciona na filial em que foi criado. Para adicionar alguém a outra filial, abra essa filial primeiro e adicione a pessoa ali.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.branches]].',
      'Toque em [[branches.open]] ao lado da filial.',
      'Abra [[tabs.more]] → [[more.rows.staff]] e toque em [[staff.add]].',
      'Preencha os dados, ligue [[staff.canLogin]] se a pessoa for usar o app e toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'Uma pessoa pode trabalhar em duas filiais com um só login?',
        a: 'O app ainda não tem um botão para isso. Escreva para nós em Mais → [[more.yourAccount]] → [[support.title]] e vamos ajudar.',
      },
      {
        q: 'Por que não consigo trocar de filial?',
        a: 'Só o proprietário vê todas as filiais e abre outra em Mais → [[more.rows.settings]] → [[more.rows.branches]].',
      },
    ],
    searchWords: [
      'mudar funcionario de filial',
      'transferir equipe',
      'outra filial',
      'segunda filial',
      'outra unidade',
      'duas lojas',
      'equipe da filial',
    ],
  },
  'staff-password': {
    title: 'Uma pessoa da equipe esqueceu a senha',
    short:
      'A equipe não consegue redefinir a própria senha por e-mail. O proprietário, ou um gerente para a recepção e os profissionais da filial dele, define uma nova.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.staff]] e toque na pessoa.',
      'Em [[staff.loginTitle]], toque em [[staff.manageLogin]].',
      'Digite uma [[team.newPassword]] com pelo menos 8 caracteres.',
      'Toque em [[team.resetPassword]].',
      'Diga a nova senha para a pessoa. Ela pode mudar depois no perfil: [[tabs.more]] → [[more.yourAccount]] → o nome dela → [[profile.password]].',
    ],
    problems: [
      {
        q: 'Por que não vejo Senha e acesso?',
        a: 'O proprietário pode fazer isso para qualquer pessoa. Um gerente só pode para logins de Recepção e Profissional em uma filial em que ele também trabalha.',
      },
      {
        q: 'A pessoa esqueceu o nome de usuário ou o código do salão',
        a: 'Os dois estão na página dela, em [[staff.loginTitle]]. O proprietário também vê o código do salão no topo de [[more.rows.staff]] e na página Mais.',
      },
      {
        q: 'Aparece [[errors.disabled]]',
        a: 'O login dela foi desligado. Toque em [[staff.manageLogin]] → [[team.enable]].',
      },
    ],
    searchWords: [
      'redefinir senha',
      'trocar senha',
      'esqueci a senha',
      'esqueceu senha',
      'bloqueado',
      'nao consegue entrar',
      'recuperar senha',
      'estilista',
      'palavra-passe',
    ],
  },
  'quick-switch': {
    title: 'PIN de troca rápida e Trocar de usuário em um celular compartilhado',
    short:
      'Em um celular compartilhado no balcão, cada pessoa define um PIN de 4 dígitos uma vez. Depois, qualquer um troca para si mesmo com o PIN, em vez da senha.',
    steps: [
      'Abra [[tabs.more]] → [[more.yourAccount]] e toque em [[more.rows.pin]].',
      'Digite seu [[quickSwitch.pin]] e o mesmo de novo em [[quickSwitch.pinAgain]].',
      'Toque em [[quickSwitch.savePin]].',
      'Para trocar, abra [[tabs.more]] e toque em [[more.rows.switch]].',
      'Toque na pessoa, digite o PIN dela e toque em [[quickSwitch.switch]].',
      'Quem ainda não está na lista entra uma vez em [[quickSwitch.addTitle]] com a senha e depois define o próprio PIN.',
    ],
    problems: [
      {
        q: 'Por que não vejo Trocar de usuário?',
        a: 'Aparece depois que você define seu próprio PIN em [[more.rows.pin]].',
      },
      {
        q: 'Por que meu PIN é recusado?',
        a: 'Use 4 dígitos que não sejam todos iguais nem em sequência. Depois de muitos PINs errados, ele bloqueia por 15 minutos: entre com a senha.',
      },
      {
        q: 'Para que mais serve o PIN?',
        a: 'Proprietários e gerentes digitam o PIN para aprovar na hora um desconto grande, uma mudança de preço ou um reembolso.',
      },
    ],
    searchWords: [
      'codigo pin',
      'mudar usuario',
      'aparelho compartilhado',
      'celular do balcão',
      'tablet do salão',
      'trocar conta',
      'pin de aprovação',
      'senha rapida',
    ],
  },
  controls: {
    title: 'Controles: o que a equipe pode fazer (descontos, preços, reembolsos)',
    short:
      'Os Controles definem, por filial, os limites de desconto e de caixa pequeno sem o PIN de um gerente, as regras do fechamento de caixa e o que os profissionais podem fazer.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.settings]] e toque em [[more.rows.controls]].',
      'Defina o [[controls.discountLimit]]. Acima dele, um gerente ou o proprietário aprova com o PIN.',
      'Defina o [[controls.pettyCashLimit]] para a recepção.',
      'Em [[controls.cash]], defina a diferença que exige um motivo, a diferença que avisa o proprietário e a [[controls.blindCount]]. Defina também a partir de que diferença a gaveta é contada duas vezes e só o proprietário aprova.',
      'Para os profissionais, ligue ou desligue: receber pagamentos, ver o telefone dos seus clientes e criar os próprios agendamentos.',
      'Toque em [[controls.save]].',
    ],
    problems: [
      {
        q: 'A equipe pode mudar um preço ou reembolsar uma venda?',
        a: 'Não. Os profissionais nunca mudam preços nem reembolsam. A recepção precisa do PIN de um gerente ou do proprietário; um gerente informa um motivo. É assim em todos os salões.',
      },
      {
        q: 'Por que não vejo Controles?',
        a: 'Só o proprietário define os controles. Eles valem para a filial que você tem aberta.',
      },
      {
        q: 'Por que aparece que ninguém aqui pode aprovar?',
        a: 'O proprietário ou um gerente desta filial precisa primeiro definir um PIN de troca rápida em Mais → [[more.yourAccount]] → [[more.rows.pin]].',
      },
    ],
    searchWords: [
      'limites',
      'limite de desconto',
      'permissoes',
      'aprovação',
      'regras da equipe',
      'pin do gerente',
      'autorizar',
      'restrições',
    ],
  },
  'staff-leaves': {
    title: 'Uma pessoa sai da equipe: desligue o login dela',
    short:
      'Desligue o login na hora para que ela não consiga entrar. O proprietário também pode tirá-la da equipe; as vendas e os registros de salário dela ficam guardados.',
    steps: [
      'Abra [[tabs.more]] → [[more.rows.staff]] e toque na pessoa.',
      'Para impedir que ela entre, toque em [[staff.manageLogin]] → [[team.disable]].',
      'Para tirá-la da equipe (proprietário), toque em [[staff.remove.button]] e depois em [[staff.remove.action]].',
      'Se ela tiver vendas, frequência ou salários registrados, ela é arquivada: some das listas e fica com o login desligado.',
      'Para parar o salário-base no dia certo (proprietário), toque em [[common.edit]], defina a [[staff.fields.leftOn]] e toque em [[common.save]].',
    ],
    problems: [
      {
        q: 'Por que não consigo excluir a pessoa de vez?',
        a: 'Os registros de vendas, frequência e salário precisam ser guardados para os seus registros e, em muitos países, por lei; por isso a pessoa é arquivada.',
      },
      {
        q: 'A pessoa voltou. Como desfaço?',
        a: 'Abra a pessoa em [[staff.archivedSection]] e toque em [[staff.remove.restore]], ou em [[staff.manageLogin]] → [[team.enable]].',
      },
      {
        q: 'Por que não consigo remover alguém?',
        a: 'Só o proprietário remove pessoas da equipe. Um gerente pode desligar logins de Recepção e Profissional em uma filial em que ele também trabalha.',
      },
    ],
    searchWords: [
      'demitir',
      'demissão',
      'pediu demissao',
      'saiu',
      'desativar login',
      'remover funcionario',
      'excluir funcionario',
      'arquivar',
      'desligamento',
      'estilista',
    ],
  },
};
