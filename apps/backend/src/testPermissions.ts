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

/** Before version 17, a profile had fewer columns. */
const OLD_PROFILE = `agent_id, version, personality, responsibilities,
  preferred_language, teaches, created_at`;

/**
 * The team in an older database, with the columns and tables of that time.
 * Before version 16 there was a row for each permission.
 */
export function createOldRoster(storage: Storage) {
  const { database } = storage;
  const version = Number(
    database.prepare('PRAGMA user_version').get()?.user_version,
  );
  // Only for this connection, and gone again below.
  const stands = [
    `agent_profiles (${OLD_PROFILE}, responsibilities_pt, restored_from)`,
    ...(version < 16
      ? [
          'permission_sets (agent_id, version, origin, content, created_at)',
          'current_permissions (agent_id PRIMARY KEY, version)',
        ]
      : []),
  ];
  for (const table of stands) database.exec(`CREATE TEMP TABLE ${table}`);
  try {
    const copy = (to: string, from: string) => {
      database.exec(
        `INSERT OR IGNORE INTO ${to}.agent_profiles (${OLD_PROFILE})
         SELECT ${OLD_PROFILE} FROM ${from}.agent_profiles`,
      );
    };
    copy('temp', 'main');
    const roster = createRoster(storage);
    const employees = roster.all();
    copy('main', 'temp');
    if (version >= 16) return { all: () => employees };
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
    for (const table of stands) {
      database.exec(`DROP TABLE temp.${table.split(' ')[0]!}`);
    }
  }
}
