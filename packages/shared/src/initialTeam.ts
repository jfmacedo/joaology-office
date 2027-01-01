import type { Team } from './team.ts';

/**
 * The approved initial team. Employees are fictional. Their IDs follow the
 * specification's numbering (A01 to A08); A06 belonged to a removed role and
 * stays unused.
 */
export const INITIAL_TEAM: Team = {
  ceo: {
    kind: 'human',
    id: 'ceo',
    displayName: 'João Macedo',
    role: 'CEO & Founder',
    workstationId: 'ceo-office-1',
    avatarId: 'joao',
  },
  departments: [
    {
      id: 'operations',
      name: 'Operations',
      description: 'Plans and coordinates work across the office.',
      active: true,
    },
    {
      id: 'finance',
      name: 'Finance',
      description: 'Analyses budgets and approved financial documents.',
      active: true,
    },
    {
      id: 'education',
      name: 'Education',
      description: 'Supports studying, revision and academic deadlines.',
      active: true,
    },
    {
      id: 'cybersecurity',
      name: 'Cybersecurity',
      description: 'Reviews the security of approved projects and settings.',
      active: true,
    },
    {
      id: 'research',
      name: 'Research',
      description: 'Compares sources and reports findings with their origin.',
      active: true,
    },
    {
      id: 'development',
      name: 'Development',
      description: 'Builds, tests and documents software and games.',
      active: true,
    },
    {
      id: 'languages',
      name: 'Languages & Cultural Studies',
      description: 'Teaches languages and explains cultural context.',
      active: true,
    },
  ],
  employees: [
    {
      kind: 'agent',
      id: 'agent-01',
      displayName: 'Sophie',
      role: 'Chief of Staff',
      departmentId: 'operations',
      workstationId: 'operations-1',
      avatarId: 'sophie',
      responsibilities: [
        'Receive requests, plan the work and allocate tasks',
        'Combine results from other departments',
        'Prepare daily and weekly briefings',
        'Organise local reminders and schedules',
        'Prepare itineraries',
      ],
      active: true,
    },
    {
      kind: 'agent',
      id: 'agent-02',
      displayName: 'Will',
      role: 'Financial Analyst',
      departmentId: 'finance',
      workstationId: 'finance-1',
      avatarId: 'will',
      responsibilities: [
        'Analyse provided CSV files and payslips',
        'Calculate with deterministic tools',
        'Prepare budgets and financial reports',
      ],
      active: true,
    },
    {
      kind: 'agent',
      id: 'agent-03',
      displayName: 'Julia',
      role: 'Academic Advisor',
      departmentId: 'education',
      workstationId: 'education-1',
      avatarId: 'julia',
      responsibilities: [
        'Plan studies and track deadlines',
        'Prepare revision materials and quizzes',
        'Explain academic topics',
      ],
      active: true,
    },
    {
      kind: 'agent',
      id: 'agent-04',
      displayName: 'Alex',
      role: 'IT & Cybersecurity Specialist',
      departmentId: 'cybersecurity',
      workstationId: 'cybersecurity-1',
      avatarId: 'alex',
      responsibilities: [
        'Review authorised code, logs and configurations',
        'Assess dependency risks',
        'Propose mitigations',
      ],
      active: true,
    },
    {
      kind: 'agent',
      id: 'agent-05',
      displayName: 'Paul',
      role: 'Research Analyst',
      departmentId: 'research',
      workstationId: 'research-1',
      avatarId: 'paul',
      responsibilities: [
        'Compare accessible sources',
        'Record where information comes from',
        'Propose findings and state their limitations',
      ],
      active: true,
    },
    {
      kind: 'agent',
      id: 'agent-07',
      displayName: 'Daniel',
      role: 'Software & Game Developer',
      departmentId: 'development',
      workstationId: 'development-1',
      avatarId: 'daniel',
      responsibilities: [
        'Implement and review approved projects',
        'Write tests',
        'Document work and propose changes',
      ],
      active: true,
    },
    {
      kind: 'agent',
      id: 'agent-08',
      displayName: 'Charlotte',
      role: 'Language & Cultural Specialist',
      departmentId: 'languages',
      workstationId: 'languages-1',
      avatarId: 'charlotte',
      responsibilities: [
        'Teach English, French, Czech and Spanish',
        'Correct texts and practise conversation',
        'Plan vocabulary and spaced review',
        'Explain cultural context',
      ],
      teaches: ['en', 'fr', 'cs', 'es'],
      active: true,
    },
  ],
};

/**
 * The same responsibilities in Brazilian Portuguese, by employee. Only for a new
 * database and for the upgrade to version 17.
 */
export const INITIAL_RESPONSIBILITIES_PT: Readonly<
  Record<string, readonly string[]>
> = {
  'agent-01': [
    'Receber pedidos, planejar o trabalho e distribuir tarefas',
    'Reunir os resultados de outros departamentos',
    'Preparar resumos diários e semanais',
    'Organizar lembretes e agendas locais',
    'Preparar roteiros',
  ],
  'agent-02': [
    'Analisar arquivos CSV e contracheques fornecidos',
    'Calcular com ferramentas determinísticas',
    'Preparar orçamentos e relatórios financeiros',
  ],
  'agent-03': [
    'Planejar os estudos e acompanhar prazos',
    'Preparar materiais de revisão e quizzes',
    'Explicar temas acadêmicos',
  ],
  'agent-04': [
    'Revisar códigos, logs e configurações autorizados',
    'Avaliar os riscos das dependências',
    'Propor medidas de mitigação',
  ],
  'agent-05': [
    'Comparar fontes acessíveis',
    'Registrar a origem das informações',
    'Propor conclusões e indicar suas limitações',
  ],
  'agent-07': [
    'Implementar e revisar projetos aprovados',
    'Escrever testes',
    'Documentar o trabalho e propor mudanças',
  ],
  'agent-08': [
    'Ensinar inglês, francês, tcheco e espanhol',
    'Corrigir textos e praticar conversação',
    'Planejar vocabulário e revisão espaçada',
    'Explicar o contexto cultural',
  ],
};
