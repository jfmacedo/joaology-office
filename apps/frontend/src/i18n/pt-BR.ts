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
    settings: 'Configurações',
    collapse: 'Recolher',
    collapseSidebar: 'Recolher barra lateral',
    expandSidebar: 'Expandir barra lateral',
  },

  topBar: {
    search: 'Pesquisa, planejada',
    searchHint: 'Pesquisar pessoas, tarefas e arquivos (planejado)',
  },

  backend: {
    checking: 'Verificando backend…',
    connected: 'Backend conectado',
    unavailable: 'Backend indisponível',
  },

  signIn: {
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
    passwordRule: (length) =>
      `Pelo menos ${length} caracteres. Uma frase com várias palavras funciona bem.`,
    different: 'As senhas não são iguais.',
    setupSubmit: 'Salvar e entrar',
    wait: (minutes, one) =>
      `Muitas tentativas. Tente de novo em ${minutes} ${one ? 'minuto' : 'minutos'}.`,
    errors: {
      invalid_password: 'A senha não está correta.',
      invalid_setup_code: 'O código de configuração não está correto.',
      weak_password: 'Esta senha é curta ou simples demais.',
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
    scheduleMeeting: 'Agendar reunião',
    locate: 'Localizar funcionário',
    performance: 'Desempenho',
  },

  chat: {
    views: 'Painel do funcionário',
    profile: 'Perfil',
    conversation: 'Conversa',
    list: (name) => `Conversa com ${name}`,
    empty: (name) => `Escreva para ${name} para começar uma conversa.`,
    kept: 'As mensagens só ficam guardadas até você sair ou o backend parar.',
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
    unreachable: 'O backend não respondeu. Uma nova verificação será feita.',
    cutOff: 'A resposta atingiu o limite de tamanho. Peça para continuar.',
    unavailable: (service) =>
      `${service} não responde. Verifique se está em execução.`,
    problems: {
      busy: 'Este funcionário ainda está ocupado com outro pedido.',
      cancelled: 'Interrompida.',
      cloud_model: 'Este modelo roda na nuvem, o que não é permitido.',
      disabled: 'A IA está desligada no arquivo de configurações.',
      failed: 'A resposta foi interrompida ou não pôde ser lida.',
      model_missing: 'O modelo de IA escolhido não está instalado.',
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
    failed: 'O backend não respondeu. Tente novamente.',
    unavailable: 'O serviço de IA não responde.',
    workingHelp: 'Funcionários que a IA está respondendo agora',
  },

  team: {
    note: 'Apenas perfis. Para conversar com um funcionário, selecione-o na visualização do escritório. A disponibilidade em tempo real ainda não existe.',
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
    saved: 'Todas as configurações ficam salvas somente neste navegador.',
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
    logoHelp: 'PNG, JPEG ou WebP, até 5 MB. Ela fica neste navegador.',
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

  view: {
    label: 'Prévia do escritório em 3D',
    canvas: 'Visualização 3D',
    loading: 'Carregando a visualização 3D…',
    unreachable:
      'João não consegue chegar até lá. Clique em um lugar livre no chão.',
    charactersFailed:
      'Não foi possível carregar os personagens. Recarregue a página para tentar novamente.',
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
  },

  help: {
    move: 'Mover João:',
    moveText:
      'clique em um lugar livre no chão. Pelo teclado, clique na visualização 3D ou chegue a ela com Tab e mantenha pressionadas as teclas W, A, S, D ou as setas. Para cima é sempre para longe de você, seja qual for a rotação da visualização. João desvia de paredes, móveis e pessoas.',
    camera: 'Câmera, pelo teclado:',
    cameraText:
      'Shift + setas para mover, Q e E para girar, mais e menos para o zoom e Home para restaurar.',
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
  },

  notifications: {
    title: 'Notificações',
    unread: (count) => `Notificações, não lidas: ${count}`,
    markAllRead: 'Marcar todas como lidas',
    markRead: 'Marcar como lida',
    read: 'Lida',
    clear: 'Limpar',
    empty:
      'Nenhuma notificação. Problemas com o backend ou com a visualização 3D aparecerão aqui.',
    showExamples: 'Mostrar exemplos',
    examplesHelp: 'Três avisos de demonstração.',
  },

  tasks: {
    demoTitle: 'Dados de demonstração.',
    demoText:
      'Estas tarefas são inventadas. Ninguém está trabalhando nelas, e elas não são contadas em nenhum outro lugar.',
    noneTitle: 'Ainda não há tarefas.',
    noneText: 'Criar e executar tarefas reais está planejado.',
    showDemo: 'Mostrar tarefas de demonstração',
    employee: 'Funcionário',
    everyone: 'Todos',
    create: 'Nova tarefa (planejado)',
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
      waiting_input: 'Aguardando informações',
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
