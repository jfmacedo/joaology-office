import type { DatabaseSync } from 'node:sqlite';
import { FILE_AREAS, permissionName } from '@office/shared';
import type { Cipher } from '../storage/cipher.ts';
import {
  currentPermissionsPlace,
  permissionsPlace,
  type PermissionOrigin,
} from '../storage/migrations.ts';
import type { Grants, Permission } from './policy.ts';
import { isToolName, type ToolName } from './tools.ts';

type Scopes = Readonly<Record<string, Permission>>;

const PROJECT = { 'project-code': 'allowed' } as const;

/**
 * The most that anybody can ever be given, also by the CEO. It knows tools and
 * areas, and never people, so it counts for every later employee too. The
 * CEO's own files are missing, and so is every tool in `FORBIDDEN_TOOLS`. What
 * acts outside or can't be undone needs the CEO each time.
 */
const LIMITS: Readonly<Record<ToolName, Scopes | 'departments'>> = {
  'task.create': 'departments',
  'file.read': Object.fromEntries(
    FILE_AREAS.filter((area) => area !== 'ceo-private').map((area) => [
      area,
      'allowed' as const,
    ]),
  ),
  'file.delete': { 'own-workspace': 'approval' },
  'code.edit': PROJECT,
  'tests.run': PROJECT,
  'repository.publish': { 'project-code': 'approval' },
  'web.research': { 'public-web': 'allowed' },
  'email.send': { 'external-email': 'approval' },
};

/**
 * What the CEO can give to somebody who doesn't have it. The other tools don't
 * exist yet. Until they do, they can only be taken away.
 */
export const EXTENDABLE: ReadonlySet<ToolName> = new Set([
  'task.create',
  'file.read',
]);

const isScope = (text: string) =>
  text.length <= 40 && /^[a-z\d]+(?:-[a-z\d]+)*$/.test(text);

/** Undefined if nobody can have it. */
export function mostFor(tool: ToolName, scope: string): Permission | undefined {
  const limit = LIMITS[tool];
  if (limit === 'departments') return isScope(scope) ? 'allowed' : undefined;
  return Object.hasOwn(limit, scope) ? limit[scope] : undefined;
}

/** Tools with a fixed list of scopes, for the interface. */
export const fixedScopes = (tool: ToolName): readonly string[] => {
  const limit = LIMITS[tool];
  return limit === 'departments' ? [] : Object.keys(limit);
};

const isWider = (one: Permission, other: Permission | undefined) =>
  other === undefined || (one === 'allowed' && other === 'approval');

export const permissionIn = (
  grants: Grants,
  tool: ToolName,
  scope: string,
): Permission | undefined => {
  const scopes = grants[tool];
  return scopes && Object.hasOwn(scopes, scope) ? scopes[scope] : undefined;
};

/** Every single permission of a set. */
const listed = (grants: Grants) =>
  Object.entries(grants).flatMap(([tool, scopes]) =>
    Object.entries(scopes).map(([scope, permission]) => ({
      tool: tool as ToolName,
      scope,
      permission,
    })),
  );

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The checked set in one fixed order, or undefined if anything is wrong. */
export function readGrants(value: unknown): Grants | undefined {
  if (!isObject(value)) return undefined;
  const grants: Partial<Record<ToolName, Scopes>> = {};
  for (const tool of Object.keys(value).toSorted()) {
    const scopes = value[tool];
    if (!isToolName(tool) || !isObject(scopes)) return undefined;
    const entries = Object.entries(scopes).toSorted(([one], [other]) =>
      one < other ? -1 : 1,
    );
    if (
      !entries.every(
        ([scope, permission]) =>
          isScope(scope) &&
          (permission === 'allowed' || permission === 'approval'),
      )
    ) {
      return undefined;
    }
    if (entries.length > 0) {
      grants[tool] = Object.fromEntries(entries) as Scopes;
    }
  }
  return grants;
}

export const sameGrants = (one: Grants, other: Grants) =>
  JSON.stringify(readGrants(one)) === JSON.stringify(readGrants(other));

/**
 * Whether the CEO can change one set to the other. Less is always possible.
 * More has to stay within the limits, and only for tools that exist.
 */
export const canBecome = (
  before: Grants,
  after: Grants,
  isDepartment: (id: string) => boolean,
): boolean =>
  listed(after).every(({ tool, scope, permission }) => {
    const most = mostFor(tool, scope);
    if (!most || isWider(permission, most)) return false;
    if (!isWider(permission, permissionIn(before, tool, scope))) return true;
    return (
      EXTENDABLE.has(tool) && (tool !== 'task.create' || isDepartment(scope))
    );
  });

/**
 * What somebody could do after a change and not before, by name. The CEO
 * confirms exactly these.
 */
export const increasesTo = (before: Grants, after: Grants): string[] =>
  listed(after)
    .filter(({ tool, scope, permission }) =>
      isWider(permission, permissionIn(before, tool, scope)),
    )
    .map(permissionName);

/** Without what is beyond the limits of today, if they have become stricter. */
function withinLimits(grants: Grants): { grants: Grants; ignored: number } {
  const kept: Partial<Record<ToolName, Record<string, Permission>>> = {};
  let ignored = 0;
  for (const { tool, scope, permission } of listed(grants)) {
    const most = mostFor(tool, scope);
    if (!most || isWider(permission, most)) ignored++;
    if (most) {
      (kept[tool] ??= {})[scope] = isWider(permission, most)
        ? most
        : permission;
    }
  }
  return { grants: kept, ignored };
}

export interface StoredGrants {
  /** Counts the changes. A change must name the one it is based on. */
  version: number;
  /** What counts now. Nothing if the stored set can't be trusted. */
  grants: Grants;
  /** It is missing, was changed from outside, or is an older one. */
  damaged: boolean;
  /** Stored, but beyond the limits, so it doesn't count. */
  ignored: number;
}

/**
 * The permissions in the database. Every change adds a complete set, sealed
 * with the key of the office for one employee and one version. A second sealed
 * entry says which version is the present one, so a set that was changed,
 * swapped or removed from outside is noticed. Whoever it belongs to then has
 * no permissions at all.
 */
export function createGrantStore(database: DatabaseSync, cipher: Cipher) {
  const selectNewest = database.prepare(
    `SELECT version, origin, content FROM permission_sets WHERE agent_id = ?
     ORDER BY version DESC LIMIT 1`,
  );
  const selectCurrent = database.prepare(
    'SELECT version FROM current_permissions WHERE agent_id = ?',
  );
  const insert = database.prepare(
    `INSERT INTO permission_sets (agent_id, version, origin, content,
       created_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const setCurrent = database.prepare(
    `INSERT INTO current_permissions (agent_id, version) VALUES (?, ?)
     ON CONFLICT (agent_id) DO UPDATE SET version = excluded.version`,
  );

  return {
    read(agentId: string): StoredGrants {
      const row = selectNewest.get(agentId);
      const version = Number(row?.version ?? 0);
      try {
        const current = cipher.open(
          currentPermissionsPlace(agentId),
          selectCurrent.get(agentId)?.version,
        );
        if (!row || current !== String(version)) throw new Error('Not current');
        const origin = row.origin as PermissionOrigin;
        const grants = readGrants(
          JSON.parse(
            cipher.open(
              permissionsPlace(agentId, version, origin),
              row.content,
            ),
          ),
        );
        if (!grants) throw new Error('Not a set of permissions');
        return { version, damaged: false, ...withinLimits(grants) };
      } catch {
        return { version, grants: {}, damaged: true, ignored: 0 };
      }
    },

    /** Only inside a transaction, because both entries belong together. */
    add(
      agentId: string,
      version: number,
      grants: Grants,
      origin: PermissionOrigin,
      at: number,
    ): void {
      insert.run(
        agentId,
        version,
        origin,
        cipher.seal(
          permissionsPlace(agentId, version, origin),
          JSON.stringify(readGrants(grants)),
        ),
        at,
      );
      setCurrent.run(
        agentId,
        cipher.seal(currentPermissionsPlace(agentId), String(version)),
      );
    },
  };
}
