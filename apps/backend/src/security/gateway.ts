import { createHash } from 'node:crypto';
import { INITIAL_TEAM, type Team } from '@office/shared';
import { INITIAL_POLICY, type Policy } from './policy.ts';
import {
  FORBIDDEN_TOOLS,
  isToolName,
  readParameters,
  TOOLS,
  type Tool,
  type ToolName,
} from './tools.ts';

/** Who is really asking. Set by the backend, never read from model output. */
export interface Caller {
  agentId: string;
  /** What it is for. Files are also read for a conversation. */
  taskId: string;
}

/** Checked and frozen. Tools must use this, never the original text. */
export interface Operation extends Caller {
  tool: ToolName;
  scope: string;
  parameters: Readonly<Record<string, string>>;
}

export type DenialReason =
  | 'invalid_proposal'
  | 'forbidden_tool'
  | 'unknown_tool'
  | 'unknown_agent'
  | 'no_task'
  | 'invalid_parameters'
  | 'tool_not_granted'
  | 'out_of_scope'
  | 'tool_disabled';

export type Decision =
  | { outcome: 'allowed'; operation: Operation }
  | {
      outcome: 'approval_required';
      operation: Operation;
      /** Changes with every detail, so an approval fits only this. */
      digest: string;
    }
  | { outcome: 'denied'; reason: DenialReason };

const LONGEST_PROPOSAL = 100_000;

/**
 * Tools that exist and are safe to use. All others are refused, whatever the
 * policy says. Each is added with its own checkpoint. `task.create` only
 * suggests a part of a task: it is saved when the CEO accepts the plan. With
 * `file.read`, the backend asks for the files that the CEO has attached. The
 * text of a model never gets there.
 */
export const ENABLED_TOOLS: ReadonlySet<ToolName> = new Set([
  'task.create',
  'file.read',
]);

export interface GatewayOptions {
  /** Asked for every decision, so that new employees count too. */
  team?: () => Pick<Team, 'employees'>;
  /** Asked for every decision, so a change counts at once. */
  policy?: Pick<Policy, 'get'>;
  enabledTools?: ReadonlySet<ToolName>;
}

/** Only an object with exactly a tool and parameters. */
function readProposal(
  text: string,
): { tool: string; parameters: unknown } | undefined {
  if (text.length > LONGEST_PROPOSAL) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null) return undefined;
  const keys = Object.keys(value).toSorted();
  if (keys.join() !== 'parameters,tool') return undefined;
  const { tool, parameters } = value as Record<string, unknown>;
  return typeof tool === 'string' ? { tool, parameters } : undefined;
}

function digestOf(operation: Operation): string {
  const { agentId, taskId, tool, scope, parameters } = operation;
  const exact = [agentId, taskId, tool, scope, Object.entries(parameters)];
  return createHash('sha256').update(JSON.stringify(exact)).digest('hex');
}

/**
 * Decides about every tool that an agent asks for. Ordinary code makes the
 * decision. The text of a model is only a request: it cannot say who is
 * asking, claim an approval or add a permission.
 */
export function createGateway({
  team = () => INITIAL_TEAM,
  policy = INITIAL_POLICY,
  enabledTools = ENABLED_TOOLS,
}: GatewayOptions = {}) {
  const deny = (reason: DenialReason): Decision => ({
    outcome: 'denied',
    reason,
  });

  return {
    decide({ agentId, taskId }: Caller, modelText: string): Decision {
      const { employees } = team();
      const active = employees.some(
        (employee) => employee.id === agentId && employee.active,
      );
      if (!active) return deny('unknown_agent');
      if (!taskId) return deny('no_task');

      const proposal = readProposal(modelText);
      if (!proposal) return deny('invalid_proposal');
      const { tool } = proposal;
      if (FORBIDDEN_TOOLS.includes(tool)) return deny('forbidden_tool');
      if (!isToolName(tool)) return deny('unknown_tool');
      const parameters = readParameters(tool, proposal.parameters);
      if (!parameters) return deny('invalid_parameters');

      const grants = policy.get(agentId)?.[tool];
      if (!grants) return deny('tool_not_granted');
      const scope = TOOLS[tool].scope(parameters);
      if (!Object.hasOwn(grants, scope)) return deny('out_of_scope');
      const { fits }: Tool = TOOLS[tool];
      if (fits && !fits(parameters, employees)) return deny('out_of_scope');
      if (!enabledTools.has(tool)) return deny('tool_disabled');

      const operation: Operation = Object.freeze({
        agentId,
        taskId,
        tool,
        scope,
        parameters,
      });
      // Anything but a clear permission needs the CEO.
      return grants[scope] === 'allowed'
        ? { outcome: 'allowed', operation }
        : {
            outcome: 'approval_required',
            operation,
            digest: digestOf(operation),
          };
    },
  };
}

export type Gateway = ReturnType<typeof createGateway>;
