import type { DatabaseSync } from 'node:sqlite';
import {
  findTeamProblems,
  INITIAL_TEAM,
  PREFERRED_LANGUAGES,
  type AgentProfile,
  type PreferredLanguage,
  type Team,
} from '@office/shared';
import {
  INITIAL_POLICY,
  type Grants,
  type Permission,
} from '../security/policy.ts';
import { isToolName, line } from '../security/tools.ts';
import type { Cipher } from '../storage/cipher.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { profilePlace } from '../storage/migrations.ts';
import { INSTRUCTIONS } from './instructions.ts';

const isPersonality = line(200);

/** What the CEO may change. Identity, role and permissions are not in here. */
export interface ProfileChange {
  /** The version that the CEO has seen. */
  version: number;
  personality?: string;
  preferredLanguage?: PreferredLanguage;
}

const findLanguage = (value: unknown) =>
  PREFERRED_LANGUAGES.find((one) => one === value);

/** The checked change, or undefined if anything is wrong or extra. */
export function readProfileChange(value: unknown): ProfileChange | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const { version, personality, preferredLanguage, ...others } =
    value as Record<string, unknown>;
  if (Object.keys(others).length > 0) return undefined;
  if (typeof version !== 'number' || !Number.isSafeInteger(version)) {
    return undefined;
  }
  if (personality === undefined && preferredLanguage === undefined) {
    return undefined;
  }
  const change: ProfileChange = { version };
  if (personality !== undefined) {
    if (typeof personality !== 'string') return undefined;
    const text = personality.normalize('NFC').trim();
    if (!isPersonality(text)) return undefined;
    change.personality = text;
  }
  if (preferredLanguage !== undefined) {
    const language = findLanguage(preferredLanguage);
    if (!language) return undefined;
    change.preferredLanguage = language;
  }
  return change;
}

/** Adds whoever is missing. Never changes anyone who is already stored. */
function addMissing(
  database: DatabaseSync,
  cipher: Cipher,
  team: Team,
  now: number,
): void {
  const addDepartment = database.prepare(
    `INSERT INTO departments (id, name, description, active)
     VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
  );
  const addAgent = database.prepare(
    `INSERT INTO agents (id, display_name, role, department_id,
       workstation_id, avatar_id, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
  );
  const addProfile = database.prepare(
    `INSERT INTO agent_profiles (agent_id, version, personality,
       responsibilities, preferred_language, teaches, created_at)
     VALUES (?, 1, ?, ?, 'auto', ?, ?)`,
  );
  const addPermission = database.prepare(
    `INSERT INTO agent_permissions (agent_id, tool, scope, permission,
       created_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  for (const { id, name, description, active } of team.departments) {
    addDepartment.run(id, name, description, Number(active));
  }
  for (const employee of team.employees) {
    const { id, displayName, role, departmentId, workstationId, avatarId } =
      employee;
    const { changes } = addAgent.run(
      id,
      displayName,
      role,
      departmentId,
      workstationId,
      avatarId,
      Number(employee.active),
      now,
    );
    // Otherwise a permission that was taken away would come back.
    if (Number(changes) === 0) continue;
    addProfile.run(
      id,
      cipher.seal(
        profilePlace(id, 1, 'personality'),
        INSTRUCTIONS[id]?.personality ?? '',
      ),
      cipher.seal(
        profilePlace(id, 1, 'responsibilities'),
        JSON.stringify(employee.responsibilities),
      ),
      JSON.stringify(employee.teaches ?? []),
      now,
    );
    for (const [tool, scopes] of Object.entries(INITIAL_POLICY.get(id) ?? {})) {
      for (const [scope, permission] of Object.entries(scopes)) {
        addPermission.run(id, tool, scope, permission, now);
      }
    }
  }
}

type Row = Record<string, unknown>;

/** The database can be changed by other programs, so nothing is assumed. */
function readText(row: Row, column: string): string {
  const value = row[column];
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Stored employee data is invalid: ${column}`);
  }
  return value;
}

function readList(row: Row, column: string): string[] {
  const value: unknown = JSON.parse(readText(row, column));
  if (
    !Array.isArray(value) ||
    !value.every((one) => typeof one === 'string' && one.trim())
  ) {
    throw new Error(`Stored employee data is invalid: ${column}`);
  }
  return value as string[];
}

/** The same row with its texts readable. */
function openTexts(row: Row, cipher: Cipher): Row {
  const id = readText(row, 'id');
  const open = (column: 'personality' | 'responsibilities') => {
    try {
      const place = profilePlace(id, Number(row.version), column);
      return cipher.open(place, row[column]);
    } catch (error) {
      throw new Error(`Stored employee data is invalid: ${column}`, {
        cause: error,
      });
    }
  };
  return {
    ...row,
    personality: open('personality'),
    responsibilities: open('responsibilities'),
  };
}

function readProfile(protectedRow: Row, cipher: Cipher): AgentProfile {
  const row = openTexts(protectedRow, cipher);
  const personality = readText(row, 'personality');
  const preferredLanguage = findLanguage(row.preferred_language);
  if (!isPersonality(personality) || !preferredLanguage) {
    throw new Error('Stored employee data is invalid: profile');
  }
  const teaches = readList(row, 'teaches');
  return {
    kind: 'agent',
    id: readText(row, 'id'),
    displayName: readText(row, 'display_name'),
    role: readText(row, 'role'),
    departmentId: readText(row, 'department_id'),
    workstationId: readText(row, 'workstation_id'),
    avatarId: readText(row, 'avatar_id'),
    responsibilities: readList(row, 'responsibilities'),
    ...(teaches.length > 0 && { teaches }),
    active: row.active === 1,
    version: Number(row.version),
    personality,
    preferredLanguage,
  };
}

interface RosterOptions {
  now?: () => number;
  /** Something stored is not used, and why. */
  onProblem?: (problem: string) => void;
}

/**
 * The seven employees as stored: who they are, how they speak and what they
 * may ask for. Which AI answers for them is only in the AI settings.
 */
export function createRoster(
  { database, cipher }: Storage,
  { now = Date.now, onProblem }: RosterOptions = {},
) {
  inTransaction(database, () => {
    addMissing(database, cipher, INITIAL_TEAM, now());
  });

  const current = `
    SELECT * FROM agents JOIN agent_profiles ON agent_id = agents.id
    WHERE version = (SELECT max(version) FROM agent_profiles
                     WHERE agent_id = agents.id)`;
  const selectAll = database.prepare(`${current} ORDER BY agents.id`);
  const selectOne = database.prepare(`${current} AND agents.id = ?`);
  const selectDepartments = database.prepare(
    'SELECT * FROM departments ORDER BY rowid',
  );
  const selectPermissions = database.prepare(
    'SELECT tool, scope, permission FROM agent_permissions WHERE agent_id = ?',
  );
  const addVersion = database.prepare(
    `INSERT INTO agent_profiles (agent_id, version, personality,
       responsibilities, preferred_language, teaches, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );

  const all = () => selectAll.all().map((row) => readProfile(row, cipher));
  const findStored = (agentId: string) => {
    const row = selectOne.get(agentId);
    return row && readProfile(row, cipher);
  };

  /**
   * A stored permission counts only within the approved ones in policy.ts. So
   * a changed database can take permissions away, but never add any.
   */
  function readGrants(agentId: string) {
    const approved = INITIAL_POLICY.get(agentId) ?? {};
    const grants: Record<string, Record<string, Permission>> = {};
    let ignored = 0;
    for (const row of selectPermissions.all(agentId)) {
      const tool = readText(row, 'tool');
      const scope = readText(row, 'scope');
      const scopes = isToolName(tool) ? approved[tool] : undefined;
      const most =
        scopes && Object.hasOwn(scopes, scope) ? scopes[scope] : undefined;
      if (!most || (most === 'approval' && row.permission === 'allowed')) {
        ignored++;
      }
      if (!most) continue;
      const permission = row.permission === 'allowed' ? most : 'approval';
      (grants[tool] ??= {})[scope] = permission;
    }
    return { grants: grants as Grants, ignored };
  }

  const team = (): Team => ({
    ceo: INITIAL_TEAM.ceo,
    departments: selectDepartments.all().map((row) => ({
      id: readText(row, 'id'),
      name: readText(row, 'name'),
      description: readText(row, 'description'),
      active: row.active === 1,
    })),
    employees: all(),
  });

  // Better not to start than to work with somebody who isn't right.
  const [problem] = findTeamProblems(team());
  if (problem) throw new Error(`Stored employee data is invalid. ${problem}`);
  const ignored = all().reduce(
    (sum, { id }) => sum + readGrants(id).ignored,
    0,
  );
  if (ignored > 0) {
    onProblem?.(
      `${String(ignored)} stored permissions go beyond the approved ones and are not used`,
    );
  }

  return {
    team,
    all,

    /** Someone who can be talked to. */
    find(agentId: string): AgentProfile | undefined {
      const profile = findStored(agentId);
      return profile?.active && Object.hasOwn(INSTRUCTIONS, agentId)
        ? profile
        : undefined;
    },

    /** What this employee may ask for now. Whatever is missing is denied. */
    grantsOf: (agentId: string): Grants => readGrants(agentId).grants,

    /**
     * Keeps the earlier versions. Refused if the profile has changed since
     * the CEO has seen it.
     */
    change(
      agentId: string,
      { version, ...changes }: ProfileChange,
    ): AgentProfile | 'not_found' | 'outdated' {
      return inTransaction(database, () => {
        const before = findStored(agentId);
        if (!before) return 'not_found';
        if (before.version !== version) return 'outdated';
        const after = { ...before, ...changes, version: version + 1 };
        if (
          after.personality === before.personality &&
          after.preferredLanguage === before.preferredLanguage
        ) {
          return before;
        }
        addVersion.run(
          agentId,
          after.version,
          cipher.seal(
            profilePlace(agentId, after.version, 'personality'),
            after.personality,
          ),
          cipher.seal(
            profilePlace(agentId, after.version, 'responsibilities'),
            JSON.stringify(after.responsibilities),
          ),
          after.preferredLanguage,
          JSON.stringify(after.teaches ?? []),
          now(),
        );
        return after;
      });
    },
  };
}

export type Roster = ReturnType<typeof createRoster>;
