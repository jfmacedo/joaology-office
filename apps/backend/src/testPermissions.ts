// Stored permissions and older databases for tests. Synthetic data only.
import { createRoster } from './agents/roster.ts';
import { createGrantStore } from './security/grants.ts';
import { INITIAL_POLICY, type Grants } from './security/policy.ts';
import { inTransaction, type Storage } from './storage/database.ts';

/** Changes what is stored for somebody, without the rules for the CEO. */
export function storeGrants(
  { database, cipher }: Storage,
  agentId: string,
  change: (grants: Grants) => Grants,
): void {
  const store = createGrantStore(database, cipher);
  inTransaction(database, () => {
    const { version, grants } = store.read(agentId);
    store.add(agentId, version + 1, change(grants), 'ceo', 1);
  });
}

/** Takes one scope away. */
export const forbid = (
  storage: Storage,
  agentId: string,
  tool: keyof Grants,
  scope: string,
) => {
  storeGrants(storage, agentId, (grants) => ({
    ...grants,
    [tool]: Object.fromEntries(
      Object.entries(grants[tool] ?? {}).filter(([one]) => one !== scope),
    ),
  }));
};

/** The team in a database before version 16, which had a row for each scope. */
export function createOldRoster(storage: Storage) {
  const { database } = storage;
  // Only for this connection, and gone again below.
  database.exec(`
    CREATE TEMP TABLE permission_sets (agent_id, version, origin, content,
      created_at);
    CREATE TEMP TABLE current_permissions (agent_id PRIMARY KEY, version);
  `);
  try {
    const roster = createRoster(storage);
    const employees = roster.all();
    const add = database.prepare(
      `INSERT INTO agent_permissions (agent_id, tool, scope, permission,
         created_at) VALUES (?, ?, ?, ?, 1)`,
    );
    for (const [id, grants] of INITIAL_POLICY) {
      for (const [tool, scopes] of Object.entries(grants)) {
        for (const [scope, permission] of Object.entries(scopes)) {
          add.run(id, tool, scope, permission);
        }
      }
    }
    return { all: () => employees };
  } finally {
    database.exec(
      'DROP TABLE temp.permission_sets; DROP TABLE temp.current_permissions',
    );
  }
}
