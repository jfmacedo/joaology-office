import type { DatabaseSync } from 'node:sqlite';
import {
  findTeamProblems,
  INITIAL_RESPONSIBILITIES_PT,
  INITIAL_TEAM,
  LONGEST_PERSONALITY,
  PREFERRED_LANGUAGES,
  RESPONSIBILITY_LIMITS,
  type AgentProfile,
  type PermissionView,
  type ProfileChange,
  type ProfileContent,
  type ProfileVersion,
  type Team,
} from '@office/shared';
import { NO_AUDIT, type Recorder } from '../audit/recorder.ts';
import {
  canBecome,
  createGrantStore,
  EXTENDABLE,
  fixedScopes,
  increasesTo,
  mostFor,
  permissionIn,
  readGrants,
  sameGrants,
  type StoredGrants,
} from '../security/grants.ts';
import { INITIAL_POLICY, type Grants } from '../security/policy.ts';
import { looksLikeSecret } from '../security/secrets.ts';
import { line, TOOLS, type ToolName } from '../security/tools.ts';
import type { Cipher } from '../storage/cipher.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { profilePlace } from '../storage/migrations.ts';
import { INSTRUCTIONS } from './instructions.ts';

const isPersonality = line(LONGEST_PERSONALITY);
const isResponsibility = line(RESPONSIBILITY_LIMITS.line);
/** Enough to look back, and never a page without end. */
const MOST_VERSIONS = 50;

/** Each on one line, none twice. Empty if it is written in no such language. */
function readResponsibilities(value: unknown): readonly string[] | undefined {
  const { lines, together } = RESPONSIBILITY_LIMITS;
  if (!Array.isArray(value) || value.length > lines) return undefined;
  const texts = (value as unknown[]).map((one) =>
    typeof one === 'string' ? one.normalize('NFC').trim() : '',
  );
  return texts.every(isResponsibility) &&
    new Set(texts).size === texts.length &&
    texts.join('').length <= together
    ? texts
    : undefined;
}

const findLanguage = (value: unknown) =>
  PREFERRED_LANGUAGES.find((one) => one === value);

/** The checked change, or undefined if anything is wrong or extra. */
export function readProfileChange(value: unknown): ProfileChange | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const { version, personality, preferredLanguage, ...rest } = value as Record<
    string,
    unknown
  >;
  const { responsibilities, responsibilitiesPt, ...others } = rest;
  if (Object.keys(others).length > 0) return undefined;
  if (typeof version !== 'number' || !Number.isSafeInteger(version)) {
    return undefined;
  }
  if (Object.keys(value).length < 2) return undefined;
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
  for (const [name, given] of Object.entries({
    responsibilities,
    responsibilitiesPt,
  })) {
    if (given === undefined) continue;
    const texts = readResponsibilities(given);
    if (!texts) return undefined;
    change[name as 'responsibilities' | 'responsibilitiesPt'] = texts;
  }
  return change;
}

/** Both versions, so that nothing newer is replaced by mistake. */
export interface ProfileRestore {
  version: number;
  from: number;
}

export function readProfileRestore(value: unknown): ProfileRestore | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { version, from, ...others } = value as Record<string, unknown>;
  return Object.keys(others).length === 0 &&
    Number.isSafeInteger(version) &&
    Number.isSafeInteger(from)
    ? { version: Number(version), from: Number(from) }
    : undefined;
}

/** Everything that one employee may ask for from now on. */
export interface PermissionChange {
  /** The version that the CEO has seen. */
  version: number;
  permissions: Grants;
  /** What the CEO has agreed to add. Exactly that, or nothing is changed. */
  confirmed?: readonly string[];
}

/** The checked change, or undefined if anything is wrong or extra. */
export function readPermissionChange(
  value: unknown,
): PermissionChange | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const {
    version,
    permissions,
    confirmed = [],
    ...others
  } = value as Record<string, unknown>;
  const grants = readGrants(permissions);
  return Object.keys(others).length === 0 &&
    typeof version === 'number' &&
    Number.isSafeInteger(version) &&
    version >= 0 &&
    Array.isArray(confirmed) &&
    confirmed.every((one) => typeof one === 'string') &&
    grants
    ? { version, permissions: grants, confirmed }
    : undefined;
}

/** Adds one version of a profile. Its texts are encrypted. */
function createProfileWriter(database: DatabaseSync, cipher: Cipher) {
  const insert = database.prepare(
    `INSERT INTO agent_profiles (agent_id, version, personality,
       responsibilities, responsibilities_pt, preferred_language, teaches,
       restored_from, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  return (
    agentId: string,
    version: number,
    content: ProfileContent & { teaches?: readonly string[] | undefined },
    at: number,
    restoredFrom: number | null = null,
  ) => {
    const { responsibilitiesPt } = content;
    const seal = (column: Parameters<typeof profilePlace>[2], text: string) =>
      cipher.seal(profilePlace(agentId, version, column), text);
    insert.run(
      agentId,
      version,
      seal('personality', content.personality),
      seal('responsibilities', JSON.stringify(content.responsibilities)),
      responsibilitiesPt.length > 0
        ? seal('responsibilities_pt', JSON.stringify(responsibilitiesPt))
        : null,
      content.preferredLanguage,
      JSON.stringify(content.teaches ?? []),
      restoredFrom,
      at,
    );
  };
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
  const addProfile = createProfileWriter(database, cipher);
  const grants = createGrantStore(database, cipher);
  // Only the first start gives permissions by itself. Later the CEO decides.
  const isFirst = !database.prepare('SELECT 1 FROM agents LIMIT 1').get();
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
    addProfile(
      id,
      1,
      {
        personality: INSTRUCTIONS[id]?.personality ?? '',
        responsibilities: employee.responsibilities,
        responsibilitiesPt: INITIAL_RESPONSIBILITIES_PT[id] ?? [],
        preferredLanguage: 'auto',
        teaches: employee.teaches,
      },
      now,
    );
    const initial = isFirst ? INITIAL_POLICY.get(id) : undefined;
    grants.add(id, 1, initial ?? {}, 'initial', now);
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
  const id = readText(row, 'agent_id');
  const open = (column: Parameters<typeof profilePlace>[2]) => {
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
    responsibilities_pt:
      row.responsibilities_pt === null ? '[]' : open('responsibilities_pt'),
  };
}

const contentOf = (profile: ProfileContent): ProfileContent => ({
  personality: profile.personality,
  responsibilities: profile.responsibilities,
  responsibilitiesPt: profile.responsibilitiesPt,
  preferredLanguage: profile.preferredLanguage,
});

function readContent(row: Row): ProfileContent {
  const personality = readText(row, 'personality');
  const preferredLanguage = findLanguage(row.preferred_language);
  if (!isPersonality(personality) || !preferredLanguage) {
    throw new Error('Stored employee data is invalid: profile');
  }
  return {
    personality,
    responsibilities: readList(row, 'responsibilities'),
    responsibilitiesPt: readList(row, 'responsibilities_pt'),
    preferredLanguage,
  };
}

function readProfile(protectedRow: Row, cipher: Cipher): AgentProfile {
  const row = openTexts(protectedRow, cipher);
  const teaches = readList(row, 'teaches');
  return {
    kind: 'agent',
    id: readText(row, 'id'),
    displayName: readText(row, 'display_name'),
    role: readText(row, 'role'),
    departmentId: readText(row, 'department_id'),
    workstationId: readText(row, 'workstation_id'),
    avatarId: readText(row, 'avatar_id'),
    ...readContent(row),
    ...(teaches.length > 0 && { teaches }),
    active: row.active === 1,
    version: Number(row.version),
  };
}

interface RosterOptions {
  now?: () => number;
  audit?: Recorder;
  /** Something stored is not used, and why. */
  onProblem?: (problem: string) => void;
}

/**
 * The seven employees as stored: who they are, how they speak and what they
 * may ask for. Which AI answers for them is only in the AI settings.
 */
export function createRoster(
  { database, cipher }: Storage,
  { now = Date.now, audit = NO_AUDIT, onProblem }: RosterOptions = {},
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
  const grantStore = createGrantStore(database, cipher);
  const addVersion = createProfileWriter(database, cipher);
  const selectVersions = database.prepare(
    `SELECT * FROM agent_profiles WHERE agent_id = ?
     ORDER BY version DESC LIMIT ?`,
  );
  const selectVersion = database.prepare(
    'SELECT * FROM agent_profiles WHERE agent_id = ? AND version = ?',
  );

  const all = () => selectAll.all().map((row) => readProfile(row, cipher));
  const findStored = (agentId: string) => {
    const row = selectOne.get(agentId);
    return row && readProfile(row, cipher);
  };

  const reported = new Set<string>();
  /** Whoever has a set that can't be trusted may do nothing. */
  function storedGrants(agentId: string): StoredGrants {
    const stored = grantStore.read(agentId);
    if (stored.damaged && !reported.has(agentId)) {
      reported.add(agentId);
      audit.record({ type: 'permissions-damaged', agentId });
      onProblem?.(
        `The stored permissions of ${agentId} are missing or were changed from outside, so this employee has none`,
      );
    }
    return stored;
  }

  const permissionListeners = new Set<() => void>();
  const profileListeners = new Set<() => void>();

  /** Saves it as a new version, if anything is different. */
  function renew(
    before: AgentProfile,
    content: Partial<ProfileContent>,
    restoredFrom?: number,
  ): AgentProfile {
    const after = { ...before, ...content };
    if (
      JSON.stringify(contentOf(after)) === JSON.stringify(contentOf(before))
    ) {
      return before;
    }
    after.version = before.version + 1;
    addVersion(before.id, after.version, after, now(), restoredFrom);
    return after;
  }

  /** Tells the pages, once it is saved. */
  function announce<Result extends AgentProfile | string>(
    before: number,
    result: Result,
    restoredFrom?: number,
  ): Result {
    if (typeof result === 'object') {
      const { id: agentId, version } = result;
      if (version !== before) {
        audit.record({
          type: 'profile-changed',
          agentId,
          version,
          ...(restoredFrom !== undefined && { restoredFrom }),
        });
        for (const listener of profileListeners) listener();
      }
    }
    return result;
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
    (sum, { id }) => sum + storedGrants(id).ignored,
    0,
  );
  if (ignored > 0) {
    onProblem?.(
      `${String(ignored)} stored permissions go beyond the limits and are not used`,
    );
  }

  /** What the CEO sees, with everything that could be given or is there. */
  function viewOf(agentId: string): PermissionView {
    const { version, grants, damaged } = storedGrants(agentId);
    const departments = team()
      .departments.filter(({ active }) => active)
      .map(({ id }) => id);
    const choices = (Object.keys(TOOLS) as ToolName[]).flatMap((tool) =>
      [
        ...new Set([
          ...(tool === 'task.create' ? departments : fixedScopes(tool)),
          ...Object.keys(grants[tool] ?? {}),
        ]),
      ].flatMap((scope) => {
        const most = mostFor(tool, scope);
        return most
          ? [
              {
                tool,
                scope,
                permission: permissionIn(grants, tool, scope) ?? null,
                most,
                canAdd: EXTENDABLE.has(tool),
              },
            ]
          : [];
      }),
    );
    return { agentId, version, damaged, choices };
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
    grantsOf: (agentId: string): Grants => storedGrants(agentId).grants,

    permissionsOf: (agentId: string): PermissionView | undefined =>
      findStored(agentId) && viewOf(agentId),

    /**
     * Only for the CEO. Replaces everything that this employee may ask for,
     * and counts at once, also for work that is waiting or running. Refused if
     * it has changed since the CEO has seen it, or goes beyond the limits. More
     * than before needs a confirmation that names exactly what is added. A set
     * that can't be trusted counts as none, so it can be written anew. Without
     * an entry in the audit log, nothing changes.
     */
    setPermissions(
      agentId: string,
      { version, permissions, confirmed = [] }: PermissionChange,
    ):
      | PermissionView
      | 'not_found'
      | 'outdated'
      | 'not_available'
      | 'not_confirmed' {
      const result = inTransaction(database, () => {
        if (!findStored(agentId)) return 'not_found';
        const before = storedGrants(agentId);
        if (before.version !== version) return 'outdated';
        const isDepartment = (id: string) =>
          team().departments.some((one) => one.id === id && one.active);
        if (!canBecome(before.grants, permissions, isDepartment)) {
          return 'not_available';
        }
        const added = increasesTo(before.grants, permissions);
        if (added.toSorted().join() !== [...confirmed].toSorted().join()) {
          return 'not_confirmed';
        }
        if (!before.damaged && sameGrants(before.grants, permissions)) {
          return 'unchanged';
        }
        grantStore.add(agentId, version + 1, permissions, 'ceo', now());
        audit.demand({
          type: 'permissions-changed',
          agentId,
          version: version + 1,
          added: added.length,
          removed: increasesTo(permissions, before.grants).length,
        });
        return 'changed';
      });
      if (result === 'not_available' || result === 'not_confirmed') {
        audit.record({ type: 'permissions-refused', agentId, reason: result });
      }
      if (result !== 'changed' && result !== 'unchanged') return result;
      if (result === 'changed') {
        reported.delete(agentId);
        for (const listener of permissionListeners) listener();
      }
      return viewOf(agentId);
    },

    /** Whose stored permissions can't be trusted, so they may do nothing. */
    damagedPermissions: (): string[] =>
      all()
        .map(({ id }) => id)
        .filter((id) => storedGrants(id).damaged),

    /** Called after every change of a permission, once it is saved. */
    onPermissionsChange(listener: () => void) {
      permissionListeners.add(listener);
      return () => {
        permissionListeners.delete(listener);
      };
    },

    /** Called after every change of a profile, once it is saved. */
    onProfileChange(listener: () => void) {
      profileListeners.add(listener);
      return () => {
        profileListeners.delete(listener);
      };
    },

    /**
     * Keeps the earlier versions. Refused if the profile has changed since
     * the CEO has seen it. The texts are in every request, so a password in
     * them is refused too.
     */
    change(
      agentId: string,
      { version, ...changes }: ProfileChange,
    ):
      | AgentProfile
      | 'not_found'
      | 'outdated'
      | 'contains_secret'
      | 'invalid_request' {
      const result = inTransaction(database, () => {
        const before = findStored(agentId);
        if (!before) return 'not_found';
        if (before.version !== version) return 'outdated';
        const { personality, responsibilities, responsibilitiesPt } = {
          ...before,
          ...changes,
        };
        if (responsibilities.length + responsibilitiesPt.length === 0) {
          return 'invalid_request';
        }
        const texts = [personality, ...responsibilities, ...responsibilitiesPt];
        if (texts.some(looksLikeSecret)) return 'contains_secret';
        return renew(before, changes);
      });
      return announce(version, result);
    },

    /** The newest first. One that can't be read is left out. */
    versionsOf(agentId: string): ProfileVersion[] | undefined {
      if (!findStored(agentId)) return undefined;
      return selectVersions.all(agentId, MOST_VERSIONS).flatMap((row) => {
        try {
          return [
            {
              ...readContent(openTexts(row, cipher)),
              version: Number(row.version),
              createdAt: Number(row.created_at),
              ...(row.restored_from !== null && {
                restoredFrom: Number(row.restored_from),
              }),
            },
          ];
        } catch {
          onProblem?.(`An earlier profile of ${agentId} can't be read`);
          return [];
        }
      });
    },

    /**
     * Brings the content of an earlier version back, as a new version. So
     * nothing is lost, and this can be undone in the same way. Permissions are
     * no part of a profile and never come back with it.
     */
    restore(
      agentId: string,
      { version, from }: ProfileRestore,
    ): AgentProfile | 'not_found' | 'outdated' | 'not_available' {
      const result = inTransaction(database, () => {
        const before = findStored(agentId);
        if (!before) return 'not_found';
        if (before.version !== version) return 'outdated';
        const row = selectVersion.get(agentId, from);
        if (!row || from === version) return 'not_found';
        let content;
        try {
          content = readContent(openTexts(row, cipher));
        } catch {
          return 'not_available';
        }
        return renew(before, content, from);
      });
      return announce(version, result, from);
    },
  };
}

export type Roster = ReturnType<typeof createRoster>;
