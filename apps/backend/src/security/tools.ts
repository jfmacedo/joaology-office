// What agents may ask for. This only describes the tools: none can run yet.
import { isSafePath, LONGEST_PART, type Employee } from '@office/shared';

type Check = (text: string) => boolean;

export interface Tool {
  /** Every parameter is a required text. Others are refused. */
  parameters: Readonly<Record<string, Check>>;
  /** The boundary that a grant must cover. */
  scope: (parameters: Readonly<Record<string, string>>) => string;
  /** Whether the parameters fit the team as it is now. */
  fits?: (
    parameters: Readonly<Record<string, string>>,
    employees: readonly Employee[],
  ) => boolean;
}

/** One line without invisible characters, for names, titles and addresses. */
export const line =
  (longest: number): Check =>
  (text) =>
    text.trim().length > 0 && text.length <= longest && !/\p{C}/u.test(text);

const body =
  (longest: number): Check =>
  (text) =>
    text.length <= longest && !text.includes('\0');

const id: Check = (text) => /^[a-z\d]+(?:-[a-z\d]+)*$/.test(text);

const fixed = (scope: string) => () => scope;

export const TOOLS = {
  'task.create': {
    parameters: {
      departmentId: id,
      assigneeId: id,
      title: line(200),
      description: body(LONGEST_PART),
    },
    scope: ({ departmentId = '' }) => departmentId,
    // Otherwise the permitted department would only be a claim.
    fits: ({ departmentId, assigneeId }, employees) =>
      employees.some(
        (one) =>
          one.id === assigneeId &&
          one.departmentId === departmentId &&
          one.active,
      ),
  },
  'file.read': {
    parameters: { area: id, path: isSafePath },
    scope: ({ area = '' }) => area,
  },
  /** Only in the agent's own workspace, so there is no area to choose. */
  'file.delete': {
    parameters: { path: isSafePath },
    scope: fixed('own-workspace'),
  },
  'code.edit': {
    parameters: { path: isSafePath, content: body(50_000) },
    scope: fixed('project-code'),
  },
  'tests.run': {
    parameters: { suite: id },
    scope: fixed('project-code'),
  },
  'repository.publish': {
    parameters: {
      repository: id,
      commit: (text) => /^[\da-f]{40}$/.test(text),
    },
    scope: fixed('project-code'),
  },
  'web.research': {
    parameters: { query: line(300) },
    scope: fixed('public-web'),
  },
  'email.send': {
    parameters: {
      to: (text) => /^[^\s@,;<>"]{1,64}@[a-z\d.-]{1,190}$/i.test(text),
      subject: line(200),
      body: body(20_000),
    },
    scope: fixed('external-email'),
  },
} as const satisfies Record<string, Tool>;

export type ToolName = keyof typeof TOOLS;

/**
 * Never possible for an agent, even with approval. Only the CEO does these,
 * outside the gateway.
 */
export const FORBIDDEN_TOOLS: readonly string[] = [
  'agent.hire',
  'agent.update',
  'approval.decide',
  'permission.change',
  'secret.read',
  'shell.run',
];

export function isToolName(name: string): name is ToolName {
  return Object.hasOwn(TOOLS, name);
}

/** The checked parameters, or undefined if anything is wrong or extra. */
export function readParameters(
  name: ToolName,
  given: unknown,
): Readonly<Record<string, string>> | undefined {
  if (typeof given !== 'object' || given === null || Array.isArray(given)) {
    return undefined;
  }
  const { parameters }: Tool = TOOLS[name];
  const names = Object.keys(parameters);
  if (Object.keys(given).length !== names.length) return undefined;
  const result: Record<string, string> = {};
  for (const [key, check] of Object.entries(parameters)) {
    if (!Object.hasOwn(given, key)) return undefined;
    const value = (given as Record<string, unknown>)[key];
    if (typeof value !== 'string' || !check(value)) return undefined;
    result[key] = value;
  }
  return Object.freeze(result);
}
