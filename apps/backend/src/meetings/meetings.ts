import {
  turnsFor,
  type AgentProfile,
  type Meeting,
  type MeetingChange,
  type MeetingContent,
  type MeetingDetails,
  type MeetingEvent,
  type MeetingList,
  type MeetingProblem,
  type NewMeeting,
  type NewTask,
  type ProposalRequest,
  type ProposalResult,
  type Task,
} from '@office/shared';
import { randomUUID } from 'node:crypto';
import type { Roster } from '../agents/roster.ts';
import type { Ai, AiJob, AiResult } from '../ai/ai.ts';
import { AiError } from '../ai/provider.ts';
import type { Live } from '../live/live.ts';
import type { Memories } from '../memories/memories.ts';
import { createDelegation } from '../missions/delegation.ts';
import { shareable } from '../missions/messages.ts';
import { DELEGATION_RULES } from '../missions/rules.ts';
import type { Gateway } from '../security/gateway.ts';
import { looksLikeSecret } from '../security/secrets.ts';
import type { Storage } from '../storage/database.ts';
import type { UsedMemory } from '../tasks/taskStore.ts';
import type { TaskRefusal } from '../tasks/tasks.ts';
import {
  createMeetingStore,
  nextStep,
  type Execution,
  type Step,
} from './meetingStore.ts';
import {
  contributionText,
  minutesMessages,
  minutesSchema,
  proposalMessages,
  proposalSchema,
  spokenIn,
  turnMessages,
} from './prompts.ts';
import { readMinutes, readProposal } from './readAnswer.ts';
import { MEETING_RULES, type MeetingRules } from './rules.ts';

/** It must not go on now. The CEO decides what happens with it. */
class Blocked extends Error {
  readonly problem: MeetingProblem;
  constructor(problem: MeetingProblem) {
    super(problem);
    this.problem = problem;
  }
}

interface MeetingsOptions {
  storage: Storage;
  ai: Pick<Ai, 'generate' | 'queue' | 'onQueueChange'>;
  roster: Pick<Roster, 'find' | 'all'>;
  /** Decides whom an employee may propose, and who may get a task. */
  gateway: Gateway;
  rules?: MeetingRules;
  live: Pick<Live, 'publish' | 'add'>;
  /** What the employees remember. Nothing without it. */
  memories?: Pick<Memories, 'recallShared' | 'mayUseAll'> | undefined;
  tasks: {
    find: (id: string) => Task | undefined;
    /** All or none, together with `record` in one transaction. */
    addAll: (
      tasks: readonly NewTask[],
      createdBy: string,
      record: () => void,
    ) => readonly Task[] | TaskRefusal;
  };
  isPaused: () => boolean;
  now?: (() => number) | undefined;
  onProblem?: ((problem: string) => void) | undefined;
}

/** What was given to the AI for one meeting. */
interface Active {
  controller: AbortController;
  /** Missing while it only waits for its turn. */
  execution?: Execution;
  /** It could not be started, so trying again at once is no use. */
  refused?: boolean;
}

export type MeetingRefusal =
  | 'not_found'
  | 'outdated'
  | 'office_paused'
  | 'contains_secret'
  | 'too_many_meetings'
  /** The CEO ends or stops that one first. */
  | 'meeting_running'
  /** Somebody can't take part, or a limit or a permission is against it. */
  | 'not_available'
  | Extract<TaskRefusal, 'too_many_tasks'>;

const MEDIUM = { priority: 'medium', dueAt: null, start: false } as const;

/**
 * Meetings of the employees. Only the CEO starts one, also if an employee has
 * proposed it. Ordinary code decides who speaks and when it ends. Whatever is
 * said is only text: it reaches no tool, and an action item becomes a task
 * only when the CEO chooses it.
 */
export function createMeetings({
  storage,
  ai,
  roster,
  gateway,
  rules = MEETING_RULES,
  live,
  memories,
  tasks,
  isPaused,
  now = Date.now,
  onProblem = () => {},
}: MeetingsOptions) {
  const store = createMeetingStore(storage, { now, onProblem });
  const delegation = createDelegation({
    roster,
    gateway,
    rules: DELEGATION_RULES,
  });
  const active = new Map<string, Active>();
  /** Employees who are asked whether a meeting would help, by its later ID. */
  const proposing = new Map<string, AbortController>();
  /** These could not be saved, so they don't try again by themselves. */
  const stuck = new Set<string>();
  /** Nothing runs before `start`, and nothing is saved after `stop`. */
  let open = false;
  let planned = false;

  /** A draft shows what would happen if it started now. */
  const shown = (meeting: Meeting): Meeting =>
    meeting.state === 'draft'
      ? { ...meeting, turns: turnsFor(meeting.participants.length, rules) }
      : meeting;

  const report = (
    meeting: Meeting,
    event?: MeetingEvent,
    {
      agentId = meeting.participants[0] ?? '',
      problem,
    }: { agentId?: string; problem?: MeetingProblem } = {},
  ): Meeting => {
    live.publish({ type: 'meeting', meeting: shown(meeting) });
    if (event) {
      const { id: meetingId } = meeting;
      live.add({ agentId, meetingId, event, ...(problem && { problem }) });
    }
    return shown(meeting);
  };

  const withdraw = (id: string) => {
    active.get(id)?.controller.abort();
    proposing.get(id)?.abort();
  };

  /** Never throws, so that a full disk can't end the backend. */
  function fail(id: string, problem: MeetingProblem, agentId: string): void {
    try {
      const meeting = store.fail(id, problem);
      if (meeting) report(meeting, 'meeting-blocked', { problem, agentId });
    } catch {
      stuck.add(id);
      onProblem('The end of a contribution could not be saved');
    }
  }

  const everyone = ({ participants }: Pick<Meeting, 'participants'>) =>
    participants.flatMap((id) => roster.find(id) ?? []);

  /** The limits of today, and only people who work here. */
  const isPossible = ({ participants, agenda }: MeetingContent) =>
    participants.length >= rules.fewestParticipants &&
    participants.length <= rules.mostParticipants &&
    new Set(participants).size === participants.length &&
    agenda.length > 0 &&
    agenda.length <= rules.mostAgendaPoints &&
    everyone({ participants }).length === participants.length;

  const wordsOf = ({ title, purpose, agenda }: MeetingContent) =>
    [title, purpose, ...agenda].join('\n');

  /**
   * Whether the CEO has written it. Words of a model can hold what not every
   * participant may know, and meetings and tasks must not follow each other
   * without end.
   */
  const isOwn = ({ part, meetingId }: Task) => !part && !meetingId;

  /** Why the CEO's words can't be used, if there is a reason. */
  function refusalOf(content: MeetingContent): MeetingRefusal | undefined {
    if (!isPossible(content)) return 'not_available';
    if (content.taskId !== null) {
      const task = tasks.find(content.taskId);
      if (!task) return 'not_found';
      if (!isOwn(task)) return 'not_available';
    }
    // Several employees read them.
    return looksLikeSecret(wordsOf(content)) ? 'contains_secret' : undefined;
  }

  /**
   * Whoever gets the texts must still work here, and be allowed to know every
   * memory that has gone into them.
   */
  function check(
    meeting: Meeting,
    agentId: string,
    recalled: readonly UsedMemory[] = [],
  ): AgentProfile {
    const employee = roster.find(agentId);
    if (!employee) throw new Blocked('not_allowed');
    const ids = [
      ...store.usedMemories(meeting.id),
      ...recalled.map(({ id }) => id),
    ];
    if (ids.length > 0 && !memories?.mayUseAll(agentId, ids)) {
      throw new Blocked('memory_revoked');
    }
    return employee;
  }

  /** Only its title and description, as the CEO sees them. */
  function taskText({ taskId }: Meeting, language: 'en' | 'pt') {
    const task = taskId === null ? undefined : tasks.find(taskId);
    if (!task) return undefined;
    const text = [task.title, task.description].filter(Boolean).join('\n');
    const shared = shareable(text, rules.longestTask, language);
    if (!shared) throw new Blocked('not_shared');
    return shared.text;
  }

  type Asked = Pick<AiJob, 'messages' | 'schema'> & {
    memories: readonly UsedMemory[];
    /** Makes something of the answer, for the attempt that is running. */
    take: (execution: Execution, answer: AiResult) => void;
  };

  function prepare(meeting: Meeting, step: Step): Asked {
    let said;
    try {
      said = store.contributions(meeting.id);
    } catch {
      onProblem("A contribution can't be read, so its meeting waits");
      throw new Blocked('unreadable');
    }
    const participants = everyone(meeting);
    const language = spokenIn(wordsOf(meeting), store.languageOf(meeting.id));
    const discussion = { meeting, participants, said, language };
    if (step.kind === 'minutes') {
      const leader = check(meeting, step.agentId);
      return {
        memories: [],
        schema: minutesSchema(discussion, rules),
        messages: minutesMessages({ ...discussion, leader, rules }),
        take: (execution, { text, complete, model, simulated }) => {
          const minutes = complete
            ? readMinutes(text, { participants, said, rules })
            : undefined;
          if (!minutes) {
            fail(
              meeting.id,
              complete ? 'invalid_minutes' : 'cut_off',
              step.agentId,
            );
            return;
          }
          const done = store.complete(execution, minutes, { model, simulated });
          if (done) report(done, 'meeting-completed');
        },
      };
    }
    // Everyone hears it, so only what all of them may know.
    const recalled =
      memories?.recallShared(meeting.participants, wordsOf(meeting)) ?? [];
    const speaker = check(meeting, step.agentId, recalled);
    return {
      memories: recalled.map(({ id, version }) => ({ id, version })),
      messages: turnMessages({
        ...discussion,
        speaker,
        number: step.number,
        turns: meeting.turns,
        task: taskText(meeting, language),
        memories: recalled,
        rules,
      }),
      take: (execution, answer) => {
        const { model, simulated } = answer;
        const { agentId } = step;
        if (!answer.text.trim()) {
          fail(meeting.id, 'failed', agentId);
          return;
        }
        const longest = rules.longestContribution;
        const shared = contributionText(answer, speaker, longest, language);
        if (!shared) {
          fail(meeting.id, 'not_shared', agentId);
          return;
        }
        const spoken = store.speak(execution, { ...shared, model, simulated });
        if (spoken) report(spoken, 'meeting-spoke', { agentId });
      },
    };
  }

  /** Started by the queue at the moment when the model is asked. */
  function begin(id: string, step: Step, asked: Asked, own: Active): void {
    try {
      const meeting = store.find(id);
      // It may have waited for the model, and the permissions have changed.
      if (meeting) check(meeting, step.agentId, asked.memories);
      const execution = store.begin(id, step, asked.memories);
      if (execution) {
        own.execution = execution;
        return;
      }
    } catch (error) {
      fail(
        id,
        error instanceof Blocked ? error.problem : 'failed',
        step.agentId,
      );
    }
    own.refused = true;
    own.controller.abort();
  }

  async function work(meeting: Meeting, step: Step, own: Active) {
    const { id } = meeting;
    const { agentId } = step;
    try {
      const asked = prepare(meeting, step);
      const { messages, schema, take } = asked;
      const answer = await ai.generate({
        agentId,
        meetingId: id,
        messages,
        ...(schema && { schema }),
        maxTokens:
          step.kind === 'minutes'
            ? rules.minutesTokens
            : rules.contributionTokens,
        signal: own.controller.signal,
        onStart: () => {
          begin(id, step, asked, own);
        },
      });
      if (open && own.execution) take(own.execution, answer);
    } catch (error) {
      // Stopped by the CEO, or by the pause. That is saved already.
      if (!open || own.controller.signal.aborted) return;
      const problem =
        error instanceof AiError || error instanceof Blocked
          ? error.problem
          : 'failed';
      if (problem === 'paused') hold();
      // It keeps its place, and is tried when the queue has moved on.
      else if (problem === 'busy' || problem === 'queue_full') {
        own.refused = true;
      } else fail(id, problem, agentId);
    }
  }

  /** The next step of every meeting, if the employee is free. */
  function advance(): void {
    if (!open || isPaused()) return;
    for (const meeting of store.running()) {
      const { id } = meeting;
      if (active.has(id) || stuck.has(id)) continue;
      const step = nextStep(meeting);
      if (ai.queue().some(({ agentId }) => agentId === step.agentId)) continue;
      const own: Active = { controller: new AbortController() };
      active.set(id, own);
      void work(meeting, step, own).finally(() => {
        active.delete(id);
        if (!own.refused) plan();
      });
    }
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
        onProblem('The next step of a meeting could not be read');
      }
    });
  }

  ai.onQueueChange(plan);

  /** Never throws, because nothing may delay the emergency pause. */
  function hold(): void {
    for (const controller of proposing.values()) controller.abort();
    if (!open) return;
    try {
      for (const meeting of store.holdAll('paused')) {
        report(meeting, 'meeting-held');
      }
    } catch {
      onProblem('The meetings could not be saved as paused');
    }
  }

  /** Whoever could take part if this employee proposes a meeting. */
  const colleaguesOf = (agentId: string, taskId: string) =>
    delegation
      .candidates([{ id: taskId, assigneeId: agentId }])
      .filter(({ id }) => id !== agentId && roster.find(id));

  const enough = (colleagues: readonly unknown[]) =>
    colleagues.length >= rules.fewestParticipants - 1;

  const stop = (id: string): Meeting | MeetingRefusal => {
    const stopped = store.stop(id);
    if (typeof stopped === 'string') return stopped;
    withdraw(id);
    return report(stopped, 'meeting-stopped');
  };

  return {
    list: (): MeetingList => {
      const { fewestParticipants, mostParticipants } = rules;
      const { mostTurns, mostAgendaPoints, mostRunning } = rules;
      return {
        meetings: store.list().map(shown),
        limits: {
          fewestParticipants,
          mostParticipants,
          mostTurns,
          mostAgendaPoints,
          mostRunning,
        },
        proposers: roster
          .all()
          .filter(({ id }) => roster.find(id) && enough(colleaguesOf(id, id)))
          .map(({ id }) => id),
      };
    },

    details(id: string): MeetingDetails | undefined {
      const details = store.details(id);
      return details && { ...details, meeting: shown(details.meeting) };
    },

    add(meeting: NewMeeting): Meeting | MeetingRefusal {
      const refusal = refusalOf(meeting);
      if (refusal) return refusal;
      const result = store.add(meeting, rules.mostOpen);
      if (typeof result === 'string') return result;
      return result.added
        ? report(result.meeting, 'meeting-created')
        : shown(result.meeting);
    },

    change(id: string, change: MeetingChange): Meeting | MeetingRefusal {
      const before = store.find(id);
      if (!before) return 'not_found';
      const refusal = refusalOf({ ...before, ...change });
      if (refusal) return refusal;
      const changed = store.change(id, change);
      return typeof changed === 'string' ? changed : report(changed);
    },

    /** For the first time, or on from where it has stopped. */
    begin(id: string, version: number): Meeting | MeetingRefusal {
      if (isPaused()) return 'office_paused';
      const before = store.find(id);
      if (!before) return 'not_found';
      // Later, everyone is checked when it is their turn.
      const refusal = before.state === 'draft' ? refusalOf(before) : undefined;
      if (refusal) return refusal;
      const turns = turnsFor(before.participants.length, rules);
      const started = store.start(id, version, turns, rules.mostRunning);
      if (typeof started === 'string') return started;
      stuck.delete(id);
      plan();
      return report(started, 'meeting-started');
    },

    /** It waits, and can go on later. */
    pauseOne: stop,

    /** No more contributions: the minutes are written now. */
    finish(id: string): Meeting | MeetingRefusal {
      if (isPaused()) return 'office_paused';
      const finishing = store.finish(id, rules.mostRunning);
      if (typeof finishing === 'string') return finishing;
      stuck.delete(id);
      withdraw(id);
      plan();
      return report(finishing);
    },

    cancel(id: string): Meeting | MeetingRefusal {
      const cancelled = store.cancel(id);
      if (typeof cancelled === 'string') return cancelled;
      withdraw(id);
      plan();
      return report(cancelled, 'meeting-cancelled');
    },

    /**
     * Makes drafts of tasks of the action items that the CEO has chosen, all or
     * none. An item that already has its task gets no second one.
     */
    addTasks(
      id: string,
      positions: readonly number[],
    ): MeetingDetails | MeetingRefusal {
      const details = store.details(id);
      if (!details) return 'not_found';
      const { meeting, minutes } = details;
      const chosen =
        minutes?.actions.filter(({ position }) =>
          positions.includes(position),
        ) ?? [];
      if (!minutes || chosen.length !== positions.length) return 'outdated';
      const missing = chosen.filter(({ taskId }) => taskId === undefined);
      if (missing.length === 0) return details;
      const used = store.usedMemories(id);
      for (const { assigneeId, title, description } of missing) {
        // The CEO's choice doesn't replace a missing permission.
        const mayWork = delegation.isAllowed([{ id, assigneeId }], {
          assigneeId,
          title,
          description,
        });
        const mayKnow =
          used.length === 0 || memories?.mayUseAll(assigneeId, used) === true;
        if (!mayWork || !mayKnow || !roster.find(assigneeId)) {
          return 'not_available';
        }
      }
      const language = store.languageOf(id) ?? 'en-GB';
      const added = missing.map(
        ({ position, assigneeId, title, description }) => ({
          position,
          task: {
            ...MEDIUM,
            id: randomUUID(),
            assigneeId,
            title,
            description,
            language,
          },
        }),
      );
      const result = tasks.addAll(
        added.map(({ task }) => task),
        minutes.agentId,
        () => {
          store.recordTasks(
            id,
            added.map(({ position, task }) => ({ position, taskId: task.id })),
          );
        },
      );
      if (typeof result === 'string') {
        return result === 'too_many_tasks' ? result : 'not_available';
      }
      const after = store.details(id);
      if (after) report(after.meeting, 'meeting-tasks-added');
      return after ?? { meeting, contributions: [] };
    },

    /**
     * Asks the employee of a task whether a meeting would help. A proposal is
     * a draft that only the CEO can start. Private memories are never used,
     * because others would read what comes of them.
     */
    async propose({
      id,
      taskId,
      language: usual,
    }: ProposalRequest): Promise<ProposalResult | MeetingRefusal> {
      if (isPaused()) return 'office_paused';
      const known = store.find(id) ?? store.openProposal(taskId);
      if (known) return { meeting: shown(known) };
      const task = tasks.find(taskId);
      const proposer = task && roster.find(task.assigneeId);
      if (!task || !proposer) return 'not_found';
      if (!isOwn(task)) return 'not_available';
      const colleagues = colleaguesOf(proposer.id, taskId);
      if (!enough(colleagues)) return 'not_available';
      if (proposing.has(id)) return 'outdated';
      const text = [task.title, task.description].filter(Boolean).join('\n\n');
      if (looksLikeSecret(text)) return 'contains_secret';
      const language = spokenIn(text, usual);
      const asked = { proposer, colleagues, rules };
      const controller = new AbortController();
      proposing.set(id, controller);
      try {
        const answer = await ai.generate({
          agentId: proposer.id,
          meetingId: id,
          messages: proposalMessages(asked, text, language),
          schema: proposalSchema(asked),
          maxTokens: rules.proposalTokens,
          signal: controller.signal,
        });
        if (!open || controller.signal.aborted) return { problem: 'cancelled' };
        // As it is allowed now, and not as it was when the model was asked.
        const proposal = answer.complete
          ? readProposal(answer.text, {
              ...asked,
              colleagues: colleaguesOf(proposer.id, taskId),
            })
          : undefined;
        if (!proposal) return { problem: 'invalid_proposal' };
        const { useful, reason } = proposal;
        if (!useful) return { reason };
        const { title, purpose, agenda, participants } = proposal;
        const content = { title, purpose, agenda, participants, taskId };
        const result = store.add(
          { ...content, id, language: usual },
          rules.mostOpen,
          { agentId: proposer.id, reason },
        );
        if (typeof result === 'string') return result;
        return { meeting: report(result.meeting, 'meeting-proposed') };
      } catch (error) {
        if (!(error instanceof AiError)) {
          onProblem('A proposal for a meeting could not be saved');
        }
        return {
          problem: error instanceof AiError ? error.problem : 'failed',
        };
      } finally {
        proposing.delete(id);
      }
    },

    /** For a proposal that is being written. */
    stopProposal(id: string): boolean {
      const controller = proposing.get(id);
      controller?.abort();
      return controller !== undefined;
    },
    /** Nobody waits for them any more. Meetings go on, as tasks do. */
    stopProposals() {
      for (const controller of proposing.values()) controller.abort();
    },

    /** Every request to the AI for a meeting. They can go on later. */
    stopAll() {
      for (const controller of proposing.values()) controller.abort();
      for (const { id } of store.running()) stop(id);
    },

    /** For the emergency pause. Resuming starts none of them again. */
    hold,

    /**
     * Whatever ran at the last end waits for the CEO. Only once this is
     * certainly the only backend.
     */
    start() {
      if (open) return;
      try {
        const problem = isPaused() ? 'paused' : 'interrupted';
        const held = store.holdAll(problem);
        open = true;
        for (const meeting of held) {
          report(
            meeting,
            problem === 'paused' ? 'meeting-held' : 'meeting-interrupted',
          );
        }
      } catch {
        // The rest of the office works without them.
        onProblem('The meetings could not be recovered, so none goes on');
      }
    },

    /** What runs now counts as interrupted, and is found by `start`. */
    stop() {
      open = false;
      for (const { controller } of active.values()) controller.abort();
      for (const controller of proposing.values()) controller.abort();
    },
  };
}

export type Meetings = ReturnType<typeof createMeetings>;
