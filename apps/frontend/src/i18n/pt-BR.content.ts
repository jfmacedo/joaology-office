import type { Content } from './content.ts';

export const ptBRContent: Content = {
  departments: {
    operations: {
      name: 'Operações',
      description: 'Planeja e coordena o trabalho em todo o escritório.',
    },
    finance: {
      name: 'Finanças',
      description: 'Analisa orçamentos e documentos financeiros aprovados.',
    },
    education: {
      name: 'Educação',
      description: 'Apoia os estudos, a revisão e os prazos acadêmicos.',
    },
    cybersecurity: {
      name: 'Cibersegurança',
      description: 'Revisa a segurança de projetos e configurações aprovados.',
    },
    research: {
      name: 'Pesquisa',
      description: 'Compara fontes e relata as descobertas com sua origem.',
    },
    development: {
      name: 'Desenvolvimento',
      description: 'Cria, testa e documenta softwares e jogos.',
    },
    languages: {
      name: 'Idiomas e Estudos Culturais',
      description: 'Ensina idiomas e explica o contexto cultural.',
    },
  },
  people: {
    // Usual in Brazil as it is, like the title CEO itself.
    ceo: { role: 'CEO & Founder', responsibilities: [] },
    'agent-01': {
      role: 'Chefe de gabinete',
      responsibilities: [
        'Receber pedidos, planejar o trabalho e distribuir tarefas',
        'Reunir os resultados de outros departamentos',
        'Preparar resumos diários e semanais',
        'Organizar lembretes e agendas locais',
        'Preparar roteiros',
      ],
    },
    'agent-02': {
      role: 'Analista de finanças',
      responsibilities: [
        'Analisar arquivos CSV e contracheques fornecidos',
        'Calcular com ferramentas determinísticas',
        'Preparar orçamentos e relatórios financeiros',
      ],
    },
    'agent-03': {
      role: 'Especialista em apoio acadêmico',
      responsibilities: [
        'Planejar os estudos e acompanhar prazos',
        'Preparar materiais de revisão e quizzes',
        'Explicar temas acadêmicos',
      ],
    },
    'agent-04': {
      role: 'Especialista em TI e cibersegurança',
      responsibilities: [
        'Revisar códigos, logs e configurações autorizados',
        'Avaliar os riscos das dependências',
        'Propor medidas de mitigação',
      ],
    },
    'agent-05': {
      role: 'Analista de pesquisa',
      responsibilities: [
        'Comparar fontes acessíveis',
        'Registrar a origem das informações',
        'Propor conclusões e indicar suas limitações',
      ],
    },
    'agent-07': {
      role: 'Especialista em software e jogos',
      responsibilities: [
        'Implementar e revisar projetos aprovados',
        'Escrever testes',
        'Documentar o trabalho e propor mudanças',
      ],
    },
    'agent-08': {
      role: 'Especialista em idiomas e cultura',
      responsibilities: [
        'Ensinar inglês, francês, tcheco e espanhol',
        'Corrigir textos e praticar conversação',
        'Planejar vocabulário e revisão espaçada',
        'Explicar o contexto cultural',
      ],
    },
  },
  rooms: {
    meetings: 'Reuniões e conferências',
    'ceo-office': 'Sala do CEO',
    finance: 'Finanças',
    cybersecurity: 'Cibersegurança',
    'ai-core': 'IA e servidores',
    languages: 'Idiomas e biblioteca',
    operations: 'Operações',
    development: 'Desenvolvimento',
    research: 'Pesquisa',
    education: 'Educação',
    'lounge-games': 'Sala de jogos',
    'innovation-lab': 'Lab. de inovação',
    cafe: 'Cafeteria',
    reception: 'Entrada e recepção',
    collaboration: 'Espaço colaborativo',
  },
};
