/**
 * Changes to the database, in order. Never edit one that has been released:
 * add another at the end.
 */
export const MIGRATIONS: readonly string[] = [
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
];
