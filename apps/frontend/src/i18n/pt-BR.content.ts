import { INITIAL_RESPONSIBILITIES_PT } from '@office/shared';
import type { Content } from './content.ts';

/** The first ones. What the CEO has changed comes from the backend. */
const own = (id: string) => INITIAL_RESPONSIBILITIES_PT[id] ?? [];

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
      responsibilities: own('agent-01'),
    },
    'agent-02': {
      role: 'Analista de finanças',
      responsibilities: own('agent-02'),
    },
    'agent-03': {
      role: 'Especialista em apoio acadêmico',
      responsibilities: own('agent-03'),
    },
    'agent-04': {
      role: 'Especialista em TI e cibersegurança',
      responsibilities: own('agent-04'),
    },
    'agent-05': {
      role: 'Analista de pesquisa',
      responsibilities: own('agent-05'),
    },
    'agent-07': {
      role: 'Especialista em software e jogos',
      responsibilities: own('agent-07'),
    },
    'agent-08': {
      role: 'Especialista em idiomas e cultura',
      responsibilities: own('agent-08'),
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
