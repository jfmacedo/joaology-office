import { INITIAL_TEAM } from '@office/shared';
import type { ToolName } from './tools.ts';

/** With approval, the CEO must agree to every single use. */
export type Permission = 'allowed' | 'approval';

/** Tool, then scope. Whatever is missing is denied. */
export type Grants = Readonly<
  Partial<Record<ToolName, Readonly<Record<string, Permission>>>>
>;

export type Policy = ReadonlyMap<string, Grants>;

/** Everyone may give work to their own department, and ask Research. */
const own = (departmentId: string) =>
  ({ [departmentId]: 'allowed', research: 'allowed' }) as const;

const EVERY_DEPARTMENT = Object.fromEntries(
  INITIAL_TEAM.departments.map(({ id }) => [id, 'allowed' as const]),
);

const DELETE_OWN = { 'own-workspace': 'approval' } as const;

/**
 * The initial permission matrix (specification, section 9.2), with the owner's
 * decisions OD-03 and OD-07. A new database gets a copy, and from then on only
 * that copy counts, which the CEO can change within the limits in `grants.ts`.
 * Whoever isn't listed here starts without any permission. The upgrade to
 * version 16 reads this list too, so that it keeps what counted before.
 */
export const INITIAL_POLICY: Policy = new Map<string, Grants>([
  [
    'agent-01', // Sophie
    {
      'task.create': EVERY_DEPARTMENT,
      'file.read': {
        'own-workspace': 'allowed',
        'approved-summaries': 'allowed',
        'security-logs': 'approval',
      },
      'file.delete': DELETE_OWN,
      'email.send': { 'external-email': 'approval' },
    },
  ],
  [
    'agent-02', // Will
    {
      'task.create': own('finance'),
      'file.read': {
        'own-workspace': 'allowed',
        'finance-documents': 'allowed',
      },
      'file.delete': DELETE_OWN,
    },
  ],
  [
    'agent-03', // Julia
    {
      'task.create': own('education'),
      'file.read': {
        'own-workspace': 'allowed',
        'academic-documents': 'allowed',
      },
      'file.delete': DELETE_OWN,
    },
  ],
  [
    'agent-04', // Alex reviews and proposes. Daniel makes the changes.
    {
      'task.create': own('cybersecurity'),
      'file.read': {
        'own-workspace': 'allowed',
        'project-code': 'allowed',
        'security-logs': 'allowed',
      },
      'file.delete': DELETE_OWN,
      'tests.run': { 'project-code': 'allowed' },
    },
  ],
  [
    'agent-05', // Paul
    {
      'task.create': own('research'),
      'file.read': {
        'own-workspace': 'allowed',
        'research-documents': 'allowed',
      },
      'file.delete': DELETE_OWN,
      'web.research': { 'public-web': 'allowed' },
    },
  ],
  [
    'agent-07', // Daniel
    {
      'task.create': own('development'),
      'file.read': { 'own-workspace': 'allowed', 'project-code': 'allowed' },
      'file.delete': DELETE_OWN,
      'code.edit': { 'project-code': 'allowed' },
      'tests.run': { 'project-code': 'allowed' },
      'repository.publish': { 'project-code': 'approval' },
    },
  ],
  [
    'agent-08', // Charlotte
    {
      'task.create': own('languages'),
      'file.read': {
        'own-workspace': 'allowed',
        'language-records': 'allowed',
      },
      'file.delete': DELETE_OWN,
    },
  ],
]);
