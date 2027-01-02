import {
  combinationOf,
  type AgentProfile,
  type ApprovalEvent,
  type Delegates,
  type LeftOut,
  type NewTask,
  type PlanAcceptance,
  type ReportRequest,
  type Task,
  type TaskChange,
  type TaskDetails,
  type TaskEvent,
} from '@office/shared';
import {
  instructionsFor,
  withReminders,
  type OwnLanguage,
} from '../agents/instructions.ts';
import type { Roster } from '../agents/roster.ts';
import { withFiles, weightOf } from '../files/prompt.ts';
import {
  NO_FILES,
  NONE_APPROVED,
  type Approved,
  type ReadFile,
  type Reading,
} from '../files/reading.ts';
import type { Ai, AiJob, AiResult } from '../ai/ai.ts';
import { AiError, type Origin } from '../ai/provider.ts';
import type { Live } from '../live/live.ts';
import type { Memories, Recalled } from '../memories/memories.ts';
import { withMemories } from '../memories/prompt.ts';
import {
  createDelegation,
  type DelegationRefusal,
} from '../missions/delegation.ts';
import { shareable, withContributions } from '../missions/messages.ts';
import { noteFor, reportRequest, shareRoom } from '../missions/report.ts';
import {
  planMessages,
  planSchema,
  planText,
  readPlan,
} from '../missions/planning.ts';
import { DELEGATION_RULES, type DelegationRules } from '../missions/rules.ts';
import { NO_AUDIT, type Recorder } from '../audit/recorder.ts';
import { isStopReason } from '../audit/events.ts';
import type { Gateway } from '../security/gateway.ts';
import type { Storage } from '../storage/database.ts';
import type { Approvals, Wanted } from '../supervision/approvals.ts';
import {
  createTaskStore,
  filesBehind,
  type Attempt,
  type Given,
  type PartOutcome,
  type TaskStore,
} from './taskStore.ts';

/** The most that the AI allows, for a complete text. */
const RESULT_TOKENS = 1024;
/**
 * An employee only writes a text, which is saved in the office. Tools that
 * act outside must use false, so that a restart never repeats what they did.
 */
const ONLY_WRITES = true;
const NOTHING: Given = { kind: 'text', memories: [], files: [], messages: [] };
/**
 * How much a model can read for a task with files, as `weightOf` counts it.
 * The local one then still has room for its own text.
 */
const LONGEST_WITH_FILES = 6_500;

/** It must not start now. The CEO decides what happens with it. */
class Blocked extends Error {
  readonly problem:
    | 'not_allowed'
    | 'memory_revoked'
    | 'not_shared'
    | 'unreadable'
    | 'dependency'
    | 'file_revoked'
    | 'file_unusable'
    | 'approval_denied'
    | 'approval_ended';
  constructor(problem: Blocked['problem']) {
    super(problem);
    this.problem = problem;
  }
}

interface TasksOptions {
  storage: Storage;
  ai: Pick<Ai, 'generate' | 'queue' | 'onQueueChange'>;
  roster: Pick<Roster, 'find' | 'all'>;
  /** Decides who may give work to whom. */
  gateway: Gateway;
  rules?: DelegationRules;
  live: Pick<Live, 'publish' | 'add'>;
  /** What the employees remember. Nothing without it. */
  memories?:
    | Pick<Memories, 'recall' | 'recallShared' | 'mayUseAll' | 'stillValid'>
    | undefined;
  /** Opens the files that the CEO has attached. None without it. */
  reader?: Reading;
  /** Without them, every file that needs one stays closed. */
  approvals?: Pick<Approvals, 'request' | 'consume' | 'finish'> | undefined;
  audit?: Recorder;
  isPaused: () => boolean;
  now?: (() => number) | undefined;
  onProblem?: ((problem: string) => void) | undefined;
}

/** What was given to the AI. */
interface Active {
  taskId: string;
  controller: AbortController;
  /** What goes into it from colleagues and memories. */
  given: Given;
  /** Files that are opened for it, as they were then. */
  read: readonly ReadFile[];
  /** Memories whose words are in the request. */
  recalled: readonly Recalled[];
  /** Files for which an approval was used, for this attempt only. */
  approved: Approved;
  approvalIds: readonly string[];
  succeeded?: boolean;
  /** Missing while it only waits for its turn. */
  attempt?: Attempt;
  /** It could not be started, so trying again at once is no use. */
  refused?: boolean;
}

export type TaskRefusal =
  | 'not_found'
  | 'outdated'
  | 'office_paused'
  | 'too_many_tasks'
  /** This employee can't divide this task, or not in this way. */
  | 'not_available'
  /** Something that it needs has stopped. */
  | 'dependency_open'
  /** Its final report would have gaps, and the CEO has not agreed to that. */
  | 'needs_approval'
  /** An attached file is not for this employee, or can't be used. */
  | 'no_access'
  | 'file_unusable'
  /** The final report above it is being written or finished. */
  | 'mission_closed';

/**
 * The CEO's tasks. They are saved, and given to the AI one after the other,
 * so that a conversation can come in between. The result is only a text. A plan
 * for the team is checked by the gateway, and becomes tasks only when the CEO
 * accepts it. When its parts are completed, their employee writes one final
 * report of them.
 */
export function createTasks({
  storage,
  ai,
  roster,
  gateway,
  rules = DELEGATION_RULES,
  live,
  memories,
  reader = NO_FILES,
  approvals,
  audit = NO_AUDIT,
  isPaused,
  now = Date.now,
  onProblem = () => {},
}: TasksOptions) {
  const store: TaskStore = createTaskStore(storage, { now, onProblem });
  const delegation = createDelegation({ roster, gateway, rules });
  let active: Active | undefined;
  /** Nothing runs before `start`, and nothing is saved after `stop`. */
  let open = false;
  let planned = false;

  /** For the audit log: what an entry belongs to. */
  const workOf = ({ id: taskId, part }: Pick<Task, 'id' | 'part'>) => ({
    taskId,
    ...(part && { missionId: part.missionId }),
  });

  /** Somebody would give work to whom they may not, or in no valid way. */
  const recordRefusal = (
    task: Task,
    { agentId = task.assigneeId, ...refusal }: DelegationRefusal,
  ) => {
    audit.record({
      type: 'tool-refused',
      agentId,
      ...workOf(task),
      tool: 'task.create',
      ...refusal,
    });
  };

  const report = (task: Task, event?: TaskEvent, problem?: Task['problem']) => {
    live.publish({ type: 'task', task });
    const { id: taskId, assigneeId: agentId } = task;
    if (event)
      live.add({ agentId, taskId, event, ...(problem && { problem }) });
    if (isStopReason(problem)) {
      const work = workOf(task);
      audit.record({
        type: 'work-stopped',
        agentId,
        ...work,
        reason: problem,
      });
    }
    // What waits for this task, or was divided into it, may have changed too.
    for (const { task: other, event } of store.takeTouched()) {
      report(
        other,
        event,
        event === 'task-blocked' ? other.problem : undefined,
      );
    }
  };

  /** Started by the queue at the moment when the model is asked. */
  function begin(own: Active, origin?: Origin): void {
    try {
      // It may have waited for the model, and the permissions have changed.
      const task = store.find(own.taskId);
      const asks = task ? asksOf(task) : [];
      if (task) check(task, own.given, approvedIn(asks));
      // The CEO has changed the words of a memory, so it is asked again.
      if (task && !isCurrent(task, own.recalled)) {
        own.controller.abort();
        return;
      }
      const start = () =>
        store.begin(own.taskId, ONLY_WRITES, own.given, origin);
      let attempt: Attempt | undefined;
      if (approvals && asks.length > 0) {
        const wanted = asks.map(({ wanted: one }) => ({
          ...one,
          // Exactly what was opened for this request.
          version: own.read.find(({ id }) => id === one.fileId)?.version ?? 0,
        }));
        // Used and started together, or neither of it.
        const used = approvals.consume(wanted, () => {
          const started = start();
          if (!started) throw new Error('The task has changed');
          return started;
        });
        if (!used.ok) {
          // It asks again, if that is still possible.
          own.controller.abort();
          return;
        }
        attempt = used.result;
        own.approved = approvedIn(asks);
        own.approvalIds = used.approvalIds;
      } else attempt = start();
      if (attempt) {
        own.attempt = attempt;
        report(attempt.task, 'task-started');
        for (const { id: fileId, version, area } of own.read) {
          audit.record({
            type: 'file-read',
            agentId: attempt.task.assigneeId,
            ...workOf(attempt.task),
            fileId,
            version,
            scope: area,
          });
        }
        return;
      }
    } catch (error) {
      if (error instanceof Blocked) {
        block(own.taskId, error.problem);
        own.controller.abort();
        return;
      }
      onProblem('A task could not be started');
    }
    own.refused = true;
    own.controller.abort();
  }

  /** What this task has to ask the CEO for before each attempt. */
  function asksOf(task: Task): { wanted: Wanted; print: string }[] {
    const { id: taskId, assigneeId: agentId, files = [] } = task;
    if (!approvals || files.length === 0) return [];
    return reader
      .toApprove({ agentId, workId: taskId }, files)
      .map(({ print, ...one }) => ({
        wanted: { caller: { agentId, taskId }, ...one },
        print,
      }));
  }

  /** As if all of them were approved. Only `consume` decides whether they are. */
  const approvedIn = (asks: ReturnType<typeof asksOf>): Approved =>
    new Map(asks.map(({ wanted, print }) => [wanted.fileId ?? '', print]));

  /** Whether an approval is all that it needs, so that it makes sense to ask. */
  function canAsk(task: Task, asks: ReturnType<typeof asksOf>): boolean {
    const files = (task.files ?? []).map((id) => ({ id, version: 0 }));
    try {
      check(task, { ...NOTHING, files }, approvedIn(asks));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Lets tasks ask for what they need, before it is their turn. Nothing of a
   * protected file goes to a model here. Returns those that can't start yet.
   */
  function prepare(): Set<string> {
    const waiting = new Set<string>();
    if (!approvals) return waiting;
    for (const task of store.toPrepare()) {
      const { id } = task;
      try {
        const asks = asksOf(task);
        // What can't be asked for stops when it is its turn, with the reason.
        const answer =
          asks.length > 0 && canAsk(task, asks)
            ? approvals.request(asks.map(({ wanted }) => wanted))
            : 'approved';
        if (answer === 'refused') {
          withdraw(id);
          block(id, 'file_revoked');
          continue;
        }
        if (answer !== 'approved') {
          waiting.add(id);
          withdraw(id);
        }
        if (answer === 'too_many') continue;
        const waits = answer === 'waiting';
        const moved =
          waits !== (task.state === 'awaiting_approval') &&
          store.setWaiting(id, waits);
        if (moved) report(moved);
      } catch {
        waiting.add(id);
        withdraw(id);
        onProblem('A task could not ask for an approval, so it waits');
      }
    }
    return waiting;
  }

  /** Says in the history of the approvals how the attempt has ended. */
  function endApprovals({ approvalIds, succeeded }: Active): void {
    // At the next start they count as unknown.
    if (!open) return;
    for (const id of approvalIds) {
      try {
        approvals?.finish(id, succeeded ? 'succeeded' : 'failed');
      } catch {
        onProblem('The end of an approved task could not be recorded');
      }
    }
  }

  /** Nobody but the CEO starts it again. */
  function block(id: string, problem: Blocked['problem']) {
    const task = store.block(id, problem);
    if (task) report(task, 'task-blocked', problem);
  }

  function fail(attempt: Attempt, outcome: Parameters<TaskStore['finish']>[2]) {
    const task = store.finish(attempt, 'failed', outcome);
    if (task) report(task, 'task-failed', task.problem);
  }

  /** The task and everything above it, up to the one of the CEO. */
  function lineOf(task: Task, mission = store.mission(task)): Task[] {
    const line = [task];
    for (let at = task; at.part;) {
      const { parentId } = at.part;
      const parent = mission.find(({ id }) => id === parentId);
      // Without the whole line, nobody can say what is allowed.
      if (!parent || line.includes(parent)) throw new AiError('failed');
      line.push(parent);
      at = parent;
    }
    return line;
  }

  /** Whether everyone above may work with everyone behind a text. */
  const canReach = (line: readonly Task[], authors: readonly string[]) =>
    authors.every((agentId) => delegation.canGive(line, agentId));

  const roomIn = (mission: readonly Task[]) =>
    rules.mostParts - mission.filter(({ part }) => part).length;

  /** Whether this employee could divide this task now. */
  function canCoordinate(task: Task): boolean {
    const mission = store.mission(task);
    return (
      roomIn(mission) > 0 &&
      // The words of a colleague must never lead to a plan.
      !store.needsOthers(task.id) &&
      // Nor may those of a file.
      !task.files?.length &&
      delegation.canCoordinate(lineOf(task, mission), task.part?.depth ?? 0)
    );
  }

  const textOf = ({ title, description }: Task) =>
    [title, description].filter(Boolean).join('\n\n');

  /**
   * What is written in a mission is read by the others in it, so only
   * memories count that all of them may use.
   */
  function recall(task: Task, others: readonly string[] = []) {
    const text = textOf(task);
    if (!task.part && !task.coordinate) {
      return memories?.recall(task.assigneeId, text) ?? [];
    }
    const readers = store.mission(task).map(({ assigneeId }) => assigneeId);
    return (
      memories?.recallShared([task.assigneeId, ...readers, ...others], text) ??
      []
    );
  }

  /**
   * A part starts only if everyone above it may still give this work. The
   * employee must still be allowed to see every memory that has gone into it,
   * also through the meeting that a task comes from, and to read every file
   * whose words can be in it. Whoever writes a final
   * report must still be allowed to work with everyone whose text is in it.
   */
  function check(
    task: Task,
    { kind, memories: used, files, messages }: Given,
    approved = NONE_APPROVED,
  ): void {
    if (
      task.part &&
      !delegation.canGive(lineOf(task).slice(1), task.assigneeId)
    ) {
      throw new Blocked('not_allowed');
    }
    if (messages.length > 0) {
      // A report goes to whoever gave the parts. A result goes between two
      // parts, so those above must reach the other side.
      const line = kind === 'report' ? lineOf(task) : lineOf(task).slice(1);
      if (!messages.every(({ authors }) => canReach(line, authors))) {
        throw new Blocked('not_allowed');
      }
    }
    const ids = used.map(({ id }) => id);
    if (ids.length > 0 && !memories?.mayUseAll(task.assigneeId, ids)) {
      throw new Blocked('memory_revoked');
    }
    if (!mayRead(task, files, approved)) throw new Blocked('file_revoked');
  }

  const mayRead = (
    { id: workId, assigneeId: agentId }: Task,
    files: Given['files'],
    // An approval is only for the one who reads the file itself.
    approved = NONE_APPROVED,
  ) =>
    reader.mayReadAll(
      { agentId, workId },
      files.map(({ id }) => id),
      approved,
    );

  /** Opens what the CEO has attached, as it may be read at this moment. */
  function readFilesOf(
    task: Task,
    others: string,
    language: OwnLanguage,
    approved: Approved,
  ) {
    const { id: workId, assigneeId: agentId, files = [] } = task;
    const result = reader.read(
      { agentId, workId, missionId: task.part?.missionId },
      files,
      language,
      LONGEST_WITH_FILES - weightOf(others),
      approved,
    );
    if (typeof result === 'string') throw new Blocked(result);
    return result;
  }

  /** Why these can't be attached for this employee, if there is a reason. */
  function refusalOf({
    id: workId,
    assigneeId: agentId,
    files = [],
    coordinate,
  }: Pick<Task, 'id' | 'assigneeId' | 'files' | 'coordinate'>):
    TaskRefusal | undefined {
    if (files.length === 0) return undefined;
    if (coordinate) return 'not_available';
    const problem = reader.problemWith({ agentId, workId }, files, {
      canAsk: approvals !== undefined,
    });
    return problem === 'file_revoked' ? 'no_access' : problem;
  }

  /**
   * The results that a part needs, for exactly this employee. Only results of
   * parts that the CEO has linked with it, and only as text.
   */
  function contributionsFor(task: Task, language: OwnLanguage) {
    let found;
    try {
      found = store.contributionsTo(task.id);
    } catch {
      onProblem("A needed result can't be read, so its task waits for the CEO");
      throw new Blocked('unreadable');
    }
    const line = lineOf(task).slice(1);
    // Files of its own need room too.
    const room = rules.longestInput / (task.files?.length ? 2 : 1);
    const longest = Math.floor(room / Math.max(1, found.length));
    return found.map(({ task: source, result, ...others }) => {
      // Those above must still be able to reach the other side as well.
      if (!canReach(line, others.authors)) {
        throw new Blocked('not_allowed');
      }
      const shared = shareable(result, longest, language);
      if (!shared) throw new Blocked('not_shared');
      const name = roster.find(others.agentId)?.displayName ?? others.agentId;
      return { ...others, ...shared, name, title: source.title };
    });
  }

  /** Who could get a part now, and how many there can be. */
  function planningFor(task: Task) {
    const coordinator = roster.find(task.assigneeId);
    if (!coordinator || !canCoordinate(task)) throw new Blocked('not_allowed');
    const mission = store.mission(task);
    return {
      coordinator,
      candidates: delegation.candidates(lineOf(task, mission)),
      room: roomIn(mission),
      limits: rules,
      known: mission
        .filter(({ part }) => part)
        .map(({ assigneeId, title }) => ({ assigneeId, title })),
    };
  }

  const isCurrent = (task: Task, recalled: readonly Recalled[]) =>
    recalled.length === 0 ||
    memories?.stillValid(task.assigneeId, recalled).length === recalled.length;

  /** Why what runs now must not go on, or what it has written not be kept. */
  function revocationOf({
    taskId,
    given,
    approved,
  }: Active): Blocked['problem'] | undefined {
    try {
      const task = store.find(taskId);
      // Deleted or damaged, so nobody can say what is allowed.
      if (!task) return 'not_allowed';
      check(task, given, approved);
      return given.kind === 'plan' && !canCoordinate(task)
        ? 'not_allowed'
        : undefined;
    } catch (error) {
      return error instanceof Blocked ? error.problem : 'not_allowed';
    }
  }

  /** Ends it, and keeps nothing of what it has written. */
  function revoke(attempt: Attempt, problem: Blocked['problem']) {
    const task = store.revoke(attempt, problem);
    if (task) report(task, 'task-blocked', problem);
  }

  type Asked = Pick<AiJob, 'messages' | 'schema'> & {
    given: Given;
    read?: readonly ReadFile[];
    recalled: readonly Recalled[];
  };

  function plannedJob(task: Task): Asked {
    const planning = planningFor(task);
    const others = planning.candidates.map(({ id }) => id);
    const recalled = recall(task, others);
    const given: Given = {
      kind: 'plan',
      memories: [...store.meetingMemories(task), ...recalled],
      files: [],
      messages: [],
    };
    check(task, given);
    return {
      given,
      recalled,
      schema: planSchema(planning),
      messages: planMessages(
        planning,
        textOf(task),
        store.languageOf(task.id) ?? 'en-GB',
        recalled,
      ),
    };
  }

  /** Checks the plan, and keeps it for the CEO. Nothing starts here. */
  function finishPlan(attempt: Attempt, { text, model, simulated }: AiResult) {
    const { task } = attempt;
    const origin = { model, simulated };
    const planning = planningFor(task);
    const plan = readPlan(text, planning, planning.known);
    const line = lineOf(task);
    const refused = plan
      ? plan.parts.flatMap((part) => delegation.refusalOf(line, part) ?? [])[0]
      : { reason: 'invalid_proposal' as const };
    if (!plan || refused) {
      if (refused) recordRefusal(task, refused);
      fail(attempt, { ...origin, problem: 'invalid_plan' });
      return;
    }
    const nameOf = (id: string) => roster.find(id)?.displayName ?? id;
    const planned = store.finishPlan(
      attempt,
      plan,
      rules.autonomyOf(task.assigneeId),
      { ...origin, result: planText(plan, nameOf) },
    );
    if (!planned) return;
    report(planned, plan.parts.length > 0 ? 'task-planned' : 'task-unclear');
  }

  /** The words of a task with reminders, and the language for the answer. */
  function wordsFor(task: Task, employee: AgentProfile) {
    const { preferredLanguage } = employee;
    const language =
      preferredLanguage === 'auto'
        ? store.languageOf(task.id)
        : preferredLanguage;
    return withReminders(
      textOf(task),
      employee,
      language === 'pt-BR' ? 'pt' : 'en',
    );
  }

  /** Why a finished text can't go into the final report of this task. */
  function problemWith(
    task: Task,
    line: readonly Task[],
    {
      authors,
      result,
      memories: used,
      files,
    }: NonNullable<PartOutcome['finished']>,
  ): Blocked['problem'] | undefined {
    if (!canReach(line, authors)) return 'not_allowed';
    if (result === undefined) return 'unreadable';
    const ids = used.map(({ id }) => id);
    if (ids.length > 0 && !memories?.mayUseAll(task.assigneeId, ids)) {
      return 'memory_revoked';
    }
    if (!mayRead(task, files)) return 'file_revoked';
    return shareable(result, result.length, 'en') ? undefined : 'not_shared';
  }

  /** Finished parts whose texts can't be used now, for the CEO to see. */
  const leftOutOf = (task: Task): LeftOut[] => {
    const line = lineOf(task);
    return store.outcomesOf(task.id).flatMap(({ task: part, finished }) => {
      const problem = finished && problemWith(task, line, finished);
      return problem ? [{ taskId: part.id, problem }] : [];
    });
  };

  /**
   * Asks for one final report of the finished parts. If anything is missing or
   * can't be used, only the approval of the CEO lets it start, and the backend
   * writes the gaps down itself.
   */
  function reportJob(task: Task): Asked & { note: string } {
    const employee = roster.find(task.assigneeId);
    if (!employee) throw new AiError('failed');
    const { usual } = wordsFor(task, employee);
    const line = lineOf(task);
    const nameOf = (id: string) => roster.find(id)?.displayName ?? id;
    const parts = store.outcomesOf(task.id).map(({ task: part, finished }) => {
      const problem = finished
        ? problemWith(task, line, finished)
        : part.problem;
      const agentId = finished?.agentId ?? part.assigneeId;
      return {
        // The words of a title can come from the same source as a text that
        // may not be used, so they stay out as well.
        title: finished && problem ? undefined : part.title,
        name: nameOf(agentId),
        state: part.state,
        source: finished && !problem ? finished : undefined,
        record: {
          taskId: part.id,
          agentId,
          state: part.state,
          ...(part.partial && { partial: true }),
          ...(problem && { problem }),
          ...(finished && !problem && { sourceId: finished.executionId }),
        },
      };
    });
    const missing = parts.filter(({ source }) => !source);
    const incomplete = parts.filter(
      ({ source, record }) => source && record.partial,
    );
    const isPartial = missing.length + incomplete.length > 0;
    const used = parts.flatMap(({ source, name, title }) =>
      source
        ? [{ ...source, name, title: title ?? '', result: source.result ?? '' }]
        : [],
    );
    const without = store.approvedWithout(task.id);
    // Something that the CEO has not seen, such as a permission that is gone.
    const unseen = missing.find(
      ({ state, record }) =>
        state === 'completed' &&
        (used.length === 0 || !without?.includes(record.taskId)),
    );
    if (unseen || used.length === 0 || (isPartial && !without)) {
      const why = unseen?.record.problem as Blocked['problem'] | undefined;
      throw new Blocked(why ?? 'dependency');
    }

    const recalled = recall(task);
    const asked = withMemories(textOf(task), recalled, usual);
    const room = rules.longestReportInput - asked.length;
    const shares = shareRoom(
      used.map(({ result }) => result.length),
      room,
    );
    const contributions = used.map(({ result, ...others }, index) => {
      const shared = shareable(result, shares[index] ?? 0, usual);
      if (!shared) throw new Blocked('not_shared');
      return { ...others, ...shared };
    });
    const given: Given = {
      kind: 'report',
      memories: [
        ...store.meetingMemories(task),
        ...recalled,
        ...used.flatMap((one) => one.memories),
      ],
      files: filesBehind([], used),
      messages: contributions,
      report: { partial: isPartial, parts: parts.map(({ record }) => record) },
    };
    check(task, given);
    return {
      given,
      recalled,
      note: noteFor(missing, incomplete, usual),
      messages: [
        { role: 'system', content: instructionsFor(employee) },
        {
          role: 'user',
          content: reportRequest(asked, contributions, missing, usual),
        },
      ],
    };
  }

  function jobFor(task: Task): Asked & { note?: string } {
    // Its work is divided, so what is left to do is the final report.
    if (task.plan === 'accepted') return reportJob(task);
    if (task.coordinate) return plannedJob(task);
    const employee = roster.find(task.assigneeId);
    if (!employee) throw new AiError('failed');
    const { content, usual } = wordsFor(task, employee);
    const recalled = recall(task);
    const contributions = task.part ? contributionsFor(task, usual) : [];
    const asked = withContributions(
      withMemories(content, recalled, usual),
      contributions,
      usual,
    );
    // Opened here, but no model gets it before `begin` has used the approvals.
    const approved = approvedIn(asksOf(task));
    const files = readFilesOf(task, asked, usual, approved);
    const given: Given = {
      kind: 'text',
      // Also what the others were given, for whoever needs this result.
      memories: [
        ...store.meetingMemories(task),
        ...recalled,
        ...contributions.flatMap((one) => one.memories),
      ],
      files: filesBehind(files, contributions),
      messages: contributions,
    };
    check(task, given, approved);
    return {
      given,
      read: files,
      recalled,
      messages: [
        { role: 'system', content: instructionsFor(employee) },
        { role: 'user', content: withFiles(asked, files, usual) },
      ],
    };
  }

  async function work(task: Task, own: Active): Promise<void> {
    try {
      const { given, read = [], recalled, note, ...asked } = jobFor(task);
      own.given = given;
      own.read = read;
      own.recalled = recalled;
      const answer = await ai.generate({
        agentId: task.assigneeId,
        taskId: task.id,
        activity: given.kind === 'text' ? 'task' : given.kind,
        taskModel: task.model,
        ...asked,
        maxTokens: RESULT_TOKENS,
        signal: own.controller.signal,
        holdsFiles: () => given.files.length > 0,
        onStart: (origin) => {
          begin(own, origin);
          return undefined;
        },
      });
      const { text, complete, model, simulated } = answer;
      const { attempt } = own;
      if (!open || !attempt) return;
      // Permissions of this moment count, and not those of the start.
      const revoked = revocationOf(own);
      if (revoked) {
        revoke(attempt, revoked);
        return;
      }
      const written = text.trim();
      const result = written && note ? `${note}\n\n${written}` : written;
      const outcome = { result, model, simulated };
      if (!result) fail(attempt, { problem: 'failed', model, simulated });
      else if (!complete) fail(attempt, { ...outcome, problem: 'cut_off' });
      else if (attempt.kind === 'plan') finishPlan(attempt, answer);
      else {
        const done = store.finish(attempt, 'completed', outcome);
        if (done) {
          own.succeeded = true;
          report(
            done,
            done.partial ? 'task-completed-partly' : 'task-completed',
          );
        }
      }
    } catch (error) {
      // Cancelled by the CEO, or changed while it waited. That is saved.
      if (!open || own.controller.signal.aborted) return;
      if (error instanceof Blocked && !own.attempt) {
        block(task.id, error.problem);
        return;
      }
      const problem =
        error instanceof AiError || error instanceof Blocked
          ? error.problem
          : 'failed';
      if (problem === 'paused') {
        hold();
        return;
      }
      if (!own.attempt) {
        // It keeps its place, and is tried when the queue has moved on.
        if (problem === 'busy' || problem === 'queue_full') {
          own.refused = true;
          return;
        }
        begin(own, error instanceof AiError ? error.origin : undefined);
      }
      if (own.attempt) fail(own.attempt, { problem });
    }
  }

  /** Gives the next task to the AI, if there is one for a free employee. */
  function advance(): void {
    if (!open || isPaused()) return;
    const waiting = prepare();
    if (active) return;
    const task = store.next(
      new Set(ai.queue().map(({ agentId }) => agentId)),
      waiting,
    );
    if (!task) return;
    const own: Active = {
      taskId: task.id,
      controller: new AbortController(),
      given: NOTHING,
      read: [],
      recalled: [],
      approved: NONE_APPROVED,
      approvalIds: [],
    };
    active = own;
    void work(task, own)
      .catch(() => {
        // It counts as interrupted at the next start.
        onProblem('The end of a task could not be saved');
      })
      .finally(() => {
        active = undefined;
        endApprovals(own);
        if (!own.refused) plan();
      });
  }

  /** A moment later, after everything that belongs to the change. */
  function plan(): void {
    if (planned) return;
    planned = true;
    setImmediate(() => {
      planned = false;
      try {
        advance();
      } catch {
        onProblem('The next task could not be read');
      }
    });
  }

  ai.onQueueChange(plan);

  /** Takes it back from the AI, whether it waits there or runs. */
  const withdraw = (taskId: string) => {
    if (active?.taskId === taskId) active.controller.abort();
  };

  /**
   * Never throws, because nothing may delay the emergency pause. Returns how
   * many it has stopped, or undefined if that could not be saved.
   */
  function hold(): number | undefined {
    if (!open) return undefined;
    try {
      const held = store.hold();
      for (const task of held) report(task, 'task-held');
      return held.length;
    } catch {
      onProblem('The tasks could not be saved as paused');
      return undefined;
    }
  }

  function cancel(id: string): Task | TaskRefusal {
    const cancelled = store.cancel(id);
    if (typeof cancelled === 'string') return cancelled;
    for (const task of cancelled) {
      withdraw(task.id);
      report(task, 'task-cancelled');
    }
    plan();
    return cancelled[0] ?? 'not_found';
  }

  return {
    list: () => store.list(),
    page: (before?: string) => store.page(before),
    details(id: string): TaskDetails | undefined {
      const details = store.details(id);
      if (!details || !combinationOf(details.task, details.parts ?? [])) {
        return details;
      }
      const leftOut = leftOutOf(details.task);
      const unfinished = store.unfinished(id);
      return {
        ...details,
        ...(leftOut.length > 0 && { leftOut }),
        ...(unfinished.length > 0 && { unfinished }),
      };
    },

    /** What the CEO has written for a task of this employee. */
    wordsOf(id: string, agentId: string): readonly string[] | undefined {
      const task = store.details(id)?.task;
      // The words of a part or an action item come from a model.
      return task?.assigneeId === agentId && !task.part && !task.meetingId
        ? [task.title, task.description].filter(Boolean)
        : undefined;
    },

    find: (id: string): Task | undefined => store.find(id),

    /** Only for action items that the CEO has chosen. */
    addAll(
      tasks: readonly NewTask[],
      createdBy: string,
      record: () => void,
    ): readonly Task[] | TaskRefusal {
      const added = store.addAll(tasks, createdBy, record);
      if (typeof added === 'string') return added;
      for (const task of added) {
        report(task, task.state === 'queued' ? 'task-queued' : 'task-created');
      }
      plan();
      return added;
    },

    hasQueued: (agentId: string) => open && store.hasQueued(agentId),

    add(task: NewTask): Task | TaskRefusal {
      if (task.start && isPaused()) return 'office_paused';
      if (!roster.find(task.assigneeId)) return 'not_found';
      if (task.coordinate && !delegation.canCoordinate([task], 0)) {
        return 'not_available';
      }
      // Sent twice, it is the same task, whatever has become of its files.
      const refusal = store.find(task.id) ? undefined : refusalOf(task);
      if (refusal) return refusal;
      const result = store.add(task);
      if (typeof result === 'string') return result;
      if (result.added) {
        report(result.task, task.start ? 'task-queued' : 'task-created');
        plan();
      }
      return result.task;
    },

    change(id: string, change: TaskChange): Task | TaskRefusal {
      if (change.assigneeId !== undefined && !roster.find(change.assigneeId)) {
        return 'not_found';
      }
      const before = store.find(id);
      const { assigneeId, coordinate } = { ...before, ...change };
      // Only if this is what changes, so that the rest can still be edited.
      const isNew =
        change.coordinate === true || change.assigneeId !== undefined;
      if (
        before &&
        assigneeId &&
        coordinate &&
        isNew &&
        !canCoordinate({ ...before, assigneeId })
      ) {
        return 'not_available';
      }
      if (
        before?.part &&
        change.assigneeId !== undefined &&
        !delegation.canGive(lineOf(before).slice(1), change.assigneeId)
      ) {
        return 'not_available';
      }
      // What is already attached can stay, and is checked when it is read.
      const isForFiles =
        change.files !== undefined ||
        change.assigneeId !== undefined ||
        change.coordinate === true;
      const refusal =
        before && isForFiles ? refusalOf({ ...before, ...change }) : undefined;
      if (refusal) return refusal;
      const task = store.change(id, change);
      if (typeof task === 'string') return task;
      // The AI may still hold the earlier text.
      withdraw(id);
      report(task);
      plan();
      return task;
    },

    enqueue(id: string, version: number): Task | TaskRefusal {
      if (isPaused()) return 'office_paused';
      const known = store.find(id);
      if (known?.coordinate && !canCoordinate(known)) return 'not_available';
      const task = store.enqueue(id, version);
      if (typeof task === 'string') return task;
      // It may have to wait for another part first.
      report(task, task.state === 'queued' ? 'task-queued' : undefined);
      plan();
      return task;
    },

    /**
     * Only for the CEO. Combines the results of a divided task, also when
     * something is missing, if the CEO has agreed to exactly that.
     */
    combine(id: string, request: ReportRequest): Task | TaskRefusal {
      if (isPaused()) return 'office_paused';
      const known = store.find(id);
      if (!known) return 'not_found';
      // The approval is for exactly what was shown.
      const left = leftOutOf(known).map(({ taskId }) => taskId);
      if (
        left.length !== request.without.length ||
        !left.every((one) => request.without.includes(one))
      ) {
        return 'outdated';
      }
      const result = store.combine(id, request);
      if (typeof result === 'string') return result;
      const { task, partial } = result;
      report(task, partial ? 'task-report-approved' : 'task-report-queued');
      plan();
      return task;
    },

    cancel,

    /**
     * After a permission, a memory or a file was taken away. What only waits is
     * checked when it starts. What runs now ends at once if it could not start
     * like this any more.
     */
    revalidate(): void {
      if (open) plan();
      const own = active;
      if (!open || !own?.attempt) return;
      const problem = revocationOf(own);
      if (!problem) return;
      // First the model, so that a full disk can't keep it writing.
      own.controller.abort();
      try {
        revoke(own.attempt, problem);
      } catch {
        onProblem('A task that had to stop could not be saved');
      }
    },

    /**
     * After something has happened with a request of this task. What the CEO
     * has refused or not answered stops it. Otherwise it is checked again, and
     * asks again if that is still possible.
     */
    followApproval(
      id: string,
      event: ApprovalEvent,
      reason: string | null,
    ): void {
      if (!open) return;
      try {
        const state = store.find(id)?.state;
        if (state === 'queued' || state === 'awaiting_approval') {
          if (event === 'approval-denied') block(id, 'approval_denied');
          else if (event === 'approval-expired' || reason === 'signed_out') {
            block(id, 'approval_ended');
          }
          if (event !== 'approval-requested' && event !== 'approval-approved') {
            withdraw(id);
          }
        }
      } catch {
        // Without an approval it can't start, whatever its state says.
        onProblem('A task could not follow the decision about it');
      }
      plan();
    },

    /** Whom each employee may give parts of a task. */
    delegates: (): Delegates[] => delegation.delegates(),

    /** Only for the CEO. The chosen parts become tasks and go to the queue. */
    acceptPlan(id: string, acceptance: PlanAcceptance): Task | TaskRefusal {
      if (isPaused()) return 'office_paused';
      const result = store.acceptPlan(id, acceptance, (task, parts) => {
        const mission = store.mission(task);
        const line = lineOf(task, mission);
        return (
          parts.length <= roomIn(mission) &&
          (task.part?.depth ?? 0) < rules.mostDepth &&
          parts.every((part) => {
            const refused = delegation.refusalOf(line, part);
            if (refused) recordRefusal(task, refused);
            return !refused;
          })
        );
      });
      if (typeof result === 'string') return result;
      if (result.added) {
        report(result.task, 'task-plan-accepted');
        for (const part of result.parts) report(part, 'task-delegated');
        plan();
      }
      return result.task;
    },

    rejectPlan(id: string, planId: string): Task | TaskRefusal {
      const result = store.rejectPlan(id, planId);
      if (typeof result === 'string') return result;
      if (result.changed) report(result.task, 'task-plan-rejected');
      return result.task;
    },

    /** Everything that runs or waits for the AI, but no drafts. */
    cancelAll() {
      for (const { id, state } of store.list()) {
        if (
          state === 'running' ||
          state === 'queued' ||
          state === 'awaiting_approval'
        ) {
          cancel(id);
        }
      }
    },

    /** For the emergency pause. Resuming starts none of them again. */
    hold,

    /**
     * Puts right what the last end has left, and then goes on. Only once this
     * is certainly the only backend, or a second one would repeat the tasks
     * of the first. Returns how many wait because of a pause, or undefined if
     * they could not be read.
     */
    start(): number | undefined {
      if (open) return 0;
      try {
        const recovered = store.recover(isPaused());
        open = true;
        for (const { task, event } of recovered) report(task, event);
        plan();
        return recovered.filter(({ event }) => event === 'task-held').length;
      } catch {
        // The rest of the office works without them.
        onProblem('They could not be recovered, so none is started');
        return undefined;
      }
    },

    /** Tasks that run now count as interrupted, and are found by `start`. */
    stop() {
      open = false;
      active?.controller.abort();
    },
  };
}

export type Tasks = ReturnType<typeof createTasks>;
