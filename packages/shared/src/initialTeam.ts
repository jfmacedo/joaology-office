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
      responsibilities: [
        'Teach English, French, Czech and Spanish',
        'Correct texts and practise conversation',
        'Plan vocabulary and spaced review',
        'Explain cultural context',
      ],
      active: true,
    },
  ],
};
