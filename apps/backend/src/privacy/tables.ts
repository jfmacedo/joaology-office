import type { DataKind } from '@office/shared';
import {
  auditPlace,
  conversationPlace,
  filePlace,
  meetingPlace,
  meetingTextPlace,
  memoryPlace,
  messagePlace,
  partPlace,
  permissionsPlace,
  planPlace,
  profilePlace,
  remarkPlace,
  resultPlace,
  taskPlace,
  type MessageRole,
  type PermissionOrigin,
} from '../storage/migrations.ts';

export type Row = Readonly<Record<string, unknown>>;

export interface Table {
  name: string;
  kind: DataKind;
  /** Only for the table whose rows are counted: when a row was made. */
  counted?: string;
  /** What a row needs besides its own columns, to open its texts. */
  with?: { columns: readonly string[]; join: string };
  /** Each encrypted column, and where its text belongs. */
  texts?: Readonly<Record<string, (row: Row) => string[]>>;
  /** Texts that hold lists or objects. */
  json?: readonly string[];
  /** Not in an export, with the reason. */
  left?: Readonly<Record<string, string>>;
}

const id = (row: Row) => String(row.id);
const inMeeting = (column: Parameters<typeof meetingPlace>[1]) => (row: Row) =>
  meetingPlace(id(row), column);
const inProfile = (column: Parameters<typeof profilePlace>[2]) => (row: Row) =>
  profilePlace(String(row.agent_id), Number(row.version), column);
const inMessage = (column: Parameters<typeof partPlace>[3]) => (row: Row) =>
  partPlace(
    {
      conversationId: String(row.conversation_id),
      turnId: Number(row.turn_id),
      id: Number(row.message_id),
      role: row.role as MessageRole,
    },
    Number(row.position),
    String(row.kind),
    column,
  );

/** Every table that the CEO can see and export. */
export const TABLES: readonly Table[] = [
  {
    name: 'conversations',
    kind: 'conversations',
    counted: 'created_at',
    texts: {
      title: (row) => conversationPlace(id(row), 'title'),
      context: (row) => conversationPlace(id(row), 'context'),
    },
  },
  { name: 'conversation_turns', kind: 'conversations' },
  { name: 'messages', kind: 'conversations' },
  {
    name: 'message_parts',
    kind: 'conversations',
    with: {
      columns: ['conversation_id', 'turn_id', 'role'],
      join: 'JOIN messages ON messages.id = message_id',
    },
    texts: {
      content: inMessage('content'),
      for_model: inMessage('for_model'),
    },
  },
  { name: 'turn_memories', kind: 'conversations' },

  {
    name: 'tasks',
    kind: 'tasks',
    counted: 'created_at',
    texts: {
      title: (row) => taskPlace(id(row), 'title'),
      description: (row) => taskPlace(id(row), 'description'),
    },
  },
  {
    name: 'task_executions',
    kind: 'tasks',
    texts: { result: (row) => resultPlace(id(row)) },
  },
  {
    name: 'task_plans',
    kind: 'tasks',
    texts: { content: (row) => planPlace(id(row)) },
    json: ['content'],
  },
  {
    name: 'agent_messages',
    kind: 'tasks',
    texts: { content: (row) => messagePlace(id(row)) },
  },
  { name: 'task_dependencies', kind: 'tasks' },
  { name: 'task_attachments', kind: 'tasks' },
  { name: 'task_files', kind: 'tasks' },
  { name: 'task_reports', kind: 'tasks' },
  { name: 'task_report_parts', kind: 'tasks' },
  { name: 'execution_memories', kind: 'tasks' },
  { name: 'execution_files', kind: 'tasks' },

  {
    name: 'meetings',
    kind: 'meetings',
    counted: 'created_at',
    texts: {
      title: inMeeting('title'),
      purpose: inMeeting('purpose'),
      agenda: inMeeting('agenda'),
      reason: inMeeting('reason'),
    },
  },
  { name: 'meeting_participants', kind: 'meetings' },
  {
    name: 'meeting_executions',
    kind: 'meetings',
    texts: {
      content: (row) =>
        meetingTextPlace({
          id: id(row),
          meetingId: String(row.meeting_id),
          kind: String(row.kind),
          agentId: String(row.agent_id),
          number: Number(row.number),
        }),
    },
  },
  {
    name: 'meeting_remarks',
    kind: 'meetings',
    texts: {
      content: (row) =>
        remarkPlace({
          id: id(row),
          meetingId: String(row.meeting_id),
          to: typeof row.to_agent_id === 'string' ? row.to_agent_id : null,
          number: Number(row.entry),
        }),
    },
  },
  { name: 'meeting_answers', kind: 'meetings' },
  { name: 'meeting_memories', kind: 'meetings' },
  { name: 'meeting_tasks', kind: 'meetings' },

  {
    name: 'memories',
    kind: 'memories',
    counted: 'created_at',
    texts: { content: (row) => memoryPlace(id(row)) },
  },
  { name: 'memory_grants', kind: 'memories' },
  { name: 'memory_settings', kind: 'memories' },

  {
    name: 'files',
    kind: 'files',
    counted: 'created_at',
    texts: { path: (row) => filePlace(id(row), 'path') },
    left: { checksum: 'only to notice damage' },
  },

  { name: 'departments', kind: 'employees' },
  { name: 'agents', kind: 'employees', counted: 'created_at' },
  {
    name: 'agent_profiles',
    kind: 'employees',
    texts: {
      personality: inProfile('personality'),
      responsibilities: inProfile('responsibilities'),
      responsibilities_pt: inProfile('responsibilities_pt'),
    },
    json: ['responsibilities', 'responsibilities_pt', 'teaches'],
  },
  {
    name: 'permission_sets',
    kind: 'employees',
    texts: {
      content: (row) =>
        permissionsPlace(
          String(row.agent_id),
          Number(row.version),
          row.origin as PermissionOrigin,
        ),
    },
    json: ['content'],
  },

  {
    name: 'approvals',
    kind: 'approvals',
    counted: 'requested_at',
    // While a request is open, they also name the session.
    left: { content: 'details of a request, erased when it is over' },
  },
  {
    name: 'audit_events',
    kind: 'audit',
    counted: 'at',
    texts: {
      content: (row) => auditPlace(Number(row.sequence), Number(row.at)),
    },
    json: ['content'],
  },
  { name: 'ai_requests', kind: 'activity', counted: 'started_at' },

  {
    name: 'interface_settings',
    kind: 'settings',
    counted: 'updated_at',
    texts: { content: () => ['interface_settings', 'content'] },
    json: ['content'],
  },
  {
    name: 'users',
    kind: 'settings',
    left: { password_hash: 'protects the sign-in' },
  },
];

/** Every other table, and why it is neither shown nor exported. */
export const EXCLUDED: Readonly<Record<string, string>> = {
  sessions: 'protects the sign-in',
  credentials: 'keys for other services',
  encryption: 'belongs to the key of the office',
  current_permissions: 'a seal, without other information',
  approval_state: 'a seal, without other information',
  audit_state: 'a seal, without other information',
};
