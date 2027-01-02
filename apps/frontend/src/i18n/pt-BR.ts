import type { Messages } from './en-GB.ts';

export const ptBR: Messages = {
  you: 'você',
  planned: 'Planejado',
  notAvailable: 'Ainda não disponível',
  demo: 'Demo',
  skipToContent: 'Ir para o conteúdo',

  navigation: {
    label: 'Principal',
    office: 'Escritório',
    dashboard: 'Painel do CEO',
    team: 'Equipe',
    tasks: 'Tarefas',
    conversations: 'Conversas',
    meetings: 'Reuniões',
    calendar: 'Calendário',
    recruitment: 'Recrutamento',
    files: 'Arquivos',
    reports: 'Relatórios',
    build: 'Construção',
    security: 'Segurança',
    settings: 'Configurações',
    collapse: 'Recolher',
    collapseSidebar: 'Recolher barra lateral',
    expandSidebar: 'Expandir barra lateral',
  },

  topBar: {
    search: 'Pesquisar',
    searchHint: 'Pesquisar pessoas, tarefas, conversas e arquivos',
  },

  search: {
    results: 'Resultados da pesquisa',
    searching: 'Pesquisando…',
    nothing: 'Nada encontrado. Tente outras palavras.',
    failed: 'O backend não respondeu. Tente novamente.',
    more: 'Há mais resultados. Acrescente uma palavra para ver menos.',
    kinds: {
      person: 'Pessoas',
      task: 'Tarefas',
      conversation: 'Conversas',
      file: 'Arquivos',
    },
  },

  conversations: {
    title: 'Conversas',
    search: 'Pesquisar conversas',
    choose: 'Conversa mostrada',
    create: 'Nova conversa',
    untitled: 'Conversa sem nome',
    details: 'Nome e projeto',
    name: 'Nome',
    nameHint: 'Se ficar vazio, vale a primeira mensagem',
    context: 'Contexto do projeto',
    contextHelp: (most) =>
      `Informações que o funcionário recebe com cada mensagem, só nesta conversa. Até ${most} caracteres. Sem senhas.`,
    hasContext: 'Com contexto do projeto',
    save: 'Salvar',
    archive: 'Arquivar',
    unarchive: 'Tirar do arquivo',
    archiveHelp:
      'As conversas arquivadas continuam guardadas, mas não é possível escrever nelas.',
    archived: 'Arquivadas',
    archivedShort: 'arquivada',
    archivedNote: 'Esta conversa está arquivada.',
    none: 'Ainda não há conversas. Escreva para um funcionário para começar.',
    noneArchived: 'Nenhuma conversa arquivada.',
    shown: (shown, all) => `Mostradas: ${shown} de ${all}`,
    removeAll: 'Excluir todas…',
    removeAllTitle: 'Excluir todas as conversas?',
    removeAllHelp: (count) =>
      `Todas as conversas (${count}) serão excluídas para sempre, também as arquivadas. Não é possível desfazer.`,
    backupHelp:
      'As memórias que você confirmou continuam. Os backups anteriores ainda contêm as conversas até serem excluídos.',
    confirmRemoveAll: 'Sim, excluir todas',
    failures: {
      signed_out: 'Você saiu.',
      unreachable: 'O backend não respondeu. Uma nova verificação será feita.',
      already_answering:
        'Uma resposta está sendo escrita. Interrompa ou aguarde.',
      paused: 'O escritório está pausado. Retome para enviar mensagens.',
      archived: 'Esta conversa está arquivada.',
      outdated: 'Ela mudou em outra janela. Feche isto e tente novamente.',
      secret:
        'Isto parece uma senha ou chave. Remova: os funcionários não devem receber nenhuma.',
      storage_full: 'Há conversas demais. Exclua algumas primeiro.',
      file_refused:
        'Este funcionário não pode ler um arquivo anexado agora, ou ele foi excluído. Remova-o.',
      file_unusable:
        'Um arquivo anexado está danificado, ou nada nele pode ser usado. Remova-o.',
    },
  },

  backend: {
    checking: 'Verificando backend…',
    connected: 'Backend conectado',
    unavailable: 'Backend indisponível',
  },

  signIn: {
    forgotten:
      'Esqueceu sua senha? Em um terminal na pasta do projeto, execute:',
    title: 'Entrar',
    password: 'Senha',
    show: 'Mostrar senha',
    submit: 'Entrar',
    busy: 'Verificando…',
    unreachableHelp:
      'Inicie o backend com npm run dev. Esta página continua sozinha.',
    setupTitle: 'Escolha sua senha',
    setupHelp:
      'Só você, CEO, pode entrar. O terminal onde o backend está em execução mostra um código de configuração de uso único.',
    setupCode: 'Código de configuração do terminal',
    newPassword: 'Nova senha',
    repeatPassword: 'Repita a senha',
    passwordRule: (least, good) =>
      `Pelo menos ${least} caracteres, de preferência ${good} ou mais. Uma frase com várias palavras funciona bem.`,
    passwordProblems: {
      too_short: () => 'Ainda é curta demais.',
      too_long: (most) => `Longa demais. No máximo ${most} caracteres.`,
      guessable: () =>
        'Fácil demais de adivinhar: palavra comum, nome, data ou sequência. Acrescente outras palavras.',
    },
    passwordShort: (good) =>
      `Permitida. ${good} caracteres ou mais são mais seguros.`,
    passwordFine: 'O comprimento é bom.',
    different: 'As senhas não são iguais.',
    setupSubmit: 'Salvar e entrar',
    wait: (minutes, one) =>
      `Muitas tentativas. Tente de novo em ${minutes} ${one ? 'minuto' : 'minutos'}.`,
    errors: {
      invalid_password: 'A senha não está correta.',
      invalid_setup_code: 'O código de configuração não está correto.',
      weak_password:
        'Esta senha é curta demais, longa demais ou fácil de adivinhar.',
      password_unchanged: 'Esta já é a sua senha. Escolha outra.',
      outdated: 'A senha mudou nesse meio-tempo. Tente de novo.',
      forbidden_origin:
        'O backend recusou este endereço. Abra http://127.0.0.1:5173.',
      unreachable: 'O backend não respondeu. Tente de novo.',
      other: 'Algo deu errado. Tente de novo.',
    },
  },

  indicators: {
    label: 'Visão geral da empresa',
    team: 'Equipe',
    teamSize: (employees) => `${employees} funcionários e o CEO`,
    activeAgents: 'Agentes ativos',
    working: 'Trabalhando',
    available: 'Disponíveis',
    inProgress: 'Em andamento',
    completed: 'Concluídas',
    approvals: 'Aprovações',
    aiUsage: 'Uso de IA',
    system: 'Sistema',
  },

  panels: {
    resize: 'Arraste para redimensionar. Clique duas vezes para restaurar.',
    directory: {
      title: 'Funcionários',
      collapse: 'Recolher funcionários',
      expand: 'Expandir funcionários',
      size: 'Largura de funcionários',
    },
    profile: {
      title: 'Perfil do funcionário',
      collapse: 'Recolher perfil do funcionário',
      expand: 'Expandir perfil do funcionário',
      size: 'Largura do perfil do funcionário',
    },
    activity: {
      title: 'Atividade',
      collapse: 'Recolher atividade',
      expand: 'Expandir atividade',
      size: 'Altura da atividade',
    },
  },

  people: {
    leadership: 'Liderança',
    search: 'Pesquisar funcionários',
    searchHint: 'Pesquisar pessoas…',
    found: (count) => `Resultados: ${count}`,
    nobodyFound: 'Nenhum resultado para esta pesquisa.',
    selected: (name, role) => `Seleção: ${name}, ${role}`,
  },

  profile: {
    empty: 'Selecione alguém na lista ou no escritório para ver o perfil.',
    ceoHelp:
      'Você controla este personagem: clique no chão ou use W, A, S, D ou as setas do teclado na visualização 3D.',
    responsibilities: 'Responsabilidades',
    aiActivity: 'Atividade de IA',
    availability: 'Disponibilidade',
    currentActivity: 'Atividade atual',
    currentTasks: 'Tarefas atuais',
    recentActivity: 'Atividade recente',
    aiModel: 'Modelo de IA',
    actions: 'Ações',
    startConversation: 'Iniciar conversa',
    assignTask: 'Atribuir tarefa',
    taskHistory: 'Histórico de tarefas',
    locate: 'Localizar funcionário',
    stopFollowing: 'Parar de seguir',
    performance: 'Desempenho',
  },

  employee: {
    titleOf: (name) => `Configurações de ${name}`,
    action: 'Configurações do funcionário',
    parts: 'Partes das configurações do funcionário',
    loading: 'Carregando…',
    saved: 'Salvo.',
    reload: 'Carregar novamente',
    failures: {
      signed_out: 'Sua sessão terminou. Entre novamente.',
      unreachable: 'O servidor não confirmou. Tente novamente.',
      outdated:
        'Isto mudou nesse meio-tempo, por isso nada foi salvo. Carregue novamente.',
      secret: 'Isto parece uma senha ou chave, por isso não foi salvo.',
      invalid: 'Não é possível salvar assim. Verifique os textos.',
      not_confirmed:
        'As permissões mudaram nesse meio-tempo, por isso nada foi concedido. Carregue novamente.',
      model_unavailable:
        'Este modelo não está instalado, ou o provedor não responde. Nada foi alterado.',
      not_available: 'Isto não é possível no momento. Nada foi alterado.',
    },
    profile: {
      title: 'Perfil',
      fixed: 'Nome, cargo, departamento e aparência continuam como estão.',
      personality: 'Personalidade',
      personalityHelp: 'Como este funcionário escreve, em poucas palavras.',
      english: 'Responsabilidades em inglês',
      portuguese: 'Responsabilidades em português',
      limits: (lines, characters) =>
        `Uma por linha, no máximo ${lines} com ${characters} caracteres cada.`,
      languagesHelp:
        'A IA lê as que estão em inglês. Se um idioma estiver vazio, o outro é usado.',
      language: 'Idioma das respostas',
      languages: {
        auto: 'O mesmo da minha mensagem',
        'en-GB': 'Inglês, se minha mensagem não deixar claro',
        'pt-BR': 'Português, se minha mensagem não deixar claro',
      },
      problems: {
        many: 'Há linhas demais.',
        long: 'Uma das linhas é longa demais.',
        together:
          'As linhas juntas são longas demais. Escreva de forma mais curta.',
        twice: 'Uma linha aparece duas vezes.',
        none: 'É necessária pelo menos uma responsabilidade.',
      },
      history: 'Histórico do perfil',
      version: (number) => `Versão ${number}`,
      current: 'atual',
      restoredFrom: (number) => `recuperada da versão ${number}`,
      restore: 'Recuperar',
      restoreHelp: 'Isto cria uma nova versão. A atual é mantida.',
      confirmRestore: 'Sim, recuperar',
    },
    permissions: {
      title: 'Permissões',
      help: 'Uma mudança vale imediatamente, também para trabalho em andamento. O que não é permitido é negado.',
      limits:
        'Seus arquivos privados, suas senhas e esta página ficam fora do alcance de todos os funcionários. A execução de código está desligada para todos.',
      filesHelp:
        'Isto só permite. Um funcionário lê um arquivo quando você o anexa a uma tarefa ou mensagem.',
      notBuilt:
        'O escritório ainda não sabe fazer isto. Pode ser retirado, mas por enquanto não pode ser devolvido aqui.',
      damaged:
        'As permissões salvas estão danificadas, por isso este funcionário não tem nenhuma. Escolha novamente e salve.',
      tools: {
        'task.create': 'Dar trabalho a um departamento',
        'file.read': 'Ler arquivos',
        'file.delete': 'Excluir arquivos',
        'code.edit': 'Alterar código',
        'tests.run': 'Executar testes',
        'repository.publish': 'Publicar código',
        'web.research': 'Pesquisar na internet',
        'email.send': 'Enviar e-mails',
      },
      scopes: {
        'own-workspace': 'Espaço de trabalho próprio',
        'public-web': 'Sites públicos',
        'external-email': 'Pessoas de fora do escritório',
      },
      levels: {
        denied: 'Não permitido',
        approval: 'Perguntar sempre',
        allowed: 'Permitido',
      },
      review: 'Conferir e confirmar…',
      confirmTitle: (name) => `Dar mais permissões a ${name}?`,
      confirmHelp:
        'Isto vale imediatamente, e até você retirar. Só é acrescentado o que está nesta lista.',
      confirm: 'Sim, dar estas permissões',
    },
    models: {
      title: 'Modelo de IA',
      help: 'Só é possível escolher modelos que já estão neste computador. Nada é baixado, e nenhum modelo é trocado por outro sozinho.',
      employee: 'Modelo deste funcionário',
      officeDefault: 'Modelo para todo o escritório',
      office: (model) => `O mesmo do escritório (${model})`,
      byActivity: 'Outro modelo para alguns trabalhos',
      usual: (model) => `O de sempre (${model})`,
      activities: {
        conversation: 'Conversas',
        task: 'Tarefas',
        plan: 'Dividir uma tarefa com a equipe',
        report: 'Relatórios finais',
        meeting: 'Reuniões',
        memory: 'Sugerir memórias',
      },
      order:
        'Primeiro vale o modelo de uma tarefa, depois o do tipo de trabalho, depois o do funcionário e por fim o do escritório. Pedidos que já esperam mantêm o seu.',
      forTask: 'Modelo de IA (opcional)',
      missing: (model) => `${model} (não instalado)`,
      notListed: 'Não é possível listar os modelos instalados no momento.',
      settingsProblems: {
        damaged:
          'O arquivo com as configurações de IA tem um erro. Corrija-o e reinicie o escritório.',
        changed_outside:
          'O arquivo com as configurações de IA foi editado. Reinicie o escritório antes de mudar algo aqui.',
      },
      usedBy: (provider, model) => `${model} de ${provider}`,
      unknown: 'Modelo de IA não registrado',
    },
  },

  chat: {
    views: 'Painel do funcionário',
    profile: 'Perfil',
    conversation: 'Conversa',
    list: (name) => `Conversa com ${name}`,
    empty: (name) => `Escreva para ${name} para começar uma conversa.`,
    kept: 'As mensagens ficam salvas e criptografadas neste computador até você as excluir, ou até passarem da idade que você permite em Privacidade.',
    earlier: 'Mostrar mensagens anteriores',
    elsewhere: (name) =>
      `${name} está respondendo em outra conversa. Você pode escrever quando terminar.`,
    interrupted: 'O escritório parou antes de a resposta terminar.',
    outdated:
      'Há algo mais novo nesta conversa. Leia e envie sua mensagem de novo, se ainda fizer sentido.',
    practice: 'Idiomas para praticar:',
    practise: (language) => `Vamos praticar ${language}. Sou iniciante.`,
    message: (name) => `Mensagem para ${name}`,
    keys: 'Enter envia. Shift + Enter começa uma nova linha.',
    send: 'Enviar mensagem',
    stop: 'Parar resposta',
    cancelRequest: 'Cancelar pedido',
    reading: (name) => `${name} está lendo sua mensagem…`,
    writing: (name) => `${name} está escrevendo…`,
    answered: (name) => `${name} respondeu.`,
    readFrom: (name) => `${name} não vê mais as mensagens acima.`,
    remove: 'Excluir conversa',
    confirmRemove: 'Sim, excluir',
    tryAgain: 'Tentar novamente',
    local: 'neste computador',
    remote: 'fora deste computador',
    simulated: 'respostas de teste inventadas',
    disclaimer:
      'A IA pode errar, inclusive em fatos, números e idiomas. Confira o que for importante.',
    cutOff: 'A resposta atingiu o limite de tamanho. Peça para continuar.',
    unavailable: (service) =>
      `${service} não responde. Verifique se está em execução.`,
    inMeeting: (name) =>
      `${name} participa de uma reunião. Você pode escrever depois da contribuição.`,
    onTask: (name) =>
      `${name} está trabalhando em uma tarefa. Você pode escrever quando ela terminar.`,
    problems: {
      access_revoked:
        'Parado, porque algo que foi usado deixou de estar disponível para este funcionário. Pergunte de novo.',
      busy: 'Este funcionário ainda está ocupado com outro pedido.',
      cancelled: 'Interrompida.',
      cloud_model: 'Este modelo roda na nuvem, o que não é permitido.',
      disabled: 'A IA está desligada no arquivo de configurações.',
      failed: 'A resposta foi interrompida ou não pôde ser lida.',
      local_only:
        'Arquivos só podem ser usados com um modelo neste computador, então nada foi enviado.',
      model_missing: 'O modelo de IA escolhido não está instalado.',
      paused: 'Interrompida pela pausa de emergência.',
      file_revoked:
        'Sem resposta, porque um arquivo anexado foi excluído ou este funcionário não pode mais lê-lo.',
      file_unusable:
        'Sem resposta, porque um arquivo anexado está danificado ou nada nele pode ser usado.',
      timeout: 'A resposta demorou demais e foi interrompida.',
      queue_full: 'Há pedidos demais na fila. Tente mais tarde.',
      too_long: 'Isto é longo demais para o modelo. Encurte sua mensagem.',
    },
  },

  queue: {
    title: 'Fila da IA',
    waiting: (position) => `Aguardando, número ${position} na fila`,
    reading: 'Lendo a mensagem…',
    writing: 'Escrevendo…',
    inLine: 'Aguardando na fila…',
    nothing: 'Nenhum pedido agora',
    cancel: (name) => `Cancelar o pedido para ${name}`,
    cancelAll: 'Cancelar todos',
    task: 'Tarefa',
    cancelTask: (name) => `Cancelar a tarefa de ${name}`,
    stopMeeting: (name) => `Pausar a reunião (${name})`,
    tasksLater: (count) => `Tarefas aguardando: ${count}`,
    failed: 'O backend não respondeu. Tente novamente.',
    unavailable: 'O serviço de IA não responde.',
    workingHelp: 'Funcionários que a IA está respondendo agora',
    activeHelp: 'Funcionários com um pedido, na fila ou em resposta',
    availableHelp: 'Funcionários livres para um pedido',
  },

  supervision: {
    pause: 'Pausa de emergência',
    pauseShort: 'Pausar',
    pauseHelp:
      'Pausa de emergência: interrompe todo o trabalho da IA imediatamente',
    paused: 'Pausado',
    running: 'Ativo',
    runningHelp: 'A IA pode trabalhar quando você pedir',
    pausedHelp:
      'O escritório está pausado. Nenhum trabalho da IA pode começar até você retomar.',
    chatPaused: 'O escritório está pausado. Retome para enviar mensagens.',
    resume: 'Pausado. Retomar…',
    resumeTitle: 'Retomar o escritório?',
    pausedSince: (time) => `Pausado desde ${time}.`,
    resumeHelp:
      'Os funcionários podem responder de novo. Os pedidos interrompidos não recomeçam sozinhos.',
    confirmResume: 'Sim, retomar',
    unconfirmed: 'Não é certo que tudo parou. Veja em Segurança.',
    stop: {
      title: 'Parada de emergência',
      help: 'A pausa interrompe tudo isto de uma vez. Os backups continuam, porque só acrescentam algo. O que já terminou não é desfeito.',
      everywhere: 'Pausar e sair em todos os lugares…',
      everywhereNow: 'Sair em todos os lugares…',
      everywhereTitle: 'Pausar e sair em todos os lugares?',
      everywhereHelp:
        'Tudo para, e a sessão termina em todos os navegadores, também neste. Para continuar, entre com sua senha e retome o escritório.',
      confirmEverywhere: 'Sim, pausar e sair',
      terminal:
        'Se esta página não responder, execute isto no seu próprio terminal, na pasta do projeto:',
      report: 'O que a pausa interrompeu',
      waiting: 'Tudo está recebendo a ordem de parar…',
      columns: ['O quê', 'Resultado', 'Encerrados', 'Ainda terminando'],
      parts: {
        ai: 'Pedidos à IA',
        deletion: 'Exclusão automática',
        approvals: 'Aprovações',
        tasks: 'Tarefas',
        meetings: 'Reuniões',
        sessions: 'Sessões',
        state: 'Mantida após reiniciar',
      },
      results: {
        stopped: 'Parado',
        saved: 'Salva',
        pending: 'Ainda terminando',
        unconfirmed: 'Não confirmado',
      },
      unconfirmed: {
        ai: 'O modelo não terminou a tempo, então talvez ainda esteja trabalhando. A resposta dele não é usada. Para ter certeza, feche o Ollama.',
        deletion:
          'Uma exclusão não terminou normalmente. Veja no registro de auditoria o que foi excluído.',
        approvals:
          'Isto ainda não pôde ser salvo e será tentado de novo. Até lá, nenhuma aprovação pode ser usada.',
        tasks:
          'Isto ainda não pôde ser salvo e será tentado de novo. Até lá, nenhuma tarefa começa, e o escritório não pode ser retomado.',
        meetings:
          'Isto ainda não pôde ser salvo e será tentado de novo. Até lá, nenhuma reunião continua, e o escritório não pode ser retomado.',
        sessions:
          'Isto ainda não pôde ser salvo e será tentado de novo. Até lá, nenhuma sessão está aberta.',
        state:
          'A pausa não pôde ser salva e será tentado de novo. Não reinicie o escritório até isso ser resolvido. O disco está cheio?',
      },
    },
    approvals: 'Pedidos que aguardam sua aprovação',
    waiting: (count) => `Pedidos que aguardam sua aprovação: ${count}`,
    bell: (approvals, unread) =>
      `Notificações, para aprovar: ${approvals}, não lidas: ${unread}`,
    test: 'Teste',
    approve: 'Aprovar…',
    deny: 'Negar',
    approveTitle: 'Aprovar exatamente isto?',
    approveHelp:
      'Sua decisão vale uma vez e só para estes detalhes. As ações externas ainda estão desligadas, então nada é enviado ou alterado.',
    approveFileHelp:
      'O funcionário lê exatamente esta versão uma vez, para uma tentativa desta tarefa. Uma nova tentativa pergunta de novo. O modelo de IA neste computador recebe o texto, e o resultado pode repeti-lo.',
    forTask: 'Para a tarefa',
    confirmApprove: 'Sim, aprovar uma vez',
    expires: (time) => `Expira às ${time}`,
    tryApproval: 'Testar uma aprovação',
    tryApprovalHelp: 'Cria um pedido de teste. Nada é enviado.',
    tools: {
      'email.send': 'Enviar um e-mail',
      'file.delete': 'Excluir um arquivo',
      'file.read': 'Ler um arquivo protegido',
      'repository.publish': 'Publicar código',
    },
    fields: {
      to: 'Para',
      subject: 'Assunto',
      body: 'Texto',
      area: 'Área',
      path: 'Arquivo',
      repository: 'Repositório',
      commit: 'Versão',
    },
    problems: {
      signed_out: 'Sua sessão terminou. Entre novamente.',
      unreachable:
        'O backend não confirmou isto. Verifique o status e tente novamente.',
      outdated: 'Isto mudou nesse meio-tempo. Verifique de novo.',
      paused: 'O escritório está pausado.',
      unconfirmed:
        'O escritório continua pausado, porque ainda não pôde salvar que tudo parou. Tente de novo em um momento.',
    },
  },

  security: {
    title: 'Segurança',
    parts: 'Partes da Central de Segurança',
    views: {
      overview: 'Visão geral',
      approvals: 'Aprovações',
      log: 'Registro de auditoria',
      alerts: 'Alertas',
      privacy: 'Privacidade',
    },
    loading: 'Carregando…',
    checkedAt: (time) => `Verificado às ${time}`,
    checkAgain: 'Verificar de novo',
    notCurrentTitle: 'Isto pode estar desatualizado.',
    notCurrent:
      'O backend não respondeu, então nada aqui está confirmado agora.',
    failures: {
      signed_out: 'Sua sessão terminou. Entre de novo.',
      unreachable: 'O backend não respondeu. Tente de novo.',
      outdated: 'Isto mudou nesse meio-tempo. Carregue de novo.',
      not_saved: 'Não foi possível salvar, então nada mudou. Tente de novo.',
    },
    newest: 'Entradas mais novas',
    newer: 'Mais novas',
    older: 'Mais antigas',
    pages: 'Páginas',
    unknown: 'Não foi possível verificar',
    status: {
      title: 'Situação agora',
      attention: (count) => `Precisa de atenção: ${count}`,
      attentionHelp: 'Algo não está em ordem, ou há alertas para você revisar.',
      showAlerts: 'Mostrar alertas',
      audit: 'Registro de auditoria',
      auditIntact: 'Completo',
      auditDamaged: 'Danificado',
      auditNotSaving: 'Não está salvando',
      auditEntries: (count, since) =>
        `${count} entradas desde ${since}. Todos os lacres foram verificados.`,
      auditDamage: (changed, missing, foreign) =>
        `Alteradas: ${changed} · Faltando: ${missing} · Estranhas: ${foreign}`,
      permissions: 'Permissões',
      permissionsIntact: 'Sem alteração externa',
      permissionsDamaged: (count) => `Danificadas: ${count}`,
      permissionsHelp: (count) =>
        `As permissões salvas de ${count} funcionários foram verificadas.`,
      office: 'Escritório',
      running: 'Em funcionamento',
      paused: 'Pausado',
      runningHelp: 'A IA pode trabalhar quando você pedir.',
      pausedHelp: 'Nenhum trabalho de IA começa até você retomar.',
      pending: 'Aguardando sua aprovação',
      execution: 'Execução de código',
      executionOff: 'Desligada',
      executionOn: 'Ligada',
      executionOffHelp: 'Nenhum funcionário pode executar código neste Mac.',
      executionOnHelp: 'Funcionários podem executar testes com sua aprovação.',
      recovery: 'Chave de recuperação',
      recoveryYes: 'Configurada',
      recoveryNo: 'Faltando',
      recoveryNoHelp: 'Sem ela, tudo abre somente neste Mac.',
      keyChecked: (time) => `Última verificação bem-sucedida: ${time}`,
      keyUnchecked:
        'Não verificada nos últimos 90 dias. No seu próprio terminal, execute: npm run check-recovery-key',
      restoreTest: 'Último teste de restauração bem-sucedido',
      restoreTestNone: 'Nenhum nos últimos 90 dias',
      restoreTestNoneHelp:
        'Em Configurações, abra um backup e escolha “Testar restauração”.',
      restoreTestHelp:
        'Um backup foi restaurado por completo em uma pasta própria, que depois foi excluída.',
      backup: 'Último backup bem-sucedido',
      backupNone: 'Nenhum ainda',
      backupFailing: 'A última tentativa falhou.',
    },
    events: {
      title: 'Eventos de segurança recentes',
      showAll: 'Abrir o registro de auditoria',
      none: 'Nenhuma entrada ainda.',
    },
    guide: {
      title: 'Se algo der errado',
      help: 'Os comandos são para o seu próprio terminal, na pasta do projeto. Nunca digite sua chave de recuperação em uma página da web, em um chat ou em um e-mail. O mesmo guia está em docs/RECOVERY.md, em inglês, para quando o escritório não iniciar.',
      cases: [
        {
          title: 'Tudo precisa parar agora',
          steps: [
            'Clique em “Pausar” no alto. Se outra pessoa puder estar conectada, escolha “Pausar e sair em todos os lugares” acima.',
            'Se a página não responder, execute: npm run pause-office. Não precisa de senha, e diz se o escritório confirmou.',
            'Se isso não for confirmado, pressione Control-C no terminal em que o escritório roda. Ele continua pausado quando iniciar de novo.',
            'Veja o que foi interrompido antes de retomar. Nada recomeça sozinho.',
          ],
        },
        {
          title: 'Esqueci minha senha',
          steps: [
            'Execute: npm run reset-password. Todos os dados ficam, e todas as sessões são encerradas.',
            'Abra o escritório. Ele pede um código de configuração, que está no terminal em que o escritório roda.',
            'Escolha uma nova senha.',
          ],
        },
        {
          title:
            'O escritório não inicia, porque o banco de dados está danificado',
          steps: [
            'Pare o escritório. Não exclua nada na pasta de dados dele.',
            'Execute: npm run restore-backup, e escolha o backup mais novo. Ele é verificado por completo antes de substituir qualquer coisa.',
            'Dados que não podem ser abertos ficam guardados em uma pasta “replaced-…”.',
            'Inicie o escritório e entre com a senha da época do backup.',
          ],
        },
        {
          title: 'Uma atualização do escritório falhou',
          steps: [
            'Pare o escritório e leia a mensagem no terminal. Uma atualização que falha é desfeita, então seus dados estão como antes.',
            'Se o disco estiver cheio, libere espaço e inicie de novo.',
            'Senão, volte para a versão anterior do programa e inicie essa versão.',
            'Se a atualização terminou, mas você quer voltar: execute npm run restore-copy com o escritório parado e depois inicie a versão anterior. O que você fez desde a atualização vai faltar.',
          ],
        },
        {
          title: 'Perdi minha chave de recuperação',
          steps: [
            'Enquanto o escritório ainda inicia neste Mac, nada está perdido. Execute: npm run recovery-key. Ele pede sua senha e cria uma nova chave.',
            'Depois, faça um novo backup em Configurações. Em outro Mac, os backups anteriores ainda precisam da chave anterior.',
            'Execute: npm run check-recovery-key.',
            'Se a chave do app Chaves também estiver perdida, ninguém mais pode abrir os dados, nem os backups.',
          ],
        },
        {
          title: 'Tenho um Mac novo',
          steps: [
            'No Mac antigo: execute npm run check-recovery-key, faça um novo backup e teste-o em Configurações.',
            'Copie a pasta do backup para um disco externo. Leve a chave de recuperação separada, não no mesmo disco.',
            'No Mac novo: instale o escritório, mas ainda não o inicie. Execute: npm run restore-backup, e informe o caminho dessa pasta e sua chave de recuperação.',
            'Inicie o escritório e entre com a senha da época do backup. Os modelos de IA não fazem parte do backup, então instale-os de novo.',
            'Compare suas tarefas, seus arquivos e suas memórias antes de excluir algo no Mac antigo. A partir daí, use só um dos dois.',
          ],
        },
      ],
      afterwards:
        'Depois de cada restauração, a exclusão automática fica desligada até você ligar de novo em Privacidade, e o registro de auditoria continua.',
    },
    approvals: {
      waiting: 'Aguardando você',
      none: 'Nada aguarda sua aprovação.',
      approved: (title) => `Você aprovou isto uma vez: ${title}`,
      denied: (title) => `Você negou isto: ${title}`,
      history: 'Histórico',
      historyHelp:
        'Guardado por 90 dias. Os detalhes de um pedido são apagados quando ele termina.',
      noHistory: 'Nenhum pedido foi decidido ainda.',
      requested: 'Pedido em',
      request: 'Pedido',
      state: 'Situação',
      ended: 'Decidido ou encerrado',
      result: 'Tentativa',
      states: {
        approved: 'Aprovado, ainda não usado',
        denied: 'Negado',
        expired: 'Expirado',
        withdrawn: 'Retirado',
        consumed: 'Aprovado e usado',
      },
      results: {
        succeeded: 'Bem-sucedida',
        failed: 'Falhou',
        unknown: 'Desconhecido, foi interrompida',
      },
      running: 'Não terminada',
    },
    log: {
      help: 'O que foi decidido e recusado nos últimos 90 dias. Nunca contém senhas, mensagens, nomes ou conteúdos de arquivos.',
      filters: 'Filtrar o registro de auditoria',
      everyone: 'Todos',
      category: 'Categoria',
      allCategories: 'Todas as categorias',
      outcome: 'Resultado',
      allOutcomes: 'Todos os resultados',
      from: 'De',
      to: 'Até',
      wrongDates: '“De” não pode ser depois de “Até”.',
      clear: 'Limpar filtros',
      none: 'Nenhuma entrada corresponde a estes filtros.',
      time: 'Horário',
      event: 'Evento',
      employee: 'Funcionário',
      details: 'Detalhes',
    },
    alerts: {
      now: 'Precisa de ação',
      nowHelp: 'Ficam aqui até a causa ser resolvida.',
      nothingNow: 'Nada precisa de ação.',
      review: 'Para revisar',
      reviewHelp:
        'Continuam no registro de auditoria depois que você os revisa.',
      nothing: 'Nenhum alerta para revisar.',
      more: (shown, all) =>
        `São mostrados os ${shown} mais recentes de ${all}.`,
      reviewed: 'Revisado',
      open: 'Não revisado',
      mark: 'Marcar como revisado',
      markAll: 'Marcar todos os mostrados como revisados',
      marked: 'Marcado como revisado.',
    },
    privacy: {
      title: 'O que o escritório guarda',
      help: 'Tudo fica neste Mac. Dados criptografados não podem ser lidos sem a chave que está nas suas Chaves do macOS. Números, horários e ligações entre as entradas continuam legíveis, porque o escritório precisa deles.',
      amount: 'Quantidade',
      oldest: 'Entrada mais antiga',
      users: 'Quem pode usar',
      encrypted: 'Criptografado',
      change: 'Corrigir',
      remove: 'Excluir',
      open: 'Abrir',
      kinds: {
        conversations: {
          name: 'Conversas',
          users:
            'Você e o funcionário com quem conversou. O que ele escreveu pode vir de memórias e arquivos.',
          encrypted:
            'Títulos, contexto e todas as mensagens. Não com quem você conversou nem quando.',
          change:
            'O título e o contexto. Mensagens enviadas só podem ser excluídas com a conversa.',
          remove: 'Em Conversas, uma de cada vez.',
        },
        tasks: {
          name: 'Tarefas e missões',
          users:
            'Você e o funcionário da tarefa. Em uma missão, os colegas recebem os resultados de que precisam.',
          encrypted:
            'Títulos, descrições, planos e resultados. Não quem, quando e a situação.',
          change:
            'Tarefas que não estão em andamento, concluídas ou divididas. Os resultados ficam como estão.',
          remove:
            'Em Tarefas, uma missão sempre inteira. Resultados que você salvou ficam para você, se não os excluir também.',
        },
        meetings: {
          name: 'Reuniões',
          users:
            'Você e os participantes. Tarefas criadas a partir da ata a utilizam.',
          encrypted:
            'Título, objetivo, pauta, o que foi dito e a ata. Não quem nem quando.',
          change: 'Reuniões que ainda não começaram.',
          remove:
            'Em Reuniões, uma de cada vez, com as tarefas criadas a partir dela.',
        },
        memories: {
          name: 'Memórias',
          users: 'Você e os funcionários que você escolheu para cada memória.',
          encrypted: 'O texto. Não quem pode usá-la nem quando foi criada.',
          change: 'O texto, o tipo e quem pode usá-la.',
          remove: 'Em Memórias, uma de cada vez.',
        },
        files: {
          name: 'Arquivos',
          users:
            'Você e os funcionários com permissão para a área. Áreas protegidas precisam da sua aprovação a cada vez.',
          encrypted: 'Nome, pasta e conteúdo. Não o tamanho, o tipo e a área.',
          change:
            'Nome, pasta e área. Para outro conteúdo, adicione um novo arquivo.',
          remove: 'Em Arquivos, um de cada vez.',
        },
        employees: {
          name: 'Funcionários e permissões',
          users: 'Você. Cada funcionário recebe o próprio perfil.',
          encrypted:
            'Personalidade, responsabilidades e permissões. Não nomes, cargos e departamentos.',
          change:
            'Perfil e permissões. Versões anteriores ficam até você excluí-las.',
          remove:
            'Versões anteriores de um perfil, em Equipe. Funcionários e permissões não podem ser excluídos, mas permissões podem ser retiradas.',
        },
        approvals: {
          name: 'Pedidos de aprovação',
          users: 'Só você.',
          encrypted:
            'Os detalhes, que são apagados quando um pedido termina. Não quem, o tipo e quando.',
          change: 'Não é possível, para que o registro seja confiável.',
          remove:
            'Sozinho, 90 dias depois de o pedido terminar, ou com a sua tarefa.',
        },
        audit: {
          name: 'Registro de auditoria',
          users: 'Só você.',
          encrypted: 'Tudo, exceto o número e o horário de uma entrada.',
          change: 'Não é possível, para que o registro seja confiável.',
          remove: 'Sozinho, depois de 90 dias.',
        },
        activity: {
          name: 'Pedidos à IA',
          users: 'Só você, como números no painel.',
          encrypted:
            'Nada. Contém quem, quando, para quê, qual modelo e a duração, e nenhum texto.',
          change: 'Não é possível.',
          remove:
            'Só pela idade, com a exclusão automática abaixo. Também fica depois que você exclui uma conversa, tarefa ou reunião.',
        },
        settings: {
          name: 'Seu nome e configurações',
          users: 'Só você.',
          encrypted: 'As configurações e o seu logotipo. Não o seu nome.',
          change: 'Em Configurações.',
          remove:
            'As configurações podem ser redefinidas. Isso não muda a sua senha.',
        },
      },
      deletion: {
        title: 'O que significa excluir',
        places: [
          [
            'No escritório',
            'O que você exclui some do escritório na hora e não pode ser recuperado. O escritório pergunta antes. Nada é excluído sozinho, exceto entradas de auditoria e pedidos encerrados depois de 90 dias, backups automáticos antigos e o que você escolher em “Exclusão automática”.',
          ],
          [
            'Nos backups',
            'Backups anteriores ainda contêm isso, criptografado. Some quando esses backups são excluídos, em Configurações. Restaurar um deles traz tudo de volta.',
          ],
          [
            'Nas cópias de atualização',
            'Antes de cada atualização, o escritório guardou uma cópia criptografada do banco de dados. Essas cópias ainda podem conter isso. Você pode excluir as mais antigas abaixo. Pelo menos as duas mais novas ficam.',
          ],
          [
            'Fora do escritório',
            'Arquivos que você salvou, exportações, o Time Machine e cópias em outros discos estão fora do alcance do escritório. Você mesmo precisa excluí-los.',
          ],
        ],
      },
      retention: {
        title: 'Exclusão automática',
        help: 'Exclui dados antigos sozinha, quando passam da idade que você escolher. Fica desligada até você ligar. Você sempre vê antes o que seria excluído na hora.',
        on: 'Ligada. Dados antigos são excluídos enquanto o escritório funciona.',
        off: 'Desligada. Nada daqui é excluído sozinho.',
        kinds: {
          conversations: 'Conversas sem mensagem nova',
          work: 'Tarefas, missões e reuniões encerradas',
          activity: 'Registros de pedidos à IA',
          backups: 'Backups de todos os tipos, também os feitos por você',
        },
        keep: 'Manter',
        days: (days) => `Excluir depois de ${days} dias`,
        protects: [
          'Trabalho em rascunho, em espera ou em andamento nunca é excluído, nem a missão ou reunião a que ele pertence.',
          'Memórias e arquivos ficam. Uma tarefa, missão ou reunião com um resultado salvo também fica. Você mesmo pode excluí-la.',
          'Os três backups completos mais novos sempre ficam. Antes de excluir os mais antigos, o mais novo é verificado.',
          'Trabalho e registros excluídos somem dos números do painel, também em “Desde o início”.',
          'Depois de uma restauração, fica desligada até você ligar de novo. O mesmo acontece se o escritório não foi usado por mais de 30 dias ou se o relógio estava errado.',
        ],
        check: 'Ver o que seria excluído…',
        turnOff: 'Desligar',
        dialogTitle: 'Ligar a exclusão automática?',
        dialogIntro:
          'Tudo o que está listado aqui é excluído na hora. Depois disso, o que passar da idade é excluído sem perguntar. Isso não pode ser desfeito.',
        nothing: 'Hoje nada passou da idade.',
        conversations: 'Conversas',
        activity: (count) => `Registros de pedidos à IA: ${count}.`,
        kept: (count) =>
          `Passaram da idade, mas ficam por causa de um resultado salvo: ${count}.`,
        remain:
          'Backups mais novos e cópias de atualização ainda podem conter estes dados, criptografados. Restaurar um deles traz tudo de volta.',
        confirm: 'Excluir e ligar',
      },
      copies: {
        title: 'Cópias de antes das atualizações',
        help: 'Só você pode excluí-las, nunca o escritório sozinho. Pelo menos as duas mais novas que podem ser abertas ficam, para que você possa voltar. Bancos de dados guardados à parte pelo terminal não são tocados.',
        check: 'Ver cópias mais antigas…',
        dialogTitle: 'Excluir as cópias mais antigas?',
        dialogIntro:
          'Com estas cópias você pode voltar a uma versão anterior do escritório. Depois, isso só é possível com as que ficam.',
        old: 'Estas seriam excluídas',
        kept: 'Estas ficam',
        none: 'Não há cópia mais antiga para excluir.',
        unreadable: (count) =>
          `Cópias que não podem ser abertas e não são tocadas: ${count}.`,
        confirm: 'Excluir as mais antigas',
        deleted: 'As cópias mais antigas foram excluídas.',
      },
      exportTitle: 'Exportar seus dados',
      exportHelp:
        'Você recebe um arquivo JSON que abre em qualquer editor de texto. Os arquivos são apenas listados nele. Salve o conteúdo deles um por um em Arquivos.',
      never:
        'Nunca são incluídos: sua senha, sessões, chaves, dados de acesso a outros serviços e detalhes de pedidos abertos. O escritório não guarda cópia. O registro de auditoria anota apenas quais tipos foram exportados e quantas entradas.',
      choose: 'O que exportar',
      chooseAll: 'Escolher tudo',
      warningTitle: 'O arquivo não é criptografado.',
      warning:
        'Qualquer pessoa que o receba pode ler suas conversas, memórias e resultados privados. Guarde-o em um lugar seguro, não o coloque em uma pasta enviada para a internet e exclua-o quando não precisar mais.',
      save: 'Salvar arquivo sem criptografia',
      preparing: 'Preparando o seu arquivo…',
      saved:
        'O arquivo foi entregue ao seu navegador. Todos os textos puderam ser lidos.',
      savedDamaged: (count) =>
        `O arquivo foi entregue ao seu navegador. Textos que não puderam ser lidos: ${count}. Eles estão vazios e listados em “damaged” no arquivo.`,
      failures: {
        signed_out: 'Sua sessão terminou. Entre de novo.',
        unreachable: 'O backend não respondeu. Tente de novo.',
        not_saved: 'Não funcionou, então nada foi exportado. Tente de novo.',
        invalid_password: 'Essa não é a sua senha.',
        too_many_attempts:
          'Tentativas demais. Espere um minuto e tente de novo.',
      },
      settingsTitle: 'Privacidade',
      settingsHelp:
        'Veja o que o escritório guarda, como corrigir ou excluir, e salve uma cópia legível.',
      settingsOpen: 'Abrir privacidade',
    },
    severities: {
      critical: 'Crítico',
      warning: 'Aviso',
      notice: 'Informação',
    },
    categories: {
      access: 'Entrada e acesso',
      employees: 'Funcionários e permissões',
      work: 'Trabalho e arquivos',
      approvals: 'Aprovações',
      office: 'Escritório',
      backups: 'Backups e recuperação',
      audit: 'Registro de auditoria',
    },
    outcomes: {
      done: 'Concluído',
      refused: 'Recusado',
      stopped: 'Interrompido',
      failed: 'Falhou',
      problem: 'Problema',
    },
    problems: {
      'audit-damaged':
        'O registro de auditoria foi alterado por fora, ou faltam entradas. Isto fica aqui até a parte danificada ter 90 dias. Se você não sabe o motivo, verifique quem pode usar este Mac.',
      'audit-unreadable':
        'Não é possível ler o registro de auditoria, então nada se sabe sobre ele.',
      'audit-not-saving':
        'Novas entradas não podem ser salvas no momento. O escritório tenta de novo a cada minuto. Verifique se o disco está cheio.',
      'permissions-damaged':
        'As permissões salvas foram alteradas por fora. Este funcionário não tem nenhuma até você salvá-las de novo nas configurações do funcionário.',
      'permissions-unreadable': 'Não é possível ler as permissões.',
      'recovery-key-missing':
        'Você não tem uma chave de recuperação. Se este Mac for perdido, seus dados e backups não poderão ser abertos. No seu próprio terminal, execute: npm run recovery-key',
      'backups-unreadable': 'Não é possível verificar os backups no momento.',
      'backup-missing': 'Ainda não há nenhum backup bem-sucedido.',
      'backup-failing': 'A última tentativa de fazer um backup falhou.',
      'backup-old': 'O último backup bem-sucedido tem mais de 14 dias.',
      'backup-only-here':
        'O último backup é anterior à sua chave de recuperação, então abre somente neste Mac. Faça um novo.',
      'backup-folder-missing':
        'A pasta da segunda cópia não está disponível. A cópia é feita quando o disco for conectado.',
    },
    kinds: {
      'audit-started': 'O registro de auditoria foi iniciado',
      'audit-damaged': 'Foi encontrado um dano no registro de auditoria',
      'audit-interrupted': 'Por um tempo, entradas não puderam ser salvas',
      'alerts-reviewed': 'Você revisou alertas',
      'password-set': 'A senha foi escolhida',
      'password-changed': 'A senha foi alterada',
      'password-reset': 'A senha foi redefinida no terminal',
      'signed-in': 'Entrada na sessão',
      'signed-out': 'Saída da sessão',
      'signed-out-everywhere': 'Todas as sessões encerradas',
      'sign-in-refused': 'Entrada recusada',
      'password-refused': 'Senha recusada',
      'request-refused': 'Pedido ao escritório recusado',
      'permissions-changed': 'Permissões alteradas',
      'permissions-refused': 'Alteração de permissões recusada',
      'permissions-damaged': 'Permissões foram alteradas por fora',
      'profile-changed': 'Perfil alterado',
      'models-changed': 'Escolha de modelos de IA alterada',
      'tool-refused': 'Ação de um funcionário recusada',
      'work-stopped': 'Trabalho interrompido',
      'file-read': 'Um arquivo foi lido',
      'approval-requested': 'Aprovação pedida',
      'approval-approved': 'Aprovado',
      'approval-denied': 'Aprovação negada',
      'approval-expired': 'Aprovação expirada',
      'approval-cancelled': 'Aprovação retirada',
      'approval-consumed': 'Aprovação usada',
      'approval-finished': 'Tentativa aprovada terminou',
      'approvals-damaged': 'Pedidos foram alterados por fora',
      'clock-set-back': 'O relógio foi atrasado',
      'office-paused': 'Pausa de emergência',
      'office-paused-in-terminal': 'Pausa de emergência no terminal',
      'stop-unconfirmed': 'A pausa não pôde confirmar que tudo parou',
      'office-resumed': 'Escritório retomado',
      'backup-created': 'Backup feito',
      'backup-failed': 'Backup falhou',
      'backup-refused': 'Um backup não pode ser usado',
      'backup-deleted': 'Backup excluído',
      'backup-tested': 'Backup restaurado para teste',
      'backup-restored': 'Backup restaurado',
      'restore-failed': 'Restauração falhou',
      'copy-restored': 'Uma cópia anterior foi restaurada no terminal',
      'recovery-key-changed': 'Nova chave de recuperação no terminal',
      'recovery-key-checked': 'Chave de recuperação verificada no terminal',
      'recovery-key-refused': 'Chave de recuperação errada no terminal',
      'keychain-renewed': 'Nova entrada nas Chaves no terminal',
      'data-exported': 'Dados foram exportados',
      'data-deleted': 'Dados foram excluídos definitivamente',
      'retention-enabled': 'A exclusão automática foi ligada',
      'retention-disabled': 'A exclusão automática foi desligada',
      'copies-deleted': 'Cópias de atualização antigas foram excluídas',
    },
    reasons: {
      access_revoked: 'Uma permissão foi retirada',
      file_revoked: 'Um arquivo não pode mais ser lido',
      memory_revoked: 'Uma memória não pode mais ser usada',
      not_allowed: 'Não é mais permitido',
      not_shared: 'Não compartilhado com este funcionário',
      paused: 'Pausa de emergência',
      signed_out: 'Saída da sessão',
      restarted: 'O escritório foi reiniciado',
      restored: 'Um backup foi restaurado',
      changed: 'A tarefa ou o arquivo mudou',
      clock_changed: 'O relógio mudou',
      approval_required: 'Precisa da sua aprovação',
      forbidden_tool: 'Nunca possível para um funcionário',
      invalid_parameters: 'Detalhes inválidos',
      invalid_proposal: 'Pedido inválido',
      no_task: 'Nenhuma tarefa correspondente',
      out_of_scope: 'Fora da área permitida',
      tool_disabled: 'Esta ação está desligada',
      tool_not_granted: 'Sem permissão',
      unknown_agent: 'Funcionário desconhecido',
      unknown_tool: 'Ação desconhecida',
      invalid_password: 'Senha errada',
      invalid_setup_code: 'Código de configuração errado',
      too_many_attempts: 'Tentativas demais',
      forbidden_origin: 'De outra página ou programa',
      not_authenticated: 'Sem sessão aberta',
      csrf_failed: 'Sem uma chave de página válida',
      not_available: 'Não disponível',
      not_confirmed: 'Não confirmado',
      damaged: 'Danificado',
      other_key: 'De outro escritório',
      too_new: 'De uma versão mais nova',
      no_space: 'Disco cheio',
      no_access: 'Sem acesso à pasta',
      unreachable: 'Pasta não disponível',
      in_use: 'Outro programa usa o banco de dados',
      failed: 'Problema técnico',
    },
    facts: {
      task: 'Tarefa',
      mission: 'Parte de',
      taskGone: 'não disponível',
      version: (number) => `Versão ${number}`,
      count: (number) => `Mais ${number} vezes`,
      entries: (number) => `Quantidade: ${number}`,
      changes: (added, removed) =>
        `Adicionadas: ${added} · Retiradas: ${removed}`,
      test: 'Teste',
      automatic: 'Pela idade',
      project: 'Código do projeto',
    },
  },

  agentStates: {
    available: 'Disponível',
    queued: 'Na fila',
    thinking: 'Pensando',
    working: 'Trabalhando',
    completed: 'Concluído',
    paused: 'Pausado',
    cancelled: 'Cancelado',
    error: 'Erro',
  },

  meetingRoles: {
    speaking: 'Falando',
    listening: 'Ouvindo',
    waiting: 'Na reunião',
    minutes: 'Escrevendo a ata',
  },

  team: {
    note: 'Apenas perfis. Para conversar com um funcionário, selecione-o na visualização do escritório. Lá também aparece quem está livre agora.',
    rooms: 'Salas',
    room: 'Sala',
    usedBy: 'Usada por',
    size: 'Tamanho',
    workstations: 'Estações de trabalho planejadas',
    system: 'Sistema',
    everyone: 'Todos',
  },

  settings: {
    language: 'Idioma',
    appearance: 'Aparência',
    dark: 'Escuro',
    light: 'Claro',
    account: 'Conta',
    accountHelp:
      'Seu acesso dura até 12 horas. Sair fecha o escritório neste navegador.',
    signOut: 'Sair',
    security: {
      title: 'Segurança',
      change: 'Mudar senha',
      changeHelp:
        'Isto encerra o acesso em todos os outros navegadores e interrompe respostas que estão sendo escritas. Seus dados continuam como estão.',
      present: 'Senha atual',
      submit: 'Mudar senha',
      changed: 'A senha foi mudada. Todas as outras sessões foram encerradas.',
      forgotten: 'Senha esquecida',
      forgottenHelp:
        'Ela só pode ser removida neste Mac, em um terminal na pasta do projeto. Depois você escolhe uma nova com um código de configuração, e todos os seus dados continuam. Execute:',
    },
    saved:
      'Estas configurações são salvas neste navegador. O escritório guarda uma cópia criptografada, para que os backups as incluam.',
    view: 'Visualização 3D',
    accessibility: 'Acessibilidade',
    motion: 'Movimento',
    motions: {
      system: 'Conforme o sistema',
      reduced: 'Reduzido',
      full: 'Completo',
    },
    motionHelp:
      'O movimento reduzido desliga o movimento em repouso e o deslizamento da câmera. João ainda caminha quando você o move.',
    sound: 'Som',
    muted: 'Silenciar todos os sons',
    volume: 'Volume',
    soundHelp:
      'O escritório ainda não tem som. Sua escolha fica salva para quando tiver.',
    layout: 'Barra lateral e painéis',
    wideSidebar: 'Barra lateral com nomes',
    layoutHelp:
      'O tamanho dos painéis é salvo quando você arrasta uma borda. Clique duas vezes na borda para restaurar.',
    notifications: 'Notificações',
    unreadCount: 'Mostrar o número de notificações não lidas no sino',
    brand: 'Marca da empresa',
    brandName: 'Nome do escritório',
    company: 'Nome da empresa',
    companyHelp: 'Aparece em duas telas dentro do escritório 3D.',
    slogan: 'Slogan (opcional)',
    palette: 'Cores',
    palettes: {
      violet: 'Violeta',
      blue: 'Azul',
      teal: 'Verde-azulado',
      pink: 'Rosa',
      graphite: 'Grafite',
    },
    logo: 'Logotipo',
    chooseLogo: 'Escolher uma imagem',
    removeLogo: 'Usar o símbolo original',
    logoHelp: 'PNG, JPEG ou WebP, até 5 MB. Ela fica neste computador.',
    logoFailed: 'Não foi possível usar esta imagem. Escolha outra.',
    saveBrand: 'Salvar marca',
    restoreBrand: 'Restaurar marca original',
    brandSaved: 'Marca salva.',
    brandNotSaved:
      'A marca já está em uso, mas o navegador não conseguiu salvá-la. Ela vale até você fechar a página.',
    brandRestored: 'Marca original restaurada.',
    brandHelp: 'Os funcionários e o trabalho deles não são afetados.',
    restore: 'Restaurar configurações padrão',
    restoreHelp:
      'Redefine tudo nesta página, exceto a marca. O idioma volta para inglês.',
    confirmRestore: 'Sim, restaurar',
    cancel: 'Cancelar',
    restored: 'Configurações padrão restauradas.',
  },

  backups: {
    title: 'Backups',
    help: 'Um backup contém funcionários, permissões, memórias, tarefas, arquivos e configurações, tudo criptografado. Ele fica neste computador e no disco que você escolher. Nada é enviado para a internet.',
    notCurrent: 'Sem conexão. Isto pode estar desatualizado.',
    lastSuccess: 'Último backup bem-sucedido',
    none: 'Nenhum backup ainda',
    failing: 'A última tentativa falhou.',
    noRecoveryKey:
      'Você ainda não tem uma chave de recuperação. Sem ela, os backups só abrem neste Mac. Em um terminal, execute:',
    create: 'Fazer backup agora',
    jobs: {
      backup: 'Um backup está sendo feito…',
      test: 'Um backup está sendo restaurado para teste…',
      verify: 'Um backup está sendo verificado…',
      restore: 'Um backup está sendo restaurado…',
      cleanup: 'Dados antigos estão sendo verificados…',
    },
    automatic: 'Fazer backups automaticamente enquanto o escritório funciona',
    frequency: 'Frequência',
    frequencies: {
      'twice-daily': 'Duas vezes por dia',
      daily: 'Todos os dias',
      weekly: 'Toda semana',
    },
    keepDaily: 'Backups diários a manter',
    keepWeekly: 'Backups semanais a manter',
    keepHelp:
      'Conta o backup automático mais recente de cada dia e de cada semana. Os mais antigos são excluídos sozinhos. Os que você mesmo faz ficam até você excluí-los, a não ser que você ligue a exclusão automática de backups antigos em Privacidade.',
    destination: 'Segunda cópia nesta pasta (opcional)',
    destinationHelp:
      'Por exemplo, em um disco externo. No Finder, selecione a pasta e pressione Option-Command-C para copiar o caminho. Pastas enviadas por um serviço on-line são recusadas.',
    notConnected:
      'Esta pasta não está disponível agora. A cópia será feita quando o disco for conectado.',
    save: 'Salvar configurações de backup',
    saved: 'Configurações de backup salvas.',
    list: 'Backups disponíveis',
    madeAt: 'Feito em',
    kind: 'Tipo',
    kinds: {
      automatic: 'Automático',
      manual: 'Feito por você',
      'before-restore': 'Antes de uma restauração',
    },
    size: 'Tamanho',
    place: 'Local',
    local: 'Este Mac',
    external: 'Segunda pasta',
    state: 'Estado',
    states: {
      ok: 'Utilizável',
      damaged: 'Danificado',
      other_key: 'De outro escritório',
      too_new: 'De uma versão mais nova',
    },
    contents: 'Conteúdo',
    contentsText: (
      employees: string,
      tasks: string,
      memories: string,
      files: string,
      conversations?: string,
    ) =>
      `Funcionários: ${employees} · Tarefas: ${tasks} · Memórias: ${memories} · Arquivos: ${files}${conversations === undefined ? '' : ` · Conversas: ${conversations}`}`,
    opens: 'Abre',
    withRecoveryKey:
      'Neste Mac e, com a sua chave de recuperação, em outros lugares',
    onlyHere: 'Só neste Mac, porque não tem chave de recuperação',
    named: (time: string) => `Backup de ${time}`,
    damagedFiles: (count: number, text: string) =>
      count === 1
        ? 'Um arquivo já estava danificado quando este backup foi feito.'
        : `${text} arquivos já estavam danificados quando este backup foi feito.`,
    checking: 'Verificando tudo. Isto pode levar um minuto…',
    complete: 'Este backup está completo e sem danos.',
    tested:
      'O teste deu certo. Este backup pode ser restaurado. Nada no escritório foi alterado.',
    test: 'Testar restauração',
    testHelp:
      '“Testar restauração” restaura este backup em uma pasta própria, verifica tudo e exclui essa pasta de novo. O escritório fica como está.',
    testedAt: (time) => `Você testou este backup com sucesso: ${time}.`,
    notTested:
      'Este backup ainda não foi testado. Volte e escolha “Testar restauração” antes.',
    back: 'Voltar',
    verify: 'Verificar',
    remove: 'Excluir backup',
    deleteHelp:
      'Este backup será excluído para sempre, em todos os locais mostrados aqui.',
    restore: 'Restaurar…',
    restoreHelp: 'Isto substitui tudo no escritório por este backup.',
    restoreKeeps:
      'Antes, o estado atual é guardado como backup, para você poder voltar.',
    restorePassword:
      'O escritório reinicia. Você entra com a senha da época do backup.',
    restoreTasks:
      'As conversas voltam a ser as do backup. As tarefas que esperavam na época só começam quando você as iniciar.',
    restoreAfter:
      'Depois disso, a exclusão automática fica desligada até você ligar de novo. O registro de auditoria continua.',
    password: 'Sua senha atual',
    confirmRestore: 'Substituir tudo',
    restarting:
      'O backup está completo. O escritório reinicia agora. Entre novamente em instantes.',
    history: 'Histórico',
    events: {
      created: (backup: string) => `Backup feito: ${backup}`,
      failed: (backup: string) => `O backup falhou. ${backup}`.trim(),
      copied: (backup: string) => `Copiado para a segunda pasta: ${backup}`,
      'copy-failed': (backup: string) =>
        `Não copiado para a segunda pasta: ${backup}.`,
      verified: (backup: string) => `Verificado, sem danos: ${backup}`,
      tested: (backup) => `Restaurado para teste: ${backup}`,
      'verify-failed': (backup: string) => `A verificação falhou: ${backup}.`,
      deleted: (backup: string) => `Você excluiu: ${backup}`,
      expired: (backup: string) => `Antigo excluído: ${backup}`,
      restored: (backup: string) => `Restaurado: ${backup}`,
      'restore-failed': (backup: string) =>
        `Não restaurado, nada foi alterado: ${backup}.`,
    },
    problems: {
      damaged: 'Está danificado.',
      other_key: 'Pertence a outro escritório.',
      too_new: 'É de uma versão mais nova.',
      no_space: 'Não há espaço suficiente no disco.',
      no_access: 'O macOS não permitiu o acesso à pasta.',
      unreachable: 'A pasta não está disponível.',
      in_use: 'Outro programa está usando o banco de dados.',
      failed: 'O motivo não é conhecido.',
    },
    failures: {
      signed_out: 'Sua sessão terminou. Entre novamente.',
      unreachable: 'Não funcionou. Verifique a conexão e tente novamente.',
      busy: 'Outro backup ou verificação ainda está em andamento. Tente novamente em instantes.',
      damaged: 'Este backup está danificado. Nada foi alterado.',
      other_key:
        'Este backup pertence a outro escritório. Ele só pode ser restaurado em um terminal, com npm run restore-backup.',
      too_new: 'Este backup é de uma versão mais nova do escritório.',
      missing: 'Este backup não está mais lá. O disco está conectado?',
      storage_full: 'Não há espaço suficiente no disco.',
      invalid_password: 'Esta não é a sua senha.',
      too_many_attempts:
        'Tentativas demais. Espere um minuto e tente novamente.',
      folder_missing: 'Esta pasta não existe. O disco está conectado?',
      folder_protected: 'O escritório não pode gravar nesta pasta.',
      folder_refused:
        'Escolha outra pasta. Esta pertence ao escritório ou a um repositório de código.',
      folder_synced:
        'Um serviço on-line envia esta pasta. Escolha uma que fique só nos seus discos.',
    },
  },

  build: {
    notSaved:
      'Salvar chega em uma etapa posterior. Suas alterações ficam até você recarregar a página ou sair da conta. A visão do escritório e os funcionários continuam usando o escritório salvo.',
    undo: 'Desfazer',
    redo: 'Refazer',
    discard: 'Descartar alterações',
    discardTitle: 'Descartar todas as alterações?',
    discardText:
      'Os móveis voltam ao escritório salvo. Isso não pode ser desfeito.',
    discardConfirm: 'Sim, descartar',
    fine: 'Grade fina: 5 cm em vez de 25 cm (G)',
    room: 'Sala',
    item: 'Móvel',
    none: 'Nada selecionado',
    fixedName: (name) => `${name} (fixo)`,
    position: (x, z) =>
      `Centro: ${x} m da parede oeste, ${z} m da parede norte`,
    move: 'Mover',
    rotate: 'Girar (R)',
    place: 'Colocar',
    start: 'Clique em um móvel ou escolha-o na lista.',
    ready: 'Pressione Enter ou use Mover e depois escolha um novo lugar.',
    fits: 'Cabe aqui. Clique ou pressione Enter para colocar.',
    checking: 'Livre até agora. Verificando se tudo continua acessível…',
    fixed: {
      installed: 'É fixo: pertence a este lugar do prédio.',
      support: 'É fixo, porque há outro objeto em cima.',
      workstation:
        'É fixo, porque pertence à estação de trabalho de um funcionário ou à sua.',
      meeting: 'É fixo, porque as reuniões usam esta mesa e suas cadeiras.',
    },
    rules: {
      'too-many-items': 'Não há espaço no escritório para mais móveis.',
      'repeated-id': 'Este móvel já existe.',
      'unknown-room': 'Esta sala não existe.',
      'outside-room': 'O móvel precisa ficar inteiramente dentro de uma sala.',
      'touches-wall': 'Há uma parede no caminho.',
      'blocks-entrance': 'Bloquearia uma entrada.',
      'blocks-route': 'Bloquearia uma rota marcada.',
      overlaps: (name) => `Há algo no caminho: ${name}.`,
      'rugs-overlap': (name) =>
        `Fica sobre outro tapete: ${name}. Isso é permitido.`,
      'seat-unreachable': (name) =>
        `Ninguém mais conseguiria chegar a este assento: ${name}.`,
      ownSeat: 'Ninguém conseguiria chegar a este assento aqui.',
      workstation: (room) => `Fecharia uma estação de trabalho: ${room}.`,
      meetingPoint: (room) => `Fecharia um lugar para ficar em pé: ${room}.`,
    },
    helpKeys: 'Móveis, pelo teclado:',
    helpKeysText:
      'escolha na lista do painel e depois clique na visualização 3D ou chegue a ela com Tab. As setas movem, R gira, Enter coloca e Esc devolve ao lugar. G muda a grade. Ctrl ou Cmd + Z desfaz, e com Shift refaz.',
    helpMouseText:
      'clique em um móvel, escolha Mover e clique no novo lugar. Arraste para mover a câmera, arraste com o botão direito para girá-la e use a roda para o zoom.',
  },
  view: {
    label: 'Prévia do escritório em 3D',
    canvas: 'Visualização 3D',
    loading: 'Carregando a visualização 3D…',
    unreachable:
      'João não consegue chegar até lá. Clique em um lugar livre no chão.',
    charactersFailed:
      'Não foi possível carregar os personagens. Recarregue a página para tentar novamente.',
    following: (name) => `A câmera segue ${name}.`,
    deskIn: (name, room) => `Mesa de ${name}: ${room}`,
    stopFollowing: 'Parar (Esc)',
    exitFocusMode: 'Sair do modo foco (Esc)',
    unavailable: 'Visualização 3D indisponível',
    unavailableHelp:
      'Seu navegador não conseguiu iniciar ou manter o WebGL 2. O restante da página continua funcionando, e a',
    teamLink: 'página da equipe',
    teamLinkHelp: 'lista todas as pessoas e salas.',
    tryAgain: 'Tentar novamente',
  },

  toolbar: {
    label: 'Controles de visualização',
    rotateLeft: 'Girar à esquerda',
    rotateRight: 'Girar à direita',
    pan: 'Mover',
    panUp: 'Mover para cima',
    panLeft: 'Mover para a esquerda',
    panRight: 'Mover para a direita',
    panDown: 'Mover para baixo',
    zoomOut: 'Afastar',
    zoomIn: 'Aproximar',
    reset: 'Restaurar visualização',
    names: 'Nomes dos funcionários',
    guides: 'Guias de navegação',
    options: 'Opções de visualização',
    quality: 'Qualidade gráfica',
    idleMovement: 'Movimento em repouso',
    demo: 'Demonstração de animação',
    demoHelp: (employees) =>
      `A demonstração mostra um movimento em todos os ${employees} funcionários. É só uma prévia: ninguém está trabalhando nem conversando.`,
    help: 'Controles e ajuda',
    fullscreen: 'Tela cheia',
    noFullscreen: 'Tela cheia (não disponível neste navegador)',
    focusMode: 'Modo foco',
  },

  quality: { low: 'Baixa', medium: 'Média', high: 'Alta' },

  animations: {
    idle: 'Desligada (em pé)',
    walking: 'Caminhando no lugar',
    sitting: 'Sentar',
    typing: 'Digitar',
    talking: 'Conversa',
    speaking: 'Falar em uma reunião',
  },

  help: {
    move: 'Mover João:',
    moveText:
      'clique em um lugar livre no chão. Pelo teclado, clique na visualização 3D ou chegue a ela com Tab e mantenha pressionadas as teclas W, A, S, D ou as setas. Para cima é sempre para longe de você, seja qual for a rotação da visualização. João desvia de paredes, móveis e pessoas.',
    camera: 'Câmera, pelo teclado:',
    cameraText:
      'Shift + setas para mover, Q e E para girar, mais e menos para o zoom e Home para restaurar. Qualquer um deles para de seguir um funcionário, e Esc também.',
    mouse: 'Mouse:',
    mouseText:
      'arraste para mover a câmera, arraste com o botão direito para girar, use a roda para o zoom e clique em uma pessoa para selecioná-la.',
  },

  activity: {
    filter: 'Filtrar atividade',
    list: 'Lista de atividades',
    noAgents:
      'Ainda não há atividade de agentes. As conversas ficam no painel do funcionário.',
    filters: {
      all: 'Tudo',
      tasks: 'Tarefas',
      conversations: 'Conversas',
      meetings: 'Reuniões',
      approvals: 'Aprovações',
      system: 'Sistema',
      errors: 'Erros',
    },
    empty: {
      all: 'Nada aconteceu ainda',
      tasks: 'Ainda não há atividade de tarefas',
      conversations: 'Ainda não há conversas',
      meetings: 'Ainda não há reuniões',
      approvals: 'Ainda não há pedidos de aprovação',
      system: 'Ainda não há eventos do sistema',
      errors: 'Nenhum erro',
    },
    kinds: {
      task: 'Tarefa',
      conversation: 'Conversa',
      meeting: 'Reunião',
      approval: 'Aprovação',
      file: 'Arquivo',
      memory: 'Memória',
      system: 'Sistema',
    },
    levels: {
      info: 'Informação',
      success: 'Sucesso',
      warning: 'Aviso',
      error: 'Erro',
    },
    times: (count) => `${count} vezes`,
  },

  events: {
    'backend-connected': 'Backend conectado',
    'backend-unavailable': 'Backend indisponível',
    'backend-lost': 'Conexão com o backend perdida',
    'backend-restored': 'Conexão com o backend restabelecida',
    'view-unavailable': 'Visualização 3D indisponível',
    'characters-unavailable': 'Não foi possível carregar os personagens',
    'office-paused': 'Você pausou o escritório. Todo o trabalho da IA parou',
    'office-resumed': 'Você retomou o escritório',
    'backup-created': 'Um backup foi feito',
    'backup-failed': 'Um backup falhou. Veja Backups nas Configurações.',
    'backup-restored': 'Um backup foi restaurado',
    'restore-failed':
      'Não foi possível restaurar um backup. Nada foi alterado.',
    'demo-approval': 'Um funcionário pede sua aprovação.',
    'demo-completed': 'Uma tarefa foi concluída.',
    'demo-failed': 'Uma tarefa falhou.',
  },

  agentEvents: {
    'request-queued': (name) => `${name} aguarda a IA`,
    'request-started': (name) => `${name} começou uma resposta`,
    'request-answered': (name) => `${name} respondeu`,
    'request-cancelled': (name) => `O pedido para ${name} foi cancelado`,
    'request-failed': (name) => `${name} não conseguiu responder.`,
    'approval-requested': (name) => `${name} pede sua aprovação`,
    'approval-approved': (name) => `Você aprovou um pedido de ${name}`,
    'approval-denied': (name) => `Você negou um pedido de ${name}`,
    'approval-expired': (name) => `Um pedido de ${name} expirou`,
    'approval-cancelled': (name) => `Um pedido de ${name} foi retirado`,
  },

  taskEvents: {
    'task-created': (name, task) => `Você salvou ${task} para ${name}`,
    'task-queued': (name, task) => `Você deu a ${name} ${task}`,
    'task-started': (name, task) => `${name} começou ${task}`,
    'task-completed': (name, task) => `${name} concluiu ${task}`,
    'task-failed': (name, task) => `${name} não conseguiu concluir ${task}.`,
    'task-cancelled': (name, task) => `Você cancelou ${task} (${name})`,
    'task-held': (name, task) => `A pausa interrompeu ${task} (${name})`,
    'task-interrupted': (name, task) =>
      `O backend foi reiniciado. Espera por você: ${task} (${name})`,
    'task-planned': (name, task) => `${name} sugere um plano para ${task}`,
    'task-unclear': (name, task) => `${name} tem perguntas sobre ${task}`,
    'task-plan-accepted': (name, task) =>
      `Você aceitou o plano para ${task} (${name})`,
    'task-plan-rejected': (name, task) =>
      `Você recusou o plano para ${task} (${name})`,
    'task-delegated': (name, task) =>
      `${name} recebeu uma parte de um plano: ${task}`,
    'task-parts-ended': (name, task) =>
      `Todas as partes terminaram: ${task} (${name})`,
    'task-report-queued': (name, task) =>
      `${name} reúne os resultados. Tarefa: ${task}`,
    'task-report-approved': (name, task) =>
      `Você deixou ${name} reunir o que há para ${task}`,
    'task-completed-partly': (name, task) =>
      `${name} concluiu ${task}, mas faltam partes`,
    'task-ready': (name, task) => `${name} pode continuar com ${task}`,
    'task-blocked': (name, task) =>
      `${name} não pode continuar com ${task}. Espera por você`,
  },

  meetingEvents: {
    'meeting-created': (_name, meeting) => `Você preparou ${meeting}`,
    'meeting-proposed': (name, meeting) => `${name} propõe ${meeting}`,
    'meeting-started': (name, meeting) =>
      `Você iniciou ${meeting}, conduzida por ${name}`,
    'meeting-spoke': (name, meeting) => `${name} falou. Onde: ${meeting}`,
    'meeting-remarked': (_name, meeting) => `Você disse algo. Onde: ${meeting}`,
    'meeting-answered': (name, meeting) =>
      `${name} respondeu a você. Onde: ${meeting}`,
    'meeting-answer-skipped': (_name, meeting) =>
      `Você continuou sem uma resposta: ${meeting}`,
    'meeting-your-turn': (_name, meeting) =>
      `Todos já falaram e é a sua vez: ${meeting}`,
    'meeting-stopped': (_name, meeting) => `Você pausou ${meeting}`,
    'meeting-held': (_name, meeting) => `A pausa interrompeu ${meeting}`,
    'meeting-interrupted': (_name, meeting) =>
      `O backend foi reiniciado. Espera por você: ${meeting}`,
    'meeting-blocked': (_name, meeting) =>
      `Não pode continuar e espera por você: ${meeting}.`,
    'meeting-completed': (name, meeting) =>
      `${name} escreveu a ata: ${meeting}`,
    'meeting-cancelled': (_name, meeting) => `Você cancelou ${meeting}`,
    'meeting-tasks-added': (_name, meeting) =>
      `Você criou tarefas das ações: ${meeting}`,
  },

  fileEvents: {
    'file-added': (file) => `Você adicionou ${file}`,
    'file-changed': (file) => `Você mudou os dados de ${file}`,
    'file-deleted': (file) => `Você excluiu ${file}`,
  },

  notifications: {
    title: 'Notificações',
    unread: (count) => `Notificações, não lidas: ${count}`,
    markAllRead: 'Marcar todas como lidas',
    markRead: 'Marcar como lida',
    read: 'Lida',
    clear: 'Limpar',
    empty:
      'Nenhuma notificação. Pedidos de aprovação e problemas aparecerão aqui.',
    showExamples: 'Mostrar exemplos',
    examplesHelp: 'Três avisos de demonstração.',
  },

  tasks: {
    showOlder: 'Mostrar tarefas encerradas mais antigas',
    demoTitle: 'Dados de demonstração.',
    demoText:
      'Estas tarefas são inventadas. Ninguém está trabalhando nelas, e elas não são contadas em nenhum outro lugar.',
    noneTitle: 'Ainda não há tarefas.',
    noneText: 'Dê a primeira a um funcionário com “Nova tarefa”.',
    unknownTitle: 'Sem conexão com o backend.',
    unknownText: 'O que aparece aqui pode estar desatualizado.',
    showDemo: 'Mostrar tarefas de demonstração',
    employee: 'Funcionário',
    everyone: 'Todos',
    create: 'Nova tarefa',
    edit: 'Editar tarefa',
    title: 'Título',
    description: 'O que deve ser feito?',
    choose: 'Escolha…',
    priority: 'Prioridade',
    deadline: 'Prazo',
    deadlineOptional: 'Prazo (opcional)',
    overdue: 'Atrasada',
    onlyText:
      'O funcionário escreve um texto como resultado. Nada é enviado, reservado ou alterado fora do escritório.',
    pausedHelp:
      'O escritório está pausado. Você pode salvar tarefas e iniciá-las depois de retomar.',
    saveDraft: 'Salvar rascunho',
    save: 'Salvar',
    start: 'Iniciar',
    startAgain: 'Iniciar de novo',
    cancelTask: 'Cancelar tarefa',
    close: 'Fechar',
    createdAt: 'Criada em',
    result: 'Resultado',
    partialResult: 'Resultado incompleto',
    writtenBy: (model) => `Escrito por ${model}.`,
    history: 'Tentativas',
    attempt: (number) => `Tentativa ${number}`,
    none: 'Nenhuma',
    more: (count) => `e mais ${count}`,
    worksOn: (title) => `Trabalha em “${title}”`,
    named: (title) => `a tarefa “${title}”`,
    unnamed: 'uma tarefa',
    inProgressHelp: 'Tarefas em que um funcionário trabalha agora',
    completedHelp: 'Tarefas com um resultado completo',
    plan: {
      choose: 'Planejar com a equipe',
      chooseHelp:
        'Primeiro o funcionário sugere como dividir isto entre a equipe. Nada começa antes de você aceitar o plano. Memórias privadas não são usadas, porque outros leem os textos.',
      noFiles:
        'Uma tarefa com arquivos não pode ser planejada com a equipe. Anexe-os a uma das partes dela.',
      title: 'Plano sugerido',
      help: 'Desmarque as partes que você não quer. As partes aceitas viram tarefas e começam logo.',
      helpLinked:
        'Uma parte que precisa de outra é escolhida junto com ela e espera pelo resultado.',
      needs: (titles) => `Precisa antes de: ${titles}`,
      needed: 'Precisa antes de',
      contributions: 'Usado de colegas',
      contributionsHelp:
        'Foi exatamente isto que o funcionário recebeu na última tentativa.',
      from: (name) => `De ${name}`,
      shortened: 'Incompleto. Marcas no texto mostram onde e por quê.',
      incomplete: 'incompleto',
      questions: 'Perguntas em aberto',
      answer:
        'Para responder, edite a descrição da tarefa e peça um novo plano.',
      accept: 'Aceitar plano',
      reject: 'Recusar plano',
      again: 'Planejar de novo',
      parts: 'Partes',
      partOf: (title) => `Parte de “${title}”`,
      waits: 'Um plano espera pela sua decisão.',
      unclear: 'Há perguntas antes de poder planejar isto.',
      ended:
        'Nem todas as partes estão concluídas. Inicie uma parte de novo ou mande reunir o que há.',
    },
    report: {
      title: 'Relatório final',
      titlePartial: 'Relatório final, incompleto',
      ready: (name) =>
        `Todas as partes estão concluídas. ${name} pode reuni-las em um só texto.`,
      gaps: 'Nem tudo está pronto. Você pode iniciar uma parte de novo ou mandar reunir as partes prontas sem estas:',
      gapsHelp:
        'O relatório então diz o que falta. Depois disso, nenhuma parte pode ser iniciada de novo.',
      cancels: 'Estas partes não estão concluídas e seriam canceladas:',
      confirmCancel: 'Cancelar estas partes quando o relatório estiver pronto',
      write: 'Escrever relatório final',
      writeAnyway: 'Reunir o que há',
      partial: 'ela mesma incompleta',
      basis: 'Em que o relatório se baseia',
      basisAll: 'Todas as partes foram usadas. O escritório registrou isto.',
      basisPartial:
        'Você aceitou um relatório com lacunas. O escritório registrou como cada parte estava naquele momento.',
      used: 'Usada',
      check:
        'A IA pode juntar textos corretos de forma errada. Compare os números e datas importantes com as partes.',
      usedPartial: 'Usada, mas ela mesma incompleta',
      missing: 'Falta',
      isPartial: 'O relatório final está incompleto: faltam partes.',
      isWritten:
        'Os resultados das partes estão sendo reunidos no relatório final.',
      problems: {
        cut_off:
          'O relatório final atingiu o limite de tamanho. Você pode pedir que ele seja escrito de novo.',
        too_long:
          'A tarefa e os resultados juntos são longos demais para o modelo.',
        dependency:
          'Nem todas as partes estão concluídas. Inicie uma parte de novo ou mande reunir o que há.',
        not_allowed:
          'As permissões não deixam mais este funcionário trabalhar com um colega cujo texto é necessário.',
        memory_revoked:
          'Um texto pronto se baseia em uma memória que foi apagada ou que quem escreve o relatório não pode mais usar.',
        not_shared:
          'Um texto pronto parece conter um segredo, então não é usado.',
        unreadable: 'Um texto pronto está danificado e não pode ser lido.',
        file_revoked:
          'Um texto pronto se baseia em um arquivo que foi excluído ou que quem escreve o relatório não pode ler.',
      },
    },
    problems: {
      paused: 'Interrompida pela pausa de emergência. Inicie quando quiser.',
      interrupted:
        'O backend parou durante esta tarefa. Verifique antes de iniciar de novo.',
      cut_off:
        'O resultado atingiu o limite de tamanho. Peça menos ou divida a tarefa.',
      too_long: 'Isto é longo demais para o modelo. Encurte a descrição.',
      invalid_plan:
        'O plano sugerido não pôde ser usado, então nada foi criado. Peça um novo plano ou descreva a tarefa com mais clareza.',
      dependency:
        'Uma parte de que esta precisa parou. Inicie aquela parte de novo ou cancele esta.',
      not_allowed:
        'As permissões não permitem mais este trabalho para este funcionário. Escolha outra pessoa ou cancele.',
      memory_revoked:
        'Uma memória usada nesta parte, ou em um resultado de que ela precisa, foi apagada ou não é mais permitida para este funcionário. Escolha alguém que possa usá-la ou cancele esta parte.',
      not_shared:
        'Um resultado de que esta parte precisa parece um segredo, então não foi dado a este funcionário.',
      unreadable:
        'Um resultado de que esta parte precisa está danificado e não pode ser lido.',
      file_revoked:
        'Um arquivo usado nesta tarefa, ou em um resultado de que ela precisa, foi excluído ou não é para este funcionário. Edite a tarefa, ou mude a permissão ou a área do arquivo.',
      file_unusable:
        'Um arquivo anexado está danificado, ou nada nele pode ser usado. Edite a tarefa e escolha outro.',
      approval_denied:
        'Você não permitiu a leitura de um arquivo anexado. Inicie a tarefa de novo para receber um novo pedido, ou edite-a e remova o arquivo.',
      approval_ended:
        'O pedido de aprovação expirou, ou você saiu. Inicie a tarefa de novo para receber um novo pedido.',
    },
    failures: {
      model_unavailable:
        'Este modelo não está instalado, ou o provedor não responde. A tarefa não foi salva.',
      signed_out: 'Sua sessão terminou. Entre novamente.',
      unreachable: 'O backend não confirmou isto. Tente novamente.',
      outdated:
        'A tarefa mudou nesse meio-tempo. Feche isto e verifique de novo.',
      paused: 'O escritório está pausado.',
      too_many:
        'Há tarefas abertas demais. Conclua ou cancele algumas primeiro.',
      not_allowed:
        'As permissões ou os limites não permitem isto para este funcionário.',
      blocked: 'Uma parte de que esta precisa parou. Inicie aquela primeiro.',
      incomplete: 'Falta algo para o relatório. Feche isto e verifique.',
      closed:
        'O relatório final está sendo escrito ou está pronto, então esta parte fica como está.',
      file_refused:
        'Este funcionário não pode ler um arquivo anexado, ou ele foi excluído. Remova-o ou escolha outra pessoa.',
      file_unusable:
        'Um arquivo anexado está danificado, ou nada nele pode ser usado. Remova-o.',
    },
    asksApproval:
      'Esta tarefa precisa da sua aprovação para ler um arquivo protegido. O pedido está nas notificações.',
    attemptKinds: { text: 'texto', plan: 'plano', report: 'relatório final' },
    attemptStates: {
      running: 'em execução',
      completed: 'concluída',
      failed: 'com falha',
      cancelled: 'cancelada',
      interrupted: 'interrompida',
    },
    count: 'tarefas',
    demoCount: 'tarefas de demonstração',
    columns: {
      planned: { title: 'A fazer', empty: 'Nada a fazer' },
      running: { title: 'Em andamento', empty: 'Nada em andamento' },
      waiting: { title: 'Aguardando', empty: 'Nada aguardando' },
      completed: { title: 'Concluídas', empty: 'Nada concluído' },
      stopped: {
        title: 'Com falha ou canceladas',
        empty: 'Nada com falha ou cancelado',
      },
    },
    states: {
      draft: 'Rascunho',
      queued: 'Na fila',
      running: 'Em execução',
      waiting_dependency: 'Aguardando outra tarefa',
      waiting_input: 'Aguardando você',
      awaiting_approval: 'Aguardando sua aprovação',
      completed: 'Concluída',
      failed: 'Com falha',
      cancelled: 'Cancelada',
    },
    priorities: {
      high: 'Prioridade alta',
      medium: 'Prioridade média',
      low: 'Prioridade baixa',
    },
  },

  deletion: {
    open: 'Excluir…',
    title: (name) => `Excluir “${name}” definitivamente?`,
    allVersions: 'Excluir todas as versões anteriores…',
    onlyMission:
      'Esta tarefa faz parte de uma missão. Ela só pode ser excluída com a missão inteira.',
    forGood:
      'Tudo o que está listado aqui é excluído junto do escritório. Isso não pode ser desfeito.',
    tasks: 'Tarefas',
    meetings: 'Reuniões',
    files: 'Resultados salvos',
    unreadable: 'Este nome não pode ser lido',
    versions: (numbers) =>
      `Versões anteriores do perfil: ${numbers}. A versão atual fica.`,
    approvals: (count) =>
      `Pedidos de aprovação encerrados que também são excluídos: ${count}.`,
    memories: (count) =>
      `Memórias destas tarefas que ficam: ${count}. Quem pode usá-las não muda. Só a ligação com a tarefa some.`,
    backups:
      'Backups anteriores e cópias de atualização ainda podem conter estes dados, criptografados. Restaurar um deles traz tudo de volta.',
    outside:
      'Arquivos que você salvou fora do escritório e exportações não são excluídos. O registro de auditoria anota que tipo de dado foi excluído e quanto, sem nomes nem textos.',
    deleteFiles: 'Excluir também os resultados salvos',
    filesStay:
      'Eles ficam em Arquivos como “Só eu”. Os funcionários não podem mais usá-los, mesmo que você os tenha compartilhado.',
    filesGo:
      'Eles são excluídos definitivamente, também onde outro trabalho os utiliza.',
    running:
      'Algo aqui ainda está em andamento ou na fila. Cancele primeiro e depois verifique de novo.',
    again: 'Verificar de novo',
    confirm: 'Excluir definitivamente',
    failures: {
      signed_out: 'Sua sessão terminou. Entre de novo.',
      unreachable:
        'O backend não respondeu. Verifique de novo para saber se foi excluído.',
      not_saved: 'Não funcionou, então nada foi excluído. Tente de novo.',
      invalid_password: 'Essa não é a sua senha. Nada foi excluído.',
      too_many_attempts: 'Tentativas demais. Espere um minuto e tente de novo.',
      outdated:
        'Algo mudou, então nada foi excluído. Veja primeiro a nova lista.',
      running: 'Algo está em andamento de novo, então nada foi excluído.',
      busy: 'Um backup ou uma verificação ainda está em andamento, então nada foi excluído. Tente de novo daqui a pouco.',
      paused:
        'O escritório está pausado, então nada foi excluído nem ativado. Retome primeiro.',
      gone: 'Isto não existe mais ou não pode ser excluído sozinho.',
    },
  },
  meetings: {
    showOlder: 'Mostrar reuniões encerradas mais antigas',
    noneTitle: 'Ainda não há reuniões.',
    noneText:
      'Prepare a primeira com “Nova reunião” ou pergunte a um funcionário, em uma tarefa, se uma reunião ajudaria.',
    create: 'Nova reunião',
    edit: 'Editar reunião',
    prepare: 'Salvar',
    topic: 'Tema',
    purposeOptional: 'O que deve resultar dela? (opcional)',
    agenda: 'Pauta',
    agendaHelp: (points, characters) =>
      `Um ponto por linha, no máximo ${points}, cada um com até ${characters} caracteres.`,
    participants: 'Participantes',
    participantsHelp: (fewest, most) =>
      `Escolha de ${fewest} a ${most} funcionários.`,
    length: (turns) => `${turns} contribuições em rodadas iguais, depois a ata`,
    progress: (spoken, turns) => `${spoken} de ${turns} contribuições`,
    leader: 'Conduz e escreve a ata',
    leads: 'conduz',
    taskOptional: 'Sobre uma tarefa (opcional)',
    taskHelp:
      'Os participantes recebem o título e a descrição desta tarefa, mas não o resultado nem os arquivos.',
    onlyText:
      'Os funcionários só discutem por escrito. Nada é enviado, reservado ou decidido sem você.',
    about: 'Sobre a tarefa:',
    aboutThis: 'Reunião sobre isto:',
    fromMeeting: 'Criada na reunião:',
    start: 'Iniciar reunião',
    goOn: 'Continuar',
    stop: 'Pausar reunião',
    finish: 'Encerrar com ata',
    finishHelp:
      'Ninguém mais fala. A ata é escrita sobre o que foi dito até agora.',
    minutesAgain: 'Escrever a ata',
    cancel: 'Cancelar reunião',
    decline: 'Recusar',
    kept: 'O que foi dito fica guardado. Você decide se ela continua.',
    pausedHelp:
      'O escritório está pausado. Você pode preparar reuniões e iniciá-las depois de retomar.',
    speaks: (name) => `${name} está falando…`,
    writesMinutes: (name) => `${name} está escrevendo a ata…`,
    waitsForAi: 'Aguardando a IA…',
    thinks: (name) => `${name} está pensando…`,
    answersYou: (name) => `${name} está respondendo a você…`,
    open: 'Abrir reunião',
    sit: 'Sentar-se',
    standUp: 'Levantar-se',
    attend: 'Eu participo',
    attendHelp:
      'Você pode dizer algo e fazer perguntas. Depois da última contribuição, a reunião espera por você.',
    observeHelp: 'Você só observa. A ata é escrita sem esperar por você.',
    say: 'Dizer algo',
    remark: 'Seu comentário ou pergunta',
    remarkTo: 'Para',
    everyone: 'Todos',
    toEveryone: 'todos',
    youTo: (name) => `Você para ${name}`,
    wantAnswer: 'Pedir uma resposta',
    sendRemark: 'Dizer',
    remarksLeft: (remarks, answers) =>
      `Restam nesta reunião: comentários ${remarks}, respostas ${answers}. Quem conduz responde às perguntas para todos.`,
    noRemarksLeft: 'Você já usou todos os seus comentários nesta reunião.',
    answersTo: (number) => `Responde a ${number}`,
    answerOpen: (name) => `${name} ainda não respondeu.`,
    answerSkipped: (name) => `Sem resposta de ${name}.`,
    askAnother: 'Perguntar também a outra pessoa',
    skipAnswer: 'Continuar sem a resposta',
    condensed:
      'Contribuições mais antigas foram encurtadas aqui para o modelo. Seus comentários, não.',
    inOne: 'Participa de uma reunião',
    discussion: 'Discussão',
    minutes: 'Ata',
    decisions: 'Decisões sugeridas',
    questions: 'Perguntas em aberto',
    actions: 'Próximas ações',
    actionsHelp:
      'São sugestões. Escolha as que você quer. Cada uma vira o rascunho de uma tarefa e só começa quando você iniciar.',
    noActions: 'Não há nenhuma.',
    from: (numbers) => `(com base em ${numbers})`,
    addTasks: 'Criar tarefas das escolhidas',
    openTask: 'Abrir a tarefa',
    proposal: 'Proposta',
    proposedBy: (name) => `${name} propõe esta reunião.`,
    ask: 'Uma reunião ajudaria?',
    askHelp:
      'O funcionário responde e pode preparar uma reunião. Nada começa sem você.',
    thinking: (name) => `${name} está pensando nisso…`,
    proposed: 'Há uma proposta para você.',
    notNeeded: 'Não é preciso uma reunião.',
    invalidProposal: 'A proposta não pôde ser usada, então nada foi criado.',
    named: (title) => `a reunião “${title}”`,
    unnamed: 'uma reunião',
    states: {
      draft: 'Não iniciada',
      running: 'Em andamento',
      waiting: 'Aguardando você',
      completed: 'Concluída',
      cancelled: 'Cancelada',
    },
    problems: {
      cut_off: 'A ata atingiu o limite de tamanho.',
      interrupted: 'O backend parou durante esta reunião.',
      invalid_minutes:
        'A ata não correspondia ao que foi dito, então não foi usada.',
      not_allowed: 'Alguém não pode mais participar.',
      memory_revoked:
        'Uma memória usada foi apagada ou não é mais permitida para um participante.',
      not_shared:
        'Um texto parece um segredo, então não foi dado a mais ninguém.',
      unreadable: 'Algo que foi dito está danificado e não pode ser lido.',
      your_turn: 'Todos já falaram. Pergunte mais alguma coisa ou peça a ata.',
      too_long: 'A reunião ficou longa demais para o modelo.',
    },
    failures: {
      signed_out: 'Sua sessão terminou. Entre novamente.',
      unreachable: 'O backend não confirmou isto. Tente novamente.',
      outdated:
        'A reunião mudou nesse meio-tempo. Feche isto e verifique de novo.',
      paused: 'O escritório está pausado.',
      too_many:
        'Há reuniões abertas demais. Encerre ou cancele algumas primeiro.',
      too_many_tasks:
        'Há tarefas abertas demais. Conclua ou cancele algumas primeiro.',
      running:
        'Outra reunião ainda está em andamento. Encerre ou pause aquela primeiro.',
      not_allowed: 'As permissões ou os limites não permitem isto.',
      secret:
        'Isto parece conter uma senha, uma chave ou um número de cartão. Remova primeiro.',
    },
  },

  files: {
    title: 'Arquivos',
    noneTitle: 'Ainda não há arquivos.',
    noneText:
      'Adicione os primeiros com “Adicionar arquivos”. Eles ficam criptografados neste computador.',
    search: 'Pesquisar',
    add: 'Adicionar arquivos',
    addNow: 'Adicionar',
    adding: 'Adicionando…',
    edit: 'Editar dados',
    save: 'Salvar no computador',
    remove: 'Excluir arquivo',
    removeHelp:
      'O arquivo é excluído definitivamente. Isso não pode ser desfeito.',
    choose: 'Escolher arquivos',
    kinds: (size) =>
      `Texto, CSV, JSON, PDF, Word, Excel, PowerPoint e imagens, até ${size} cada.`,
    name: 'Nome',
    area: 'Área',
    allAreas: 'Todas as áreas',
    belongsTo: 'Pertence a',
    you: 'Você',
    nobody: 'Ninguém em especial',
    folder: 'Pasta',
    folderOptional: 'Pasta (opcional)',
    tasks: 'Tarefas',
    tasksOptional: 'Tarefas (opcional)',
    size: 'Tamanho',
    addedAt: 'Adicionado',
    origin: 'Origem',
    addedByYou: 'Adicionado por você',
    byAi: 'Feito por uma IA.',
    byAiShort: 'IA',
    readers: 'Pode ser lido por',
    onlyYou: 'só você',
    youToo: 'você',
    withApproval: (name) => `${name} (só com a sua aprovação)`,
    readHelp:
      'Eles só leem um arquivo de texto quando você o anexa a uma tarefa ou mensagem.',
    belongsOnly: 'Só os arquivos anexados são lidos. Anexe-os com “Editar”.',
    attach: {
      title: 'Arquivos para ler',
      count: (count) => `Arquivos para ler (${count})`,
      choose: 'Escolha um arquivo…',
      add: 'Anexar',
      remove: (path) => `Não anexar ${path}`,
      chooseEmployee: 'Escolha primeiro o funcionário.',
      none: (name) =>
        `Não há arquivo de texto, Markdown, CSV ou JSON que ${name} possa ler.`,
      help: (most, longest) =>
        `Até ${most} arquivos e ${longest} caracteres no total, menos em tabelas com muitos números. O que é cortado fica marcado. Linhas que parecem um segredo são omitidas.`,
      refused: (name) => `${name} não pode ler isto agora.`,
      asks: '(pede sua aprovação a cada vez)',
      deleted: 'arquivo excluído',
      shortened: 'incompleto',
      indirect: 'por meio de um colega',
      read: (names) => `Arquivos lidos: ${names}.`,
      unread: (names) => `Anexados, não lidos: ${names}.`,
      reads: (name) => `${name} lê para esta tarefa:`,
    },
    hiddenFrom: (name) =>
      `${name} não pode ler todos estes arquivos, por causa da área deles.`,
    keepResult: 'Salvar resultado como arquivo',
    preview: 'Conteúdo do arquivo',
    loading: 'Carregando…',
    noPreview: 'Este arquivo não pode ser mostrado aqui. Salve-o para abri-lo.',
    onlyStart: 'Só o começo é mostrado. Salve o arquivo para ver tudo.',
    shown: (shown, all) => `${shown} de ${all} arquivos`,
    unnamed: 'um arquivo',
    someFailed: 'Alguns arquivos não foram adicionados.',
    areas: {
      'ceo-private': 'Só eu',
      'own-workspace': 'Espaço de um funcionário',
      'approved-summaries': 'Resumos aprovados',
      'finance-documents': 'Documentos financeiros',
      'academic-documents': 'Documentos acadêmicos',
      'language-records': 'Aprendizado de idiomas',
      'research-documents': 'Documentos de pesquisa',
      'project-code': 'Arquivos de projeto',
      'security-logs': 'Registros de segurança',
    },
    failures: {
      signed_out: 'Sua sessão terminou. Entre novamente.',
      unreachable: 'O backend não confirmou isto. Tente novamente.',
      outdated: 'O arquivo mudou nesse meio-tempo. Feche isto e verifique.',
      damaged:
        'O arquivo guardado não existe mais ou foi alterado fora do escritório, por isso não é aberto.',
      name_taken: 'Outro arquivo neste lugar tem o mesmo nome.',
      no_access: 'Este funcionário não pode ler arquivos desta área.',
      storage_full: 'Não há espaço para mais arquivos. Exclua alguns primeiro.',
      too_large: 'Este arquivo é grande demais.',
      unsupported:
        'Este tipo de arquivo não pode ser guardado, ou o conteúdo não corresponde ao nome.',
      bad_name:
        'Este nome não pode ser usado. Evite : % \\ e um ponto no começo ou no fim.',
    },
  },

  memories: {
    title: 'Memórias',
    parts: 'Arquivos e memórias',
    shared: 'conhecimento compartilhado',
    noneTitle: 'Ainda não há memórias.',
    noneText:
      'Escreva a primeira com “Nova memória” ou peça sugestões a um funcionário em uma conversa ou tarefa.',
    create: 'Nova memória',
    edit: 'Editar memória',
    review: 'Revisar sugestão',
    decide: 'Revisar…',
    reviewHelp:
      'Uma IA escreveu isto. Corrija se for preciso. Só é salvo e usado depois que você confirmar.',
    text: 'O que lembrar',
    textHelp: (longest) =>
      `Até ${longest} caracteres. Textos curtos funcionam melhor. Nunca escreva senhas, chaves nem números de cartão aqui.`,
    kind: 'Tipo',
    allKinds: 'Todos os tipos',
    kinds: {
      preference: 'Preferência',
      project: 'Projeto',
      instruction: 'Instrução',
      fact: 'Fato',
    },
    audience: 'Para',
    audiences: {
      private: 'Um funcionário',
      selected: 'Pessoas escolhidas',
      everyone: 'Todos os funcionários',
    },
    audienceHelp: {
      private: 'Memória particular: só este funcionário pode usá-la.',
      selected:
        'Conhecimento compartilhado: todos de um departamento escolhido podem usá-lo, e cada funcionário escolhido.',
      everyone: 'Conhecimento compartilhado: todo funcionário pode usá-lo.',
    },
    departments: 'Departamentos',
    usableBy: 'Pode ser usada por',
    changedAt: 'Alterada',
    remove: 'Excluir memória',
    removeHelp:
      'A memória é excluída definitivamente. As respostas já escritas continuam como estão.',
    confirm: 'Confirmar e salvar',
    refuse: 'Descartar',
    waiting: 'Aguardando a sua confirmação',
    waitingHelp:
      'Ninguém usa estas ainda. Elas ficam só até você sair ou o backend parar.',
    suggest: 'Sugerir memórias',
    suggestHelp:
      'A IA procura no que você escreveu algo que valha a pena lembrar. Você decide o que é salvo.',
    looking: (name) => `${name} está procurando algo para lembrar…`,
    lookingNow: 'Procurando algo para lembrar…',
    found: (count, one) =>
      `${count} ${one ? 'sugestão espera' : 'sugestões esperam'} por você.`,
    nothingFound: 'Nada novo para lembrar foi encontrado.',
    withheld: 'Algo ficou de fora porque parecia um segredo.',
    reviewNow: 'Revisar agora',
    used: (count, one) => `Recebeu ${count} ${one ? 'memória' : 'memórias'}`,
    suggestedBy: (name, model, source) =>
      `Sugerida por ${name} com ${model}, a partir de uma ${{ task: 'tarefa', deleted: 'tarefa que foi excluída', conversation: 'conversa' }[source]}.`,
    edited: 'Você mudou o texto.',
    automatic: 'Salva automaticamente.',
    shown: (shown, all) => `${shown} de ${all} memórias`,
    mode: 'Como salvar sugestões',
    modes: { manual: 'Manual', automatic: 'Automático' },
    modeHelp: {
      manual: 'Você confirma cada sugestão antes de ela ser salva.',
      automatic:
        'Para serviços de IA futuros. Você decide quando ativar e ainda poderá corrigir e excluir tudo.',
    },
    failures: {
      signed_out: 'Sua sessão terminou. Entre novamente.',
      unreachable: 'O backend não confirmou isto. Tente novamente.',
      outdated: 'Isto mudou nesse meio-tempo. Feche e verifique.',
      secret:
        'Isto parece uma senha, uma chave ou um número de cartão, por isso não é salvo. Remova ou escreva de outro jeito.',
      storage_full: 'Há memórias demais. Exclua algumas primeiro.',
      not_available: 'Este modo ainda não pode ser usado.',
    },
  },

  memoryEvents: {
    'memory-suggested': (name) => `${name} sugeriu uma memória`,
    'memory-saved': (name) => `Uma memória foi salva (${name})`,
    'memory-changed': (name) => `Você alterou uma memória (${name})`,
    'memory-deleted': (name) => `Você excluiu uma memória (${name})`,
    'memory-refused': (name) => `Você descartou uma sugestão (${name})`,
  },

  figures: {
    now: 'Agora',
    results: 'Resultados',
    byEmployee: 'Por funcionário',
    period: 'Período',
    periods: {
      today: 'Hoje',
      week: 'Últimos 7 dias',
      month: 'Últimos 30 dias',
      all: 'Desde o início',
    },
    completed: 'Tarefas concluídas',
    failed: 'Tarefas com falha',
    cancelled: 'Tarefas canceladas',
    workingTime: 'Tempo de trabalho da IA',
    taskRequests: 'Pedidos à IA em tarefas',
    chatRequests: 'Pedidos à IA em conversas',
    characters: 'Caracteres escritos',
    meaning:
      'Uma tarefa conta no dia em que terminou, e um pedido no dia em que começou. O tempo de trabalho é o tempo de que a IA precisou. O movimento no escritório 3D nunca conta.',
    memoryRequests: (count) => `Pedidos à IA para sugerir memórias: ${count}.`,
    meetingRequests: (count) => `Pedidos à IA em reuniões: ${count}.`,
    unanswered: (count) => `Pedidos à IA sem resposta completa: ${count}.`,
    unknown: (count) =>
      `Pedidos à IA com tempo ou texto desconhecido, que faltam nas somas: ${count}.`,
    simulated: (count) =>
      `Respostas de teste inventadas incluídas aqui: ${count}.`,
    notKnown: 'O backend não respondeu, então nada é conhecido agora.',
    performanceOf: (name) => `Desempenho de ${name}`,
    usageHelp: (requests, characters) =>
      `Pedidos à IA hoje: ${requests}. Caracteres escritos: ${characters}`,
  },

  demoTasks: {
    'demo-1': {
      title: 'Planejar a semana',
      description: 'Reunir os assuntos em aberto e sugerir uma ordem.',
    },
    'demo-2': {
      title: 'Organizar despesas de exemplo',
      description: 'Agrupar as linhas de um arquivo CSV inventado.',
    },
    'demo-3': {
      title: 'Praticar saudações em tcheco',
      description: 'Preparar uma lista curta de vocabulário.',
    },
    'demo-4': {
      title: 'Comparar métodos de anotação',
      description: 'Examinar três métodos e seus limites.',
    },
    'demo-5': {
      title: 'Criar um quiz de revisão',
      description: 'Precisa primeiro da comparação dos métodos de anotação.',
    },
    'demo-6': {
      title: 'Revisar uma configuração de exemplo',
      description: 'Precisa saber qual arquivo de exemplo usar.',
    },
    'demo-7': {
      title: 'Renomear um projeto de exemplo',
      description: 'Alteraria arquivos, por isso precisa da sua aprovação.',
    },
    'demo-8': {
      title: 'Esboçar uma lista de bagagem',
      description: 'Mostra uma tarefa concluída. Não há resultado real.',
    },
    'demo-9': {
      title: 'Executar testes de exemplo',
      description: 'Mostra uma tarefa com falha. Nada foi executado.',
    },
    'demo-10': {
      title: 'Traduzir um cardápio de exemplo',
      description: 'Mostra uma tarefa cancelada por você.',
    },
  },
};
