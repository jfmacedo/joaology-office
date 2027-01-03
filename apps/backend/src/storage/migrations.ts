import type { DatabaseSync } from 'node:sqlite';
import type { Cipher } from './cipher.ts';

/** SQL, or code when existing texts have to be encrypted. */
export type Migration =
  string | ((database: DatabaseSync, cipher: Cipher) => void);

/** Where an encrypted text of a profile belongs, so it fits nowhere else. */
export const profilePlace = (
  agentId: string,
  version: number,
  column: 'personality' | 'responsibilities',
) => ['agent_profiles', agentId, String(version), column];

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
];
