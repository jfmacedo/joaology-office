import { INITIAL_TEAM, type ApiErrorCode } from '@office/shared';
import type { DenialReason } from '../security/gateway.ts';
import { fixedScopes } from '../security/grants.ts';
import { isToolName, TOOLS, type ToolName } from '../security/tools.ts';

/** Why something was refused. Only codes, never the text of an error. */
const REASONS: readonly string[] = [
  'forbidden_tool',
  'invalid_parameters',
  'invalid_proposal',
  'no_task',
  'out_of_scope',
  'tool_disabled',
  'tool_not_granted',
  'unknown_agent',
  'unknown_tool',
  'invalid_password',
  'invalid_setup_code',
  'too_many_attempts',
] satisfies (DenialReason | ApiErrorCode)[];

const SCOPES: ReadonlySet<string> = new Set([
  ...(Object.keys(TOOLS) as ToolName[]).flatMap(fixedScopes),
  ...INITIAL_TEAM.departments.map(({ id }) => id),
]);

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
const isId = (text: string) => UUID.test(text);

/**
 * Everything that an entry can hold. Each one is an ID or a word from a fixed
 * list, so there is no place for a name, a text, a path or a password.
 */
const TEXTS = {
  agentId: (text: string) => /^agent-\d{2,4}$/.test(text) || isId(text),
  taskId: isId,
  conversationId: isId,
  fileId: isId,
  tool: isToolName,
  scope: (text: string) => SCOPES.has(text),
  reason: (text: string) => REASONS.includes(text),
} as const;

/** Too small for a card or telephone number. */
const LARGEST = 1_000_000_000;
const NUMBERS = [
  'version',
  'count',
  'changed',
  'missing',
  'foreign',
  'marker',
] as const;

type TextField = keyof typeof TEXTS;
type NumberField = (typeof NUMBERS)[number];
type Field = TextField | NumberField;

interface Shape {
  needs: readonly Field[];
  may: readonly Field[];
}

/**
 * What can be recorded. The first two are about the log itself. The others set
 * the form for the events of the office, which follow in P19 B.
 */
export const AUDIT_EVENTS = {
  'audit-started': { needs: [], may: [] },
  'audit-damaged': {
    needs: ['changed', 'missing', 'foreign', 'marker'],
    may: [],
  },
  'sign-in-refused': { needs: ['reason'], may: ['count'] },
  'permissions-changed': { needs: ['agentId', 'version'], may: [] },
  'tool-refused': {
    needs: ['agentId', 'reason'],
    may: ['taskId', 'conversationId', 'tool', 'scope', 'count'],
  },
  'file-read': {
    needs: ['agentId', 'fileId', 'version'],
    may: ['taskId', 'conversationId', 'scope'],
  },
} as const satisfies Record<string, Shape>;

type Events = typeof AUDIT_EVENTS;
type Value<One> = One extends NumberField ? number : string;

export type AuditEvent = {
  [Type in keyof Events]: { type: Type } & {
    [One in Events[Type]['needs'][number]]: Value<One>;
  } & { [One in Events[Type]['may'][number]]?: Value<One> };
}[keyof Events];

const isNumberField = (field: Field): field is NumberField =>
  NUMBERS.some((one) => one === field);

function isValue(field: Field, value: unknown): value is string | number {
  if (isNumberField(field)) {
    return (
      Number.isInteger(value) && Number(value) >= 0 && Number(value) <= LARGEST
    );
  }
  return typeof value === 'string' && TEXTS[field](value);
}

/**
 * The checked entry, or undefined if anything is missing, wrong or extra. Used
 * before an entry is saved, and again when it is read.
 */
export function readAuditEvent(given: unknown): AuditEvent | undefined {
  if (typeof given !== 'object' || given === null) return undefined;
  const { type, ...fields } = given as Record<string, unknown>;
  if (typeof type !== 'string' || !Object.hasOwn(AUDIT_EVENTS, type)) {
    return undefined;
  }
  const { needs, may }: Shape = AUDIT_EVENTS[type as keyof Events];
  const allowed = [...needs, ...may];
  const names = Object.keys(fields);
  if (
    !needs.every((name) => names.includes(name)) ||
    !names.every((name) => {
      const field = allowed.find((one) => one === name);
      return field !== undefined && isValue(field, fields[name]);
    })
  ) {
    return undefined;
  }
  return { type, ...fields } as AuditEvent;
}
