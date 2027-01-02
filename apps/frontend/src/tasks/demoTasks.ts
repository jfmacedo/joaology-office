import type { Messages } from '../i18n/en-GB.ts';
import type { CardTask } from './board.ts';

/**
 * Invented examples, one or more for each state. They contain no results,
 * because nobody has worked on them. Always show them as demo data.
 */
const DEMO_TASKS: readonly (Omit<CardTask, 'title' | 'description'> & {
  id: keyof Messages['demoTasks'];
})[] = [
  {
    id: 'demo-1',
    assigneeId: 'agent-01',
    priority: 'medium',
    state: 'draft',
  },
  {
    id: 'demo-2',
    assigneeId: 'agent-02',
    priority: 'high',
    state: 'queued',
  },
  {
    id: 'demo-3',
    assigneeId: 'agent-08',
    priority: 'low',
    state: 'queued',
  },
  {
    id: 'demo-4',
    assigneeId: 'agent-05',
    priority: 'medium',
    state: 'running',
  },
  {
    id: 'demo-5',
    assigneeId: 'agent-03',
    priority: 'medium',
    state: 'waiting_dependency',
  },
  {
    id: 'demo-6',
    assigneeId: 'agent-04',
    priority: 'medium',
    state: 'waiting_input',
  },
  {
    id: 'demo-7',
    assigneeId: 'agent-07',
    priority: 'high',
    state: 'awaiting_approval',
  },
  {
    id: 'demo-8',
    assigneeId: 'agent-01',
    priority: 'low',
    state: 'completed',
  },
  {
    id: 'demo-9',
    assigneeId: 'agent-07',
    priority: 'medium',
    state: 'failed',
  },
  {
    id: 'demo-10',
    assigneeId: 'agent-08',
    priority: 'low',
    state: 'cancelled',
  },
];

export function demoTasks(t: Messages): CardTask[] {
  return DEMO_TASKS.map((task) => ({ ...task, ...t.demoTasks[task.id] }));
}
