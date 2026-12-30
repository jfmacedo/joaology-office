import type { Task } from './board.ts';

/**
 * Invented examples, one or more for each state. They contain no results,
 * because nobody has worked on them. Always show them as demo data.
 */
export const DEMO_TASKS: readonly Task[] = [
  {
    id: 'demo-1',
    title: 'Plan the week',
    description: 'Collect open topics and suggest an order.',
    assigneeId: 'agent-01',
    priority: 'medium',
    state: 'draft',
  },
  {
    id: 'demo-2',
    title: 'Sort sample expenses',
    description: 'Group the rows of an invented CSV file.',
    assigneeId: 'agent-02',
    priority: 'high',
    state: 'queued',
  },
  {
    id: 'demo-3',
    title: 'Practise Czech greetings',
    description: 'Prepare a short vocabulary list.',
    assigneeId: 'agent-08',
    priority: 'low',
    state: 'queued',
  },
  {
    id: 'demo-4',
    title: 'Compare note-taking methods',
    description: 'Look at three methods and their limits.',
    assigneeId: 'agent-05',
    priority: 'medium',
    state: 'running',
  },
  {
    id: 'demo-5',
    title: 'Write a revision quiz',
    description: 'Needs the comparison of note-taking methods first.',
    assigneeId: 'agent-03',
    priority: 'medium',
    state: 'waiting_dependency',
  },
  {
    id: 'demo-6',
    title: 'Review a sample configuration',
    description: 'Needs to know which example file to use.',
    assigneeId: 'agent-04',
    priority: 'medium',
    state: 'waiting_input',
  },
  {
    id: 'demo-7',
    title: 'Rename a sample project',
    description: 'Would change files, so it needs your approval.',
    assigneeId: 'agent-07',
    priority: 'high',
    state: 'awaiting_approval',
  },
  {
    id: 'demo-8',
    title: 'Draft a packing list',
    description: 'Shows a completed task. There is no real result.',
    assigneeId: 'agent-01',
    priority: 'low',
    state: 'completed',
  },
  {
    id: 'demo-9',
    title: 'Run sample tests',
    description: 'Shows a failed task. Nothing was run.',
    assigneeId: 'agent-07',
    priority: 'medium',
    state: 'failed',
  },
  {
    id: 'demo-10',
    title: 'Translate a sample menu',
    description: 'Shows a task that the owner cancelled.',
    assigneeId: 'agent-08',
    priority: 'low',
    state: 'cancelled',
  },
];
