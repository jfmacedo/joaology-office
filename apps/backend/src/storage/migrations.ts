import type { DatabaseSync } from 'node:sqlite';
import {
  APPROVAL_MINUTES,
  INITIAL_RESPONSIBILITIES_PT,
  INITIAL_TEAM,
} from '@office/shared';
import { INITIAL_POLICY, type Permission } from '../security/policy.ts';
import type { Cipher } from './cipher.ts';

/** SQL, or code when existing texts have to be encrypted. */
export type Migration =
  string | ((database: DatabaseSync, cipher: Cipher) => void);

/** Where an encrypted text of a profile belongs, so it fits nowhere else. */
export const profilePlace = (
  agentId: string,
  version: number,
  column: 'personality' | 'responsibilities' | 'responsibilities_pt',
) => ['agent_profiles', agentId, String(version), column];

/** The first start, the upgrade to version 16, or a change by the CEO. */
export type PermissionOrigin = 'initial' | 'upgrade' | 'ceo';
/** The same for everything that one employee may ask for. */
export const permissionsPlace = (
  agentId: string,
  version: number,
  origin: PermissionOrigin,
) => ['permission_sets', agentId, String(version), origin, 'content'];
/** The same for the version that counts. */
export const currentPermissionsPlace = (agentId: string) => [
  'current_permissions',
  agentId,
  'version',
];

/** The same for a text of a task, or of one attempt to carry it out. */
export const taskPlace = (taskId: string, column: 'title' | 'description') => [
  'tasks',
  taskId,
  column,
];
export const resultPlace = (executionId: string) => [
  'task_executions',
  executionId,
  'result',
];

/** The same for an entry of the audit log, which can't get another time. */
export const auditPlace = (sequence: number, at: number) => [
  'audit_events',
  String(sequence),
  String(at),
  'content',
];
/** The same for its marker. */
export const auditStatePlace = ['audit_state', 'content'];

/** What the marker of the audit log knows. */
export interface AuditState {
  first: number;
  /** One less than `first` if there are no entries. */
  last: number;
  /** Numbers, from and to, whose damage is already recorded. */
  known: readonly (readonly [number, number])[];
}
export const EMPTY_AUDIT: AuditState = { first: 1, last: 0, known: [] };

/** What everybody with the database can read about a request (P19 C). */
export interface ApprovalRow {
  id: string;
  agentId: string;
  /** Null for a test of the CEO. */
  taskId: string | null;
  tool: string;
  scope: string;
  fileId: string | null;
  test: boolean;
  state:
    'pending' | 'approved' | 'denied' | 'expired' | 'consumed' | 'withdrawn';
  /** Why it was withdrawn. */
  reason: string | null;
  /** How the work ended for which it was used. */
  outcome: string | null;
  requestedAt: number;
  expiresAt: number;
  decidedAt: number | null;
  /** When it was used or stopped counting. */
  endedAt: number | null;
  /** Counts the changes. */
  revision: number;
}
/** The same for a request. Everything about it is part of its seal. */
export const approvalPlace = (row: ApprovalRow) => [
  'approvals',
  row.id,
  JSON.stringify([
    row.agentId,
    row.taskId,
    row.tool,
    row.scope,
    row.fileId,
    row.test,
    row.state,
    row.reason,
    row.outcome,
    row.requestedAt,
    row.expiresAt,
    row.decidedAt,
    row.endedAt,
    row.revision,
  ]),
  'content',
];
/** The same for their marker. */
export const approvalStatePlace = ['approval_state', 'content'];

/** What the marker of the requests knows. */
export interface ApprovalMarker {
  /** The latest time at which anything happened with them. */
  seen: number;
  /** The open ones, and how often each has changed. */
  open: readonly (readonly [string, number])[];
}
export const EMPTY_APPROVALS: ApprovalMarker = { seen: 0, open: [] };
export const APPROVAL_LIFETIME = APPROVAL_MINUTES * 60_000;

/** The same for the parts and questions of a plan. */
export const planPlace = (planId: string) => ['task_plans', planId, 'content'];

/** The same for what an employee was given from a colleague. */
export const messagePlace = (messageId: string) => [
  'agent_messages',
  messageId,
  'content',
];

/** The same for what the CEO or a proposal says about a meeting. */
export const meetingPlace = (
  meetingId: string,
  column: 'title' | 'purpose' | 'agenda' | 'reason',
) => ['meetings', meetingId, column];
/**
 * The same for what was said in it, or for its minutes. It includes who, when
 * and what for, so nobody can swap the words of two participants.
 */
export const meetingTextPlace = (one: {
  id: string;
  meetingId: string;
  kind: string;
  agentId: string;
  number: number;
}) => [
  'meeting_executions',
  one.meetingId,
  one.id,
  one.kind,
  one.agentId,
  String(one.number),
];

/**
 * The same for a remark of the CEO. It includes whom it was for and its place
 * in the discussion, so neither can be changed unnoticed.
 */
export const remarkPlace = (one: {
  id: string;
  meetingId: string;
  to: string | null;
  number: number;
}) => [
  'meeting_remarks',
  one.meetingId,
  one.id,
  one.to ?? '',
  String(one.number),
];

/** The same for a file. Its content is not in the database. */
export const filePlace = (fileId: string, column: 'path' | 'checksum') => [
  'files',
  fileId,
  column,
];

/** The same for the words of a memory. */
export const memoryPlace = (memoryId: string) => [
  'memories',
  memoryId,
  'content',
];

/** The same for a conversation, and for one message in it. */
export const conversationPlace = (
  conversationId: string,
  column: 'title' | 'context',
) => ['conversations', conversationId, column];
/** The CEO, an employee, or what a tool has returned. */
export type MessageRole = 'user' | 'assistant' | 'tool';
/** One piece of a message. It includes who speaks, so nobody can swap that. */
export const partPlace = (
  message: {
    conversationId: string;
    turnId: number;
    id: number;
    role: MessageRole;
  },
  position: number,
  kind: string,
  column: 'content' | 'for_model',
) => [
  'message_parts',
  message.conversationId,
  String(message.turnId),
  String(message.id),
  message.role,
  String(position),
  kind,
  column,
];
/** Only for databases of version 9, where a turn held its own texts. */
export const oldTurnPlace = (
  conversationId: string,
  turnId: number,
  column: 'question' | 'sent' | 'answer',
) => ['conversation_turns', conversationId, String(turnId), column];

/** Encrypts the texts of the profiles. Keys and languages stay readable. */
function encryptProfiles(database: DatabaseSync, cipher: Cipher): void {
  database.exec(`
    -- Says which key belongs to this database, and whether the unencrypted
    -- texts are gone from the file.
    CREATE TABLE encryption (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      key_id TEXT NOT NULL,
      proof BLOB NOT NULL,
      cleaned INTEGER NOT NULL CHECK (cleaned IN (0, 1))
    ) STRICT;

    CREATE TABLE credentials (
      id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 40),
      secret BLOB NOT NULL CHECK (length(secret) > 29),
      updated_at INTEGER NOT NULL
    ) STRICT;

    -- An encrypted text is 29 bytes longer than the text itself.
    CREATE TABLE protected_profiles (
      agent_id TEXT NOT NULL REFERENCES agents (id),
      version INTEGER NOT NULL CHECK (version > 0),
      personality BLOB NOT NULL CHECK (length(personality) > 29),
      responsibilities BLOB NOT NULL CHECK (length(responsibilities) > 29),
      preferred_language TEXT NOT NULL
        CHECK (preferred_language IN ('auto', 'en-GB', 'pt-BR')),
      teaches TEXT NOT NULL
        CHECK (json_valid(teaches) AND json_type(teaches) = 'array'),
      created_at INTEGER NOT NULL,
      PRIMARY KEY (agent_id, version)
    ) STRICT;
  `);
  database
    .prepare('INSERT INTO encryption VALUES (1, ?, ?, 0)')
    .run(cipher.keyId, cipher.seal(['encryption', 'proof'], cipher.keyId));
  const add = database.prepare(
    'INSERT INTO protected_profiles VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  for (const row of database.prepare('SELECT * FROM agent_profiles').all()) {
    const agentId = String(row.agent_id);
    const version = Number(row.version);
    const seal = (column: 'personality' | 'responsibilities') => {
      const text = String(row[column]);
      const place = profilePlace(agentId, version, column);
      const sealed = cipher.seal(place, text);
      if (cipher.open(place, sealed) !== text) {
        throw new Error('A text could not be encrypted');
      }
      return sealed;
    };
    add.run(
      agentId,
      version,
      seal('personality'),
      seal('responsibilities'),
      row.preferred_language ?? null,
      row.teaches ?? null,
      row.created_at ?? null,
    );
  }
  database.exec(`
    DROP TABLE agent_profiles;
    ALTER TABLE protected_profiles RENAME TO agent_profiles;
  `);
}

/**
 * What the AI was asked: who, when and how much, but never what. Earlier
 * attempts at tasks are carried over. How much a stopped one had written was
 * not kept, so that stays unknown.
 */
function recordAiRequests(database: DatabaseSync, cipher: Cipher): void {
  database.exec(`
    CREATE TABLE ai_requests (
      id TEXT PRIMARY KEY CHECK (length(id) = 36),
      agent_id TEXT NOT NULL REFERENCES agents (id),
      purpose TEXT NOT NULL CHECK (purpose IN ('task', 'conversation')),
      status TEXT NOT NULL CHECK (status IN
        ('running', 'completed', 'failed', 'cancelled', 'interrupted')),
      started_at INTEGER NOT NULL,
      -- Unknown if the backend stopped meanwhile.
      ended_at INTEGER CHECK (ended_at >= started_at),
      characters INTEGER CHECK (characters >= 0),
      simulated INTEGER CHECK (simulated IN (0, 1)),
      CHECK ((status IN ('running', 'interrupted')) = (ended_at IS NULL))
    ) STRICT;

    CREATE INDEX ai_requests_by_start ON ai_requests (started_at);

    -- When it was completed, failed or cancelled. Editing it afterwards
    -- changes updated_at, but not this.
    ALTER TABLE tasks ADD COLUMN ended_at INTEGER;

    UPDATE tasks SET ended_at = coalesce(
      (SELECT ended_at FROM task_executions
       WHERE task_id = tasks.id AND status = tasks.status
       ORDER BY attempt DESC LIMIT 1),
      updated_at)
    WHERE status IN ('completed', 'failed', 'cancelled');
  `);
  const lengthOf = ({ id, result }: Record<string, unknown>) => {
    if (result === null) return null;
    try {
      return cipher.open(resultPlace(String(id)), result).length;
    } catch {
      // A damaged result must not keep the whole office closed.
      return null;
    }
  };
  const add = database.prepare(`
    INSERT INTO ai_requests
    SELECT id, agent_id, 'task', status, started_at,
      CASE WHEN status <> 'interrupted' THEN max(started_at, ended_at) END,
      ?, simulated
    FROM task_executions WHERE id = ?`);
  // With the AI switched off, nothing was asked.
  const asked = database.prepare(
    `SELECT id, result FROM task_executions
     WHERE problem IS NULL OR problem <> 'disabled'`,
  );
  for (const row of asked.all()) add.run(lengthOf(row), String(row.id));
}

/**
 * Gives every message a row of its own. A turn stays as the record of one
 * piece of work, and can have any number of messages. A message has parts,
 * named without the words of any provider. Only text is written today.
 */
function separateMessages(database: DatabaseSync, cipher: Cipher): void {
  database.exec(`
    CREATE TABLE new_turns (
      id INTEGER PRIMARY KEY,
      conversation_id TEXT NOT NULL
        REFERENCES conversations (id) ON DELETE CASCADE,
      -- Who does the work. Today always the employee of the conversation.
      agent_id TEXT NOT NULL REFERENCES agents (id),
      usual TEXT NOT NULL CHECK (usual IN ('en', 'pt')),
      state TEXT NOT NULL CHECK (state <> ''),
      memories INTEGER NOT NULL CHECK (memories >= 0),
      provider TEXT,
      model TEXT,
      simulated INTEGER CHECK (simulated IN (0, 1)),
      created_at INTEGER NOT NULL,
      ended_at INTEGER,
      UNIQUE (id, conversation_id),
      CHECK ((state = 'running') = (ended_at IS NULL))
    ) STRICT;

    INSERT INTO new_turns
    SELECT turns.id, conversation_id, agent_id, usual, state, memories,
      provider, model, simulated, turns.created_at, ended_at
    FROM conversation_turns AS turns
    JOIN conversations ON conversations.id = conversation_id;

    CREATE TABLE messages (
      id INTEGER PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      turn_id INTEGER NOT NULL,
      -- The order in the turn.
      position INTEGER NOT NULL CHECK (position >= 0),
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
      -- The employee who wrote it, or whose tool it was.
      agent_id TEXT REFERENCES agents (id),
      created_at INTEGER NOT NULL,
      UNIQUE (turn_id, position),
      FOREIGN KEY (turn_id, conversation_id)
        REFERENCES new_turns (id, conversation_id) ON DELETE CASCADE,
      CHECK ((role = 'user') = (agent_id IS NULL))
    ) STRICT;

    CREATE TABLE message_parts (
      message_id INTEGER NOT NULL REFERENCES messages (id) ON DELETE CASCADE,
      position INTEGER NOT NULL CHECK (position >= 0),
      kind TEXT NOT NULL CHECK (kind IN
        ('text', 'image', 'document', 'tool_call', 'tool_result')),
      -- Encrypted: the text, a caption, or what a tool was given or returned.
      content BLOB CHECK (length(content) >= 29),
      -- What the model gets instead of the text, such as with reminders.
      for_model BLOB CHECK (length(for_model) >= 29),
      -- Never a copy. A deleted file leaves an empty reference.
      file_id TEXT REFERENCES files (id) ON DELETE SET NULL,
      -- The office's own ID, which joins a result to its call.
      call_id TEXT CHECK (length(call_id) = 36),
      PRIMARY KEY (message_id, position),
      CHECK (content IS NOT NULL OR kind IN ('image', 'document')),
      CHECK (for_model IS NULL OR kind = 'text'),
      CHECK (file_id IS NULL OR kind IN ('image', 'document')),
      CHECK ((call_id IS NOT NULL) = (kind IN ('tool_call', 'tool_result')))
    ) STRICT;

    CREATE INDEX message_parts_by_file ON message_parts (file_id)
      WHERE file_id IS NOT NULL;
  `);

  const addMessage = database.prepare(
    'INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const addText = database.prepare(
    `INSERT INTO message_parts (message_id, position, kind, content, for_model)
     VALUES (?, 0, 'text', ?, ?)`,
  );
  let id = 0;
  const turns = database
    .prepare(
      `SELECT turns.*, agent_id FROM conversation_turns AS turns
       JOIN conversations ON conversations.id = conversation_id
       ORDER BY turns.id`,
    )
    .iterate();
  for (const turn of turns) {
    const conversationId = String(turn.conversation_id);
    const turnId = Number(turn.id);
    const move = (
      from: 'question' | 'sent' | 'answer',
      role: MessageRole,
      to: 'content' | 'for_model',
    ) => {
      const sealed = turn[from] as Uint8Array;
      let text: string;
      try {
        text = cipher.open(oldTurnPlace(conversationId, turnId, from), sealed);
      } catch {
        // It was damaged before. It stays so, instead of being thrown away or
        // keeping the office from starting.
        return sealed;
      }
      const message = { conversationId, turnId, id, role };
      return text && cipher.seal(partPlace(message, 0, 'text', to), text);
    };
    id++;
    addMessage.run(
      id,
      conversationId,
      turnId,
      0,
      'user',
      null,
      turn.created_at!,
    );
    addText.run(
      id,
      move('question', 'user', 'content'),
      move('sent', 'user', 'for_model'),
    );
    id++;
    const answer = move('answer', 'assistant', 'content');
    if (!answer) continue;
    // Only its end is known.
    const at = turn.ended_at ?? turn.created_at!;
    addMessage.run(
      id,
      conversationId,
      turnId,
      1,
      'assistant',
      turn.agent_id!,
      at,
    );
    addText.run(id, answer, null);
  }

  database.exec(`
    CREATE TABLE new_turn_memories (
      turn_id INTEGER NOT NULL REFERENCES new_turns (id) ON DELETE CASCADE,
      memory_id TEXT NOT NULL REFERENCES memories (id) ON DELETE CASCADE,
      version INTEGER NOT NULL CHECK (version > 0),
      PRIMARY KEY (turn_id, memory_id)
    ) STRICT;
    INSERT INTO new_turn_memories SELECT * FROM turn_memories;

    DROP TABLE turn_memories;
    DROP TABLE conversation_turns;
    -- This also corrects the references of the other tables.
    ALTER TABLE new_turns RENAME TO conversation_turns;
    ALTER TABLE new_turn_memories RENAME TO turn_memories;

    CREATE INDEX turn_memories_by_memory ON turn_memories (memory_id);
    CREATE INDEX turns_by_conversation
      ON conversation_turns (conversation_id, id);
    -- Several employees could work in one conversation later.
    CREATE UNIQUE INDEX one_answer_per_employee
      ON conversation_turns (conversation_id, agent_id)
      WHERE state = 'running';
  `);
}

/**
 * Puts the permissions of each employee into one sealed set. It holds exactly
 * what counted in version 15: a stored permission within the approved ones of
 * the code. What was beyond them never counted, so it is not carried over. It
 * stays in the copy that is made before the upgrade.
 */
function sealPermissions(database: DatabaseSync, cipher: Cipher): void {
  database.exec(`
    -- Every change adds a complete set, so the earlier ones stay known.
    CREATE TABLE permission_sets (
      agent_id TEXT NOT NULL REFERENCES agents (id),
      version INTEGER NOT NULL CHECK (version > 0),
      origin TEXT NOT NULL CHECK (origin IN ('initial', 'upgrade', 'ceo')),
      content BLOB NOT NULL CHECK (length(content) > 29),
      created_at INTEGER NOT NULL,
      PRIMARY KEY (agent_id, version)
    ) STRICT;

    -- Which of them counts, sealed too. Without it, somebody could bring back
    -- an earlier set by removing the latest one.
    CREATE TABLE current_permissions (
      agent_id TEXT PRIMARY KEY REFERENCES agents (id),
      version BLOB NOT NULL CHECK (length(version) > 29)
    ) STRICT;

    -- The employee has seen nothing from before this message, not even through
    -- a later answer. It moves when a memory behind an answer is taken away.
    ALTER TABLE conversations ADD COLUMN clean_from INTEGER NOT NULL DEFAULT 0
      CHECK (clean_from >= 0);
  `);
  const selectOld = database.prepare(
    `SELECT tool, scope, permission, created_at FROM agent_permissions
     WHERE agent_id = ? ORDER BY tool, scope`,
  );
  const addSet = database.prepare(
    `INSERT INTO permission_sets VALUES (?, 1, 'upgrade', ?, ?)`,
  );
  const addCurrent = database.prepare(
    'INSERT INTO current_permissions VALUES (?, ?)',
  );
  const seal = (place: readonly string[], text: string) => {
    const sealed = cipher.seal(place, text);
    if (cipher.open(place, sealed) !== text) {
      throw new Error('The permissions could not be encrypted');
    }
    return sealed;
  };
  for (const agent of database
    .prepare('SELECT id, created_at FROM agents ORDER BY id')
    .all()) {
    const id = String(agent.id);
    const approved = new Map(
      Object.entries(INITIAL_POLICY.get(id) ?? {}).map(([tool, scopes]) => [
        tool,
        new Map(Object.entries(scopes)),
      ]),
    );
    const grants: Record<string, Record<string, Permission>> = {};
    let at = Number(agent.created_at);
    for (const row of selectOld.all(id)) {
      const [tool, scope] = [String(row.tool), String(row.scope)];
      const most = approved.get(tool)?.get(scope);
      at = Math.max(at, Number(row.created_at));
      if (!most) continue;
      (grants[tool] ??= {})[scope] =
        row.permission === 'allowed' ? most : 'approval';
    }
    const content = JSON.stringify(grants);
    addSet.run(id, seal(permissionsPlace(id, 1, 'upgrade'), content), at);
    addCurrent.run(id, seal(currentPermissionsPlace(id), '1'));
  }
  database.exec('DROP TABLE agent_permissions');
}

/**
 * Version 17: responsibilities in Portuguese, where a profile was brought back
 * from, a model for one task, and the provider of every attempt. What was
 * written before keeps its words. Attempts from before have no provider, because
 * nobody has written it down.
 */
function addProfilesAndModels(database: DatabaseSync, cipher: Cipher): void {
  database.exec(`
    -- Encrypted like the English ones. Missing if nobody has written any.
    ALTER TABLE agent_profiles ADD COLUMN responsibilities_pt BLOB
      CHECK (length(responsibilities_pt) > 29);
    ALTER TABLE agent_profiles ADD COLUMN restored_from INTEGER
      CHECK (restored_from > 0 AND restored_from < version);

    -- The CEO's choice for this one task, by the names of the provider.
    ALTER TABLE tasks ADD COLUMN model_provider TEXT
      CHECK (model_provider <> '');
    ALTER TABLE tasks ADD COLUMN model_name TEXT
      CHECK (model_name <> '' AND
        (model_name IS NULL) = (model_provider IS NULL));

    -- Written before the model is asked, so a failure keeps it too.
    ALTER TABLE task_executions ADD COLUMN provider TEXT;
    ALTER TABLE meeting_executions ADD COLUMN provider TEXT;
    ALTER TABLE ai_requests ADD COLUMN provider TEXT;
    ALTER TABLE ai_requests ADD COLUMN model TEXT;
  `);
  const fill = database.prepare(
    `UPDATE agent_profiles SET responsibilities_pt = ?
     WHERE agent_id = ? AND version = ?`,
  );
  for (const row of database
    .prepare('SELECT agent_id, version, responsibilities FROM agent_profiles')
    .all()) {
    const id = String(row.agent_id);
    const version = Number(row.version);
    const original = INITIAL_TEAM.employees.find((one) => one.id === id);
    const translated = INITIAL_RESPONSIBILITIES_PT[id];
    if (!original || !translated) continue;
    let english: string;
    try {
      const place = profilePlace(id, version, 'responsibilities');
      english = cipher.open(place, row.responsibilities);
    } catch {
      // An earlier version can be damaged. It stays as it is.
      continue;
    }
    // Only what it is a translation of.
    if (english !== JSON.stringify(original.responsibilities)) continue;
    const text = JSON.stringify(translated);
    const place = profilePlace(id, version, 'responsibilities_pt');
    const sealed = cipher.seal(place, text);
    if (cipher.open(place, sealed) !== text) {
      throw new Error('The profiles could not be encrypted');
    }
    fill.run(sealed, id, version);
  }
}

/**
 * Which files the CEO gives to an employee, and which of them were really read.
 * Never their names or words. Files that only belong to a task stay unread: the
 * upgrade attaches nothing.
 */
const ATTACHMENTS = `
  CREATE TABLE task_attachments (
    task_id TEXT NOT NULL REFERENCES tasks (id),
    position INTEGER NOT NULL CHECK (position >= 0),
    -- A deleted file leaves an empty place, so the task doesn't just go on.
    file_id TEXT REFERENCES files (id) ON DELETE SET NULL,
    PRIMARY KEY (task_id, position),
    UNIQUE (task_id, file_id)
  ) STRICT;

  CREATE INDEX task_attachments_by_file ON task_attachments (file_id)
    WHERE file_id IS NOT NULL;

  -- Everything behind a text, also what came with the texts of colleagues.
  CREATE TABLE execution_files (
    execution_id TEXT NOT NULL REFERENCES task_executions (id),
    position INTEGER NOT NULL CHECK (position >= 0),
    -- Empty after it was deleted. Then nobody else gets the text.
    file_id TEXT REFERENCES files (id) ON DELETE SET NULL,
    version INTEGER NOT NULL CHECK (version > 0),
    direct INTEGER NOT NULL CHECK (direct IN (0, 1)),
    shortened INTEGER NOT NULL CHECK (shortened IN (0, 1)),
    PRIMARY KEY (execution_id, position),
    UNIQUE (execution_id, file_id)
  ) STRICT;

  CREATE INDEX execution_files_by_file ON execution_files (file_id)
    WHERE file_id IS NOT NULL;

  -- For a document in a message, once it was read.
  ALTER TABLE message_parts ADD COLUMN file_version INTEGER
    CHECK (file_version IS NULL OR (file_version > 0 AND kind = 'document'));
  ALTER TABLE message_parts ADD COLUMN shortened INTEGER
    CHECK (shortened IN (0, 1) AND
      (shortened IS NULL) = (file_version IS NULL));
`;

/**
 * The audit log (P19). Only the number and the time of an entry are readable.
 * The marker exists from the beginning, so an empty log can't be a deleted one.
 */
function addAudit(database: DatabaseSync, cipher: Cipher): void {
  database.exec(`
    CREATE TABLE audit_events (
      sequence INTEGER PRIMARY KEY CHECK (sequence > 0),
      at INTEGER NOT NULL CHECK (at >= 0),
      content BLOB NOT NULL CHECK (length(content) > 29)
    ) STRICT;

    CREATE TABLE audit_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      content BLOB NOT NULL CHECK (length(content) > 29)
    ) STRICT;
  `);
  database
    .prepare('INSERT INTO audit_state (id, content) VALUES (1, ?)')
    .run(cipher.seal(auditStatePlace, JSON.stringify(EMPTY_AUDIT)));
}

/**
 * Requests for the approval of the CEO (P19 C). Before, they were only in
 * memory. A file is named without a reference, so that the history stays when
 * it is deleted. The number in the check is `APPROVAL_LIFETIME`.
 */
function addApprovals(database: DatabaseSync, cipher: Cipher): void {
  database.exec(`
    CREATE TABLE approvals (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL REFERENCES agents (id),
      task_id TEXT REFERENCES tasks (id),
      tool TEXT NOT NULL,
      scope TEXT NOT NULL,
      file_id TEXT,
      test INTEGER NOT NULL CHECK (test IN (0, 1)),
      state TEXT NOT NULL CHECK (state IN ('pending', 'approved', 'denied',
        'expired', 'consumed', 'withdrawn')),
      reason TEXT,
      outcome TEXT CHECK (outcome IN ('succeeded', 'failed', 'unknown')),
      requested_at INTEGER NOT NULL CHECK (requested_at > 0),
      expires_at INTEGER NOT NULL,
      decided_at INTEGER,
      ended_at INTEGER,
      revision INTEGER NOT NULL CHECK (revision > 0),
      -- The details while it is open. Afterwards only the seal.
      content BLOB NOT NULL CHECK (length(content) > 29),
      CHECK (expires_at = requested_at + 3600000),
      CHECK ((test = 1) = (task_id IS NULL)),
      CHECK ((state IN ('pending', 'approved')) = (ended_at IS NULL)),
      CHECK (state NOT IN ('approved', 'denied', 'consumed')
        OR decided_at IS NOT NULL),
      CHECK (state <> 'pending' OR decided_at IS NULL),
      CHECK ((state = 'withdrawn') = (reason IS NOT NULL)),
      CHECK (outcome IS NULL OR state = 'consumed'),
      CHECK (state <> 'consumed' OR test = 0)
    ) STRICT;

    CREATE INDEX approvals_by_task ON approvals (task_id)
      WHERE task_id IS NOT NULL;
    CREATE INDEX approvals_by_end ON approvals (ended_at);

    CREATE TABLE approval_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      content BLOB NOT NULL CHECK (length(content) > 29)
    ) STRICT;
  `);
  database
    .prepare('INSERT INTO approval_state (id, content) VALUES (1, ?)')
    .run(cipher.seal(approvalStatePlace, JSON.stringify(EMPTY_APPROVALS)));
}

/**
 * Changes to the database, in order. Never edit one that has been released:
 * add another at the end.
 */
export const MIGRATIONS: readonly Migration[] = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    revoked_at INTEGER
  ) STRICT;

  CREATE INDEX sessions_by_user ON sessions (user_id);
  `,
  // The employees (P14). They are never deleted, because later tasks,
  // conversations and memories belong to their IDs. No provider or model is
  // named here: which AI answers is only in the AI settings.
  `
  CREATE TABLE departments (
    id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 40),
    name TEXT NOT NULL UNIQUE CHECK (trim(name) <> ''),
    description TEXT NOT NULL,
    active INTEGER NOT NULL CHECK (active IN (0, 1))
  ) STRICT;

  CREATE TABLE agents (
    id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 40),
    display_name TEXT NOT NULL COLLATE NOCASE UNIQUE
      CHECK (trim(display_name) <> ''),
    role TEXT NOT NULL CHECK (trim(role) <> ''),
    department_id TEXT NOT NULL REFERENCES departments (id),
    workstation_id TEXT NOT NULL UNIQUE,
    avatar_id TEXT NOT NULL UNIQUE,
    active INTEGER NOT NULL CHECK (active IN (0, 1)),
    created_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE agent_profiles (
    agent_id TEXT NOT NULL REFERENCES agents (id),
    version INTEGER NOT NULL CHECK (version > 0),
    personality TEXT NOT NULL
      CHECK (trim(personality) <> '' AND length(personality) <= 200),
    responsibilities TEXT NOT NULL
      CHECK (json_valid(responsibilities) AND
             json_type(responsibilities) = 'array'),
    preferred_language TEXT NOT NULL
      CHECK (preferred_language IN ('auto', 'en-GB', 'pt-BR')),
    teaches TEXT NOT NULL
      CHECK (json_valid(teaches) AND json_type(teaches) = 'array'),
    created_at INTEGER NOT NULL,
    PRIMARY KEY (agent_id, version)
  ) STRICT;

  CREATE TABLE agent_permissions (
    agent_id TEXT NOT NULL REFERENCES agents (id),
    tool TEXT NOT NULL,
    scope TEXT NOT NULL,
    permission TEXT NOT NULL CHECK (permission IN ('allowed', 'approval')),
    created_at INTEGER NOT NULL,
    PRIMARY KEY (agent_id, tool, scope)
  ) STRICT;
  `,
  // Encryption (P14).
  encryptProfiles,
  // Tasks (P14). Texts are encrypted, and states, dates and codes are not. The
  // CEO's ID is no reference, because resetting the password removes the user.
  // The indexes make it impossible to run a task twice at the same time.
  `
  CREATE TABLE tasks (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    created_by TEXT NOT NULL,
    assigned_agent_id TEXT NOT NULL REFERENCES agents (id),
    title BLOB NOT NULL CHECK (length(title) > 29),
    description BLOB NOT NULL CHECK (length(description) >= 29),
    language TEXT NOT NULL CHECK (language IN ('en-GB', 'pt-BR')),
    priority TEXT NOT NULL CHECK (priority IN ('high', 'medium', 'low')),
    status TEXT NOT NULL CHECK (status IN ('draft', 'queued', 'running',
      'waiting_dependency', 'waiting_input', 'awaiting_approval', 'completed',
      'failed', 'cancelled')),
    problem TEXT,
    due_at INTEGER,
    queued_at INTEGER,
    version INTEGER NOT NULL CHECK (version > 0),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    CHECK (status <> 'queued' OR queued_at IS NOT NULL)
  ) STRICT;

  CREATE INDEX tasks_by_status ON tasks (status, queued_at);

  CREATE TABLE task_executions (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    task_id TEXT NOT NULL REFERENCES tasks (id),
    agent_id TEXT NOT NULL REFERENCES agents (id),
    attempt INTEGER NOT NULL CHECK (attempt > 0),
    status TEXT NOT NULL CHECK (status IN
      ('running', 'completed', 'failed', 'cancelled', 'interrupted')),
    -- 1 only if it can have no effect besides its text.
    repeatable INTEGER NOT NULL CHECK (repeatable IN (0, 1)),
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    problem TEXT,
    result BLOB CHECK (length(result) > 29),
    model TEXT,
    simulated INTEGER CHECK (simulated IN (0, 1)),
    UNIQUE (task_id, attempt),
    CHECK ((status = 'running') = (ended_at IS NULL)),
    CHECK (status <> 'completed' OR result IS NOT NULL)
  ) STRICT;

  CREATE UNIQUE INDEX one_execution_per_task
    ON task_executions (task_id) WHERE status = 'running';
  CREATE UNIQUE INDEX one_execution_per_agent
    ON task_executions (agent_id) WHERE status = 'running';
  `,
  // Files (P14). Only what is known about them: each content is an encrypted
  // file of its own. The state says what a crash has left unfinished. The areas
  // are checked in the code, because later employees can bring new ones.
  `
  CREATE TABLE files (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    created_by TEXT NOT NULL,
    agent_id TEXT REFERENCES agents (id),
    area TEXT NOT NULL CHECK (length(area) BETWEEN 1 AND 40),
    path BLOB NOT NULL CHECK (length(path) > 29),
    type TEXT NOT NULL,
    size INTEGER NOT NULL CHECK (size > 0),
    checksum BLOB NOT NULL CHECK (length(checksum) > 29),
    origin TEXT NOT NULL CHECK (origin IN ('uploaded', 'generated')),
    -- The attempt that has made it, if it was one.
    execution_id TEXT REFERENCES task_executions (id),
    state TEXT NOT NULL CHECK (state IN ('storing', 'stored', 'deleting')),
    version INTEGER NOT NULL CHECK (version > 0),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    CHECK (area <> 'own-workspace' OR agent_id IS NOT NULL),
    CHECK (area <> 'ceo-private' OR agent_id IS NULL),
    CHECK (origin = 'generated' OR execution_id IS NULL)
  ) STRICT;

  CREATE TABLE task_files (
    task_id TEXT NOT NULL REFERENCES tasks (id),
    file_id TEXT NOT NULL REFERENCES files (id) ON DELETE CASCADE,
    relation TEXT NOT NULL CHECK (relation IN ('input', 'output')),
    PRIMARY KEY (task_id, file_id)
  ) STRICT;

  CREATE INDEX task_files_by_file ON task_files (file_id);
  `,
  // Figures (P14).
  recordAiRequests,
  // Memories (P15). Only confirmed ones are in here. The words are encrypted.
  // The last part lets requests for suggestions be counted as what they are.
  `
  CREATE TABLE memories (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    created_by TEXT NOT NULL,
    -- The one employee whose private memory it is, or shared knowledge.
    owner_agent_id TEXT REFERENCES agents (id),
    everyone INTEGER NOT NULL CHECK (everyone IN (0, 1)),
    kind TEXT NOT NULL
      CHECK (kind IN ('preference', 'project', 'instruction', 'fact')),
    content BLOB NOT NULL CHECK (length(content) > 29),
    origin TEXT NOT NULL CHECK (origin IN ('ceo', 'suggestion', 'automatic')),
    suggested_by TEXT REFERENCES agents (id),
    source TEXT CHECK (source IN ('conversation', 'task')),
    task_id TEXT REFERENCES tasks (id),
    model TEXT,
    simulated INTEGER CHECK (simulated IN (0, 1)),
    edited INTEGER NOT NULL CHECK (edited IN (0, 1)),
    version INTEGER NOT NULL CHECK (version > 0),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    CHECK (owner_agent_id IS NULL OR everyone = 0),
    CHECK ((origin = 'ceo') = (suggested_by IS NULL)),
    CHECK ((origin = 'ceo') = (source IS NULL)),
    CHECK ((origin = 'ceo') = (model IS NULL)),
    CHECK ((origin = 'ceo') = (simulated IS NULL)),
    CHECK (coalesce(source = 'task', 0) = (task_id IS NOT NULL))
  ) STRICT;

  CREATE INDEX memories_by_owner ON memories (owner_agent_id);

  -- Who may use shared knowledge that is not for everyone.
  CREATE TABLE memory_grants (
    memory_id TEXT NOT NULL REFERENCES memories (id) ON DELETE CASCADE,
    agent_id TEXT REFERENCES agents (id),
    department_id TEXT REFERENCES departments (id),
    UNIQUE (memory_id, agent_id),
    UNIQUE (memory_id, department_id),
    CHECK ((agent_id IS NULL) <> (department_id IS NULL))
  ) STRICT;

  CREATE TABLE memory_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    mode TEXT NOT NULL CHECK (mode IN ('manual', 'automatic')),
    updated_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE counted_requests (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    agent_id TEXT NOT NULL REFERENCES agents (id),
    purpose TEXT NOT NULL
      CHECK (purpose IN ('task', 'conversation', 'memory')),
    status TEXT NOT NULL CHECK (status IN
      ('running', 'completed', 'failed', 'cancelled', 'interrupted')),
    started_at INTEGER NOT NULL,
    -- Unknown if the backend stopped meanwhile.
    ended_at INTEGER CHECK (ended_at >= started_at),
    characters INTEGER CHECK (characters >= 0),
    simulated INTEGER CHECK (simulated IN (0, 1)),
    CHECK ((status IN ('running', 'interrupted')) = (ended_at IS NULL))
  ) STRICT;

  INSERT INTO counted_requests
  SELECT id, agent_id, purpose, status, started_at, ended_at, characters,
    simulated
  FROM ai_requests;

  DROP TABLE ai_requests;
  ALTER TABLE counted_requests RENAME TO ai_requests;
  CREATE INDEX ai_requests_by_start ON ai_requests (started_at);
  `,
  `
  -- What the CEO has chosen in the browser, encrypted. Backups include it.
  CREATE TABLE interface_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    content BLOB NOT NULL CHECK (length(content) > 29),
    -- It comes from a backup, and no browser has taken it over yet.
    restored INTEGER NOT NULL CHECK (restored IN (0, 1)),
    updated_at INTEGER NOT NULL
  ) STRICT;
  `,
  // Conversations (P15). Every word is encrypted. An answer that is being
  // written has the state 'running', so that a restart finds it again. The
  // provider is only written down here: which one answers is in the AI settings.
  `
  CREATE TABLE conversations (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    created_by TEXT NOT NULL,
    agent_id TEXT NOT NULL REFERENCES agents (id),
    title BLOB CHECK (length(title) > 29),
    -- What the CEO wrote about the project, only for this conversation.
    context BLOB CHECK (length(context) > 29),
    -- The model reads nothing before this message.
    read_from INTEGER NOT NULL CHECK (read_from >= 0),
    archived_at INTEGER,
    version INTEGER NOT NULL CHECK (version > 0),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  ) STRICT;

  CREATE INDEX conversations_by_update ON conversations (updated_at);

  -- One message of the CEO and its answer.
  CREATE TABLE conversation_turns (
    id INTEGER PRIMARY KEY,
    conversation_id TEXT NOT NULL
      REFERENCES conversations (id) ON DELETE CASCADE,
    question BLOB NOT NULL CHECK (length(question) > 29),
    -- The same with the reminders for the model.
    sent BLOB NOT NULL CHECK (length(sent) > 29),
    usual TEXT NOT NULL CHECK (usual IN ('en', 'pt')),
    answer BLOB NOT NULL CHECK (length(answer) >= 29),
    state TEXT NOT NULL CHECK (state <> ''),
    memories INTEGER NOT NULL CHECK (memories >= 0),
    provider TEXT,
    model TEXT,
    simulated INTEGER CHECK (simulated IN (0, 1)),
    created_at INTEGER NOT NULL,
    ended_at INTEGER,
    CHECK ((state = 'running') = (ended_at IS NULL))
  ) STRICT;

  CREATE INDEX turns_by_conversation
    ON conversation_turns (conversation_id, id);
  CREATE UNIQUE INDEX one_answer_per_conversation
    ON conversation_turns (conversation_id) WHERE state = 'running';

  -- Which memories were given with a message. A deleted memory is also gone
  -- from here.
  CREATE TABLE turn_memories (
    turn_id INTEGER NOT NULL
      REFERENCES conversation_turns (id) ON DELETE CASCADE,
    memory_id TEXT NOT NULL REFERENCES memories (id) ON DELETE CASCADE,
    version INTEGER NOT NULL CHECK (version > 0),
    PRIMARY KEY (turn_id, memory_id)
  ) STRICT;

  CREATE INDEX turn_memories_by_memory ON turn_memories (memory_id);
  `,
  // Every message in a row of its own (P15).
  separateMessages,
  // Plans (P16). What a model has suggested for a task, encrypted, and what the
  // CEO decided. A part becomes a task only once, which the last index ensures.
  // The depth has a wide limit here. The one that counts is in the code.
  `
  CREATE TABLE task_plans (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    task_id TEXT NOT NULL REFERENCES tasks (id),
    -- The attempt that suggested it, with its model.
    execution_id TEXT NOT NULL UNIQUE REFERENCES task_executions (id),
    status TEXT NOT NULL CHECK (status IN
      ('proposed', 'incomplete', 'accepted', 'rejected', 'replaced')),
    -- Who had to agree. Only the CEO's review exists.
    autonomy TEXT NOT NULL CHECK (autonomy IN ('review', 'automatic')),
    content BLOB NOT NULL CHECK (length(content) > 29),
    decided_by TEXT,
    decided_at INTEGER,
    created_at INTEGER NOT NULL,
    CHECK ((status IN ('accepted', 'rejected')) = (decided_at IS NOT NULL)),
    CHECK ((decided_by IS NULL) = (decided_at IS NULL))
  ) STRICT;

  CREATE INDEX plans_by_task ON task_plans (task_id);
  CREATE UNIQUE INDEX one_open_plan ON task_plans (task_id)
    WHERE status IN ('proposed', 'incomplete');
  CREATE UNIQUE INDEX one_accepted_plan ON task_plans (task_id)
    WHERE status = 'accepted';

  ALTER TABLE tasks ADD COLUMN coordinate INTEGER NOT NULL DEFAULT 0
    CHECK (coordinate IN (0, 1));
  ALTER TABLE tasks ADD COLUMN parent_id TEXT REFERENCES tasks (id);
  ALTER TABLE tasks ADD COLUMN mission_id TEXT REFERENCES tasks (id);
  ALTER TABLE tasks ADD COLUMN depth INTEGER NOT NULL DEFAULT 0
    CHECK (depth BETWEEN 0 AND 10 AND (depth = 0) = (parent_id IS NULL)
      AND (parent_id IS NULL) = (mission_id IS NULL) AND parent_id IS NOT id);
  ALTER TABLE tasks ADD COLUMN plan_id TEXT REFERENCES task_plans (id);
  ALTER TABLE tasks ADD COLUMN plan_position INTEGER
    -- Without NULL as a result, which would count as correct.
    CHECK (coalesce(plan_position, 0) >= 0
      AND (plan_position IS NULL) = (plan_id IS NULL)
      AND (plan_id IS NULL) = (parent_id IS NULL));

  CREATE INDEX tasks_by_parent ON tasks (parent_id);
  CREATE INDEX tasks_by_mission ON tasks (mission_id);
  CREATE UNIQUE INDEX one_task_per_part ON tasks (plan_id, plan_position);
  `,
  // What parts of a plan need from each other (P16). The code refuses circles.
  // An attempt also records which memories have gone into it, directly or with a
  // result of somebody else. They stay recorded after a memory was deleted,
  // because then nobody can say any more who may know it.
  `
  CREATE TABLE task_dependencies (
    task_id TEXT NOT NULL REFERENCES tasks (id),
    depends_on_id TEXT NOT NULL REFERENCES tasks (id),
    PRIMARY KEY (task_id, depends_on_id),
    CHECK (task_id <> depends_on_id)
  ) STRICT;

  CREATE INDEX dependencies_by_needed ON task_dependencies (depends_on_id);

  CREATE TABLE execution_memories (
    execution_id TEXT NOT NULL REFERENCES task_executions (id),
    memory_id TEXT NOT NULL CHECK (length(memory_id) = 36),
    version INTEGER NOT NULL CHECK (version > 0),
    PRIMARY KEY (execution_id, memory_id)
  ) STRICT;

  -- What one attempt was given from another one. Both say who and when.
  CREATE TABLE agent_messages (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    from_execution_id TEXT NOT NULL REFERENCES task_executions (id),
    to_execution_id TEXT NOT NULL REFERENCES task_executions (id),
    kind TEXT NOT NULL CHECK (kind IN ('result')),
    content BLOB NOT NULL CHECK (length(content) > 29),
    shortened INTEGER NOT NULL CHECK (shortened IN (0, 1)),
    created_at INTEGER NOT NULL,
    UNIQUE (to_execution_id, from_execution_id),
    CHECK (from_execution_id <> to_execution_id)
  ) STRICT;
  `,
  // Meetings (P17). The words are encrypted; who, when and in which state are
  // not. The participants speak in the order of their positions, and the first
  // one leads. The limits that count are in the code, and these are wider.
  `
  CREATE TABLE meetings (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    created_by TEXT NOT NULL,
    -- Only for one that an employee has suggested.
    proposed_by TEXT REFERENCES agents (id),
    reason BLOB CHECK (length(reason) > 29),
    task_id TEXT REFERENCES tasks (id),
    title BLOB NOT NULL CHECK (length(title) > 29),
    purpose BLOB NOT NULL CHECK (length(purpose) >= 29),
    agenda BLOB NOT NULL CHECK (length(agenda) > 29),
    language TEXT NOT NULL CHECK (language IN ('en-GB', 'pt-BR')),
    status TEXT NOT NULL CHECK (status IN
      ('draft', 'running', 'waiting', 'completed', 'cancelled')),
    problem TEXT,
    -- Decided when it starts, so later limits don't change it.
    turns INTEGER NOT NULL CHECK (turns BETWEEN 0 AND 1000),
    -- Nobody speaks any more, and the minutes come next.
    closing INTEGER NOT NULL CHECK (closing IN (0, 1)),
    version INTEGER NOT NULL CHECK (version > 0),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    started_at INTEGER,
    ended_at INTEGER,
    CHECK ((proposed_by IS NULL) = (reason IS NULL)),
    CHECK (proposed_by IS NULL OR task_id IS NOT NULL),
    CHECK (status NOT IN ('running', 'waiting', 'completed')
      OR (started_at IS NOT NULL AND turns > 0)),
    CHECK ((status IN ('completed', 'cancelled')) = (ended_at IS NOT NULL))
  ) STRICT;

  CREATE INDEX meetings_by_status ON meetings (status);
  CREATE UNIQUE INDEX one_open_proposal ON meetings (task_id)
    WHERE proposed_by IS NOT NULL AND status = 'draft';

  CREATE TABLE meeting_participants (
    meeting_id TEXT NOT NULL REFERENCES meetings (id) ON DELETE CASCADE,
    agent_id TEXT NOT NULL REFERENCES agents (id),
    position INTEGER NOT NULL CHECK (position >= 0),
    PRIMARY KEY (meeting_id, agent_id),
    UNIQUE (meeting_id, position)
  ) STRICT;

  -- Every request to the AI for a meeting. Its number is the one that a
  -- contribution gets, or 0 for the minutes. Only one attempt can give it.
  CREATE TABLE meeting_executions (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    meeting_id TEXT NOT NULL REFERENCES meetings (id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('contribution', 'minutes')),
    number INTEGER NOT NULL CHECK (number >= 0),
    agent_id TEXT NOT NULL REFERENCES agents (id),
    status TEXT NOT NULL CHECK (status IN
      ('running', 'completed', 'failed', 'cancelled', 'interrupted')),
    problem TEXT,
    content BLOB CHECK (length(content) > 29),
    shortened INTEGER CHECK (shortened IN (0, 1)),
    model TEXT,
    simulated INTEGER CHECK (simulated IN (0, 1)),
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    CHECK ((kind = 'minutes') = (number = 0)),
    CHECK ((status = 'running') = (ended_at IS NULL)),
    CHECK ((status = 'completed') = (content IS NOT NULL)),
    CHECK ((content IS NULL) = (shortened IS NULL)),
    CHECK (content IS NULL OR (model IS NOT NULL AND simulated IS NOT NULL))
  ) STRICT;

  CREATE UNIQUE INDEX one_text_per_number
    ON meeting_executions (meeting_id, number) WHERE status = 'completed';
  CREATE UNIQUE INDEX one_execution_per_meeting
    ON meeting_executions (meeting_id) WHERE status = 'running';

  -- Which memories have gone into it. They stay recorded after a memory was
  -- deleted, because then nobody can say any more who may know it.
  CREATE TABLE meeting_memories (
    execution_id TEXT NOT NULL
      REFERENCES meeting_executions (id) ON DELETE CASCADE,
    memory_id TEXT NOT NULL CHECK (length(memory_id) = 36),
    version INTEGER NOT NULL CHECK (version > 0),
    PRIMARY KEY (execution_id, memory_id)
  ) STRICT;

  -- Which action items the CEO has made a task of. Each only once.
  CREATE TABLE meeting_tasks (
    meeting_id TEXT NOT NULL REFERENCES meetings (id),
    position INTEGER NOT NULL CHECK (position >= 0),
    task_id TEXT NOT NULL UNIQUE REFERENCES tasks (id),
    created_at INTEGER NOT NULL,
    PRIMARY KEY (meeting_id, position)
  ) STRICT;

  -- Requests for meetings are counted as what they are.
  CREATE TABLE counted_requests (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    agent_id TEXT NOT NULL REFERENCES agents (id),
    purpose TEXT NOT NULL
      CHECK (purpose IN ('task', 'conversation', 'memory', 'meeting')),
    status TEXT NOT NULL CHECK (status IN
      ('running', 'completed', 'failed', 'cancelled', 'interrupted')),
    started_at INTEGER NOT NULL,
    -- Unknown if the backend stopped meanwhile.
    ended_at INTEGER CHECK (ended_at >= started_at),
    characters INTEGER CHECK (characters >= 0),
    simulated INTEGER CHECK (simulated IN (0, 1)),
    CHECK ((status IN ('running', 'interrupted')) = (ended_at IS NULL))
  ) STRICT;

  INSERT INTO counted_requests
  SELECT id, agent_id, purpose, status, started_at, ended_at, characters,
    simulated
  FROM ai_requests;

  DROP TABLE ai_requests;
  ALTER TABLE counted_requests RENAME TO ai_requests;
  CREATE INDEX ai_requests_by_start ON ai_requests (started_at);
  `,
  // Final reports (P17). What an attempt was for, because a plan must never be
  // passed on as a result. A report records every part as it was at the start,
  // with the attempt whose text was used. One with something missing can't exist
  // without the approval of the CEO.
  `
  ALTER TABLE task_executions ADD COLUMN kind TEXT NOT NULL DEFAULT 'text'
    CHECK (kind IN ('text', 'plan', 'report'));
  UPDATE task_executions SET kind = 'plan'
    WHERE id IN (SELECT execution_id FROM task_plans)
      OR problem = 'invalid_plan'
      OR (status <> 'completed'
        AND task_id IN (SELECT id FROM tasks WHERE coordinate = 1));

  CREATE UNIQUE INDEX one_report_per_task ON task_executions (task_id)
    WHERE kind = 'report' AND status = 'completed';

  -- Only while the approved report waits for its turn or is written.
  ALTER TABLE tasks ADD COLUMN partial_approved_at INTEGER
    CHECK (partial_approved_at IS NULL OR status IN ('queued', 'running'));
  -- The IDs of finished parts that the CEO agreed to do without.
  ALTER TABLE tasks ADD COLUMN partial_without TEXT
    CHECK ((partial_without IS NULL) = (partial_approved_at IS NULL));

  CREATE TABLE task_reports (
    execution_id TEXT PRIMARY KEY REFERENCES task_executions (id),
    partial INTEGER NOT NULL CHECK (partial IN (0, 1)),
    approved_by TEXT,
    approved_at INTEGER,
    CHECK ((partial = 1) = (approved_at IS NOT NULL)),
    CHECK ((approved_by IS NULL) = (approved_at IS NULL))
  ) STRICT;

  CREATE TABLE task_report_parts (
    execution_id TEXT NOT NULL REFERENCES task_reports (execution_id),
    task_id TEXT NOT NULL REFERENCES tasks (id),
    agent_id TEXT NOT NULL REFERENCES agents (id),
    status TEXT NOT NULL,
    -- The attempt whose text went into the report.
    source_id TEXT REFERENCES task_executions (id),
    partial INTEGER NOT NULL CHECK (partial IN (0, 1)),
    problem TEXT,
    PRIMARY KEY (execution_id, task_id),
    CHECK (source_id IS NULL OR (status = 'completed' AND problem IS NULL)),
    CHECK (source_id IS NOT NULL OR status <> 'completed'
      OR problem IS NOT NULL)
  ) STRICT;
  `,
  // The CEO takes part in meetings (P17). Remarks and what the employees say get
  // their numbers from one row, `entry`, so the minutes can refer to both. What
  // was said before keeps its number. The rebuilt tables get every row as it
  // was, because a memory that was used must stay known.
  `
  ALTER TABLE meetings ADD COLUMN ceo_mode TEXT NOT NULL DEFAULT 'observe'
    CHECK (ceo_mode IN ('observe', 'attend'));

  CREATE TABLE next_executions (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    meeting_id TEXT NOT NULL REFERENCES meetings (id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('contribution', 'answer', 'minutes')),
    -- Counted for each kind on its own, or 0 for the minutes.
    number INTEGER NOT NULL CHECK (number >= 0),
    entry INTEGER CHECK (entry > 0),
    agent_id TEXT NOT NULL REFERENCES agents (id),
    status TEXT NOT NULL CHECK (status IN
      ('running', 'completed', 'failed', 'cancelled', 'interrupted')),
    problem TEXT,
    content BLOB CHECK (length(content) > 29),
    shortened INTEGER CHECK (shortened IN (0, 1)),
    -- Longer texts from before were shortened to fit into the request.
    condensed INTEGER NOT NULL DEFAULT 0 CHECK (condensed IN (0, 1)),
    model TEXT,
    simulated INTEGER CHECK (simulated IN (0, 1)),
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    CHECK ((kind = 'minutes') = (number = 0)),
    CHECK ((entry IS NOT NULL) = (kind <> 'minutes' AND status = 'completed')),
    CHECK ((status = 'running') = (ended_at IS NULL)),
    CHECK ((status = 'completed') = (content IS NOT NULL)),
    CHECK ((content IS NULL) = (shortened IS NULL)),
    CHECK (content IS NULL OR (model IS NOT NULL AND simulated IS NOT NULL))
  ) STRICT;

  INSERT INTO next_executions (id, meeting_id, kind, number, entry, agent_id,
    status, problem, content, shortened, model, simulated, started_at, ended_at)
  SELECT id, meeting_id, kind, number,
    iif(kind = 'contribution' AND status = 'completed', number, NULL),
    agent_id, status, problem, content, shortened, model, simulated,
    started_at, ended_at
  FROM meeting_executions ORDER BY rowid;

  CREATE TABLE next_memories (
    execution_id TEXT NOT NULL
      REFERENCES next_executions (id) ON DELETE CASCADE,
    memory_id TEXT NOT NULL CHECK (length(memory_id) = 36),
    version INTEGER NOT NULL CHECK (version > 0),
    PRIMARY KEY (execution_id, memory_id)
  ) STRICT;
  INSERT INTO next_memories SELECT * FROM meeting_memories;

  -- In this order. Otherwise the first would take the second with it.
  DROP TABLE meeting_memories;
  DROP TABLE meeting_executions;
  ALTER TABLE next_executions RENAME TO meeting_executions;
  ALTER TABLE next_memories RENAME TO meeting_memories;

  CREATE UNIQUE INDEX one_text_per_number
    ON meeting_executions (meeting_id, kind, number)
    WHERE status = 'completed';
  CREATE UNIQUE INDEX one_text_per_entry
    ON meeting_executions (meeting_id, entry) WHERE entry IS NOT NULL;
  CREATE UNIQUE INDEX one_execution_per_meeting
    ON meeting_executions (meeting_id) WHERE status = 'running';

  CREATE TABLE meeting_remarks (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    meeting_id TEXT NOT NULL REFERENCES meetings (id) ON DELETE CASCADE,
    entry INTEGER NOT NULL CHECK (entry > 0),
    -- Missing if it is for everyone.
    to_agent_id TEXT REFERENCES agents (id),
    content BLOB NOT NULL CHECK (length(content) > 29),
    created_at INTEGER NOT NULL,
    UNIQUE (meeting_id, entry)
  ) STRICT;

  -- Whoever was asked to answer a remark, each only once.
  CREATE TABLE meeting_answers (
    meeting_id TEXT NOT NULL REFERENCES meetings (id) ON DELETE CASCADE,
    number INTEGER NOT NULL CHECK (number > 0),
    remark_id TEXT NOT NULL REFERENCES meeting_remarks (id) ON DELETE CASCADE,
    agent_id TEXT NOT NULL REFERENCES agents (id),
    status TEXT NOT NULL CHECK (status IN ('open', 'answered', 'skipped')),
    created_at INTEGER NOT NULL,
    PRIMARY KEY (meeting_id, number),
    UNIQUE (remark_id, agent_id)
  ) STRICT;

  -- An index can't look into two tables.
  CREATE TRIGGER remark_has_own_entry BEFORE INSERT ON meeting_remarks
  WHEN EXISTS (SELECT 1 FROM meeting_executions
    WHERE meeting_id = NEW.meeting_id AND entry = NEW.entry)
  BEGIN SELECT RAISE(ABORT, 'constraint failed: entry is taken'); END;
  CREATE TRIGGER text_has_own_entry BEFORE UPDATE OF entry
    ON meeting_executions
  WHEN EXISTS (SELECT 1 FROM meeting_remarks
    WHERE meeting_id = NEW.meeting_id AND entry = NEW.entry)
  BEGIN SELECT RAISE(ABORT, 'constraint failed: entry is taken'); END;
  `,
  // Permissions as sealed sets, and from where a conversation is clean (P18).
  sealPermissions,
  // Profiles in two languages, and which model was chosen (P18).
  addProfilesAndModels,
  // Files that employees read (P18 D).
  ATTACHMENTS,
  // The audit log (P19 A).
  addAudit,
  // Requests for approval (P19 C).
  addApprovals,
  // Deleting tasks (P20 B). A memory stays when its task is deleted, and then
  // only says that it came from one. The rebuilt tables get every row as it
  // was, in the same order. A saved result stays too, so what is said about it
  // is kept with it, and `kept_complete` shows that its attempt is gone.
  `
  CREATE TABLE next_memories (
    id TEXT PRIMARY KEY CHECK (length(id) = 36),
    created_by TEXT NOT NULL,
    -- The one employee whose private memory it is, or shared knowledge.
    owner_agent_id TEXT REFERENCES agents (id),
    everyone INTEGER NOT NULL CHECK (everyone IN (0, 1)),
    kind TEXT NOT NULL
      CHECK (kind IN ('preference', 'project', 'instruction', 'fact')),
    content BLOB NOT NULL CHECK (length(content) > 29),
    origin TEXT NOT NULL CHECK (origin IN ('ceo', 'suggestion', 'automatic')),
    suggested_by TEXT REFERENCES agents (id),
    source TEXT CHECK (source IN ('conversation', 'task')),
    -- Empty after the task was deleted.
    task_id TEXT REFERENCES tasks (id) ON DELETE SET NULL,
    model TEXT,
    simulated INTEGER CHECK (simulated IN (0, 1)),
    edited INTEGER NOT NULL CHECK (edited IN (0, 1)),
    version INTEGER NOT NULL CHECK (version > 0),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    CHECK (owner_agent_id IS NULL OR everyone = 0),
    CHECK ((origin = 'ceo') = (suggested_by IS NULL)),
    CHECK ((origin = 'ceo') = (source IS NULL)),
    CHECK ((origin = 'ceo') = (model IS NULL)),
    CHECK ((origin = 'ceo') = (simulated IS NULL)),
    CHECK (task_id IS NULL OR coalesce(source = 'task', 0))
  ) STRICT;
  INSERT INTO next_memories SELECT * FROM memories ORDER BY rowid;

  CREATE TABLE next_grants (
    memory_id TEXT NOT NULL REFERENCES next_memories (id) ON DELETE CASCADE,
    agent_id TEXT REFERENCES agents (id),
    department_id TEXT REFERENCES departments (id),
    UNIQUE (memory_id, agent_id),
    UNIQUE (memory_id, department_id),
    CHECK ((agent_id IS NULL) <> (department_id IS NULL))
  ) STRICT;
  INSERT INTO next_grants SELECT * FROM memory_grants ORDER BY rowid;

  CREATE TABLE next_turn_memories (
    turn_id INTEGER NOT NULL
      REFERENCES conversation_turns (id) ON DELETE CASCADE,
    memory_id TEXT NOT NULL REFERENCES next_memories (id) ON DELETE CASCADE,
    version INTEGER NOT NULL CHECK (version > 0),
    PRIMARY KEY (turn_id, memory_id)
  ) STRICT;
  INSERT INTO next_turn_memories SELECT * FROM turn_memories ORDER BY rowid;

  -- In this order. Otherwise the last one would take the others with it.
  DROP TABLE turn_memories;
  DROP TABLE memory_grants;
  DROP TABLE memories;
  ALTER TABLE next_memories RENAME TO memories;
  ALTER TABLE next_grants RENAME TO memory_grants;
  ALTER TABLE next_turn_memories RENAME TO turn_memories;
  CREATE INDEX memories_by_owner ON memories (owner_agent_id);
  CREATE INDEX turn_memories_by_memory ON turn_memories (memory_id);

  ALTER TABLE files ADD COLUMN kept_model TEXT;
  ALTER TABLE files ADD COLUMN kept_simulated INTEGER
    CHECK (kept_simulated IN (0, 1));
  ALTER TABLE files ADD COLUMN kept_complete INTEGER
    CHECK (kept_complete IS NULL OR (kept_complete IN (0, 1)
      AND execution_id IS NULL AND origin = 'generated'));
  `,
];
