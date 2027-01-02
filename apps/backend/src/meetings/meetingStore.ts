import { randomUUID } from 'node:crypto';
import {
  canAttendMeeting,
  canCancelMeeting,
  canFinishMeeting,
  canStartMeeting,
  INITIAL_TEAM,
  isMeeting,
  isMeetingDetails,
  type CeoMode,
  type ChatLanguage,
  type Contribution,
  type Meeting,
  type MeetingChange,
  type MeetingContent,
  type MeetingDetails,
  type MeetingProblem,
  type MeetingState,
  type Minutes,
  type MeetingLimits,
  type MeetingList,
  type NewMeeting,
  type NewRemark,
  type Remark,
} from '@office/shared';
import type { Origin as AiOrigin } from '../ai/provider.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import {
  meetingPlace,
  meetingTextPlace,
  remarkPlace,
} from '../storage/migrations.ts';
import type { UsedMemory } from '../tasks/taskStore.ts';
import type { MinutesContent } from './readAnswer.ts';

/** Ended meetings on one page. Older ones are on the next. */
const MOST_ENDED = 200;
const ENDED = "('completed', 'cancelled')";

type Row = Record<string, unknown>;

/** What happens next in a meeting. */
export interface Step {
  kind: 'contribution' | 'answer' | 'minutes';
  /** From 1 for each kind, or 0 for the minutes. */
  number: number;
  agentId: string;
}

export interface Execution extends Step {
  id: string;
  meetingId: string;
}

interface Origin {
  model: string;
  simulated: boolean;
  /** Longer texts were shortened for the request. */
  condensed: boolean;
}

/** Who is in the conference room, without a word of the meeting. */
export interface Attendance {
  id: string;
  running: boolean;
  problem: string | null;
  closing: boolean;
  participants: readonly string[];
}

type RemarkLimits = Pick<
  MeetingLimits,
  'mostRemarks' | 'mostAnswers' | 'mostRunning'
>;

interface MeetingStoreOptions {
  now: () => number;
  onProblem: (problem: string) => void;
}

/**
 * In equal rounds, in the order of the CEO. Then the leader writes. Whoever has
 * to answer the CEO comes first. Undefined if only the CEO can go on.
 */
export function nextStep({
  participants,
  spoken,
  turns,
  closing,
  asked: [asked],
}: Pick<Meeting, 'participants' | 'spoken' | 'turns' | 'closing' | 'asked'>):
  Step | undefined {
  const speaker = participants[spoken % participants.length];
  const [leader] = participants;
  if (!speaker || !leader) throw new Error('A meeting without participants');
  if (closing) return { kind: 'minutes', number: 0, agentId: leader };
  if (asked) return { kind: 'answer', ...asked };
  return spoken >= turns
    ? undefined
    : { kind: 'contribution', number: spoken + 1, agentId: speaker };
}

/**
 * The meetings and every request to the AI for them. All changes of state are
 * made here, each in one transaction, so a crash leaves the state before or
 * after it and nothing in between.
 */
export function createMeetingStore(
  { database, cipher }: Storage,
  { now, onProblem }: MeetingStoreOptions,
) {
  const MEETINGS = `SELECT meetings.*,
    (SELECT json_group_array(agent_id) FROM
      (SELECT agent_id FROM meeting_participants
       WHERE meeting_id = meetings.id ORDER BY position)) AS participants,
    (SELECT count(*) FROM meeting_executions WHERE meeting_id = meetings.id
       AND kind = 'contribution' AND status = 'completed') AS spoken,
    (SELECT count(*) FROM meeting_remarks WHERE meeting_id = meetings.id)
      AS remarks,
    (SELECT count(*) FROM meeting_answers WHERE meeting_id = meetings.id
       AND status <> 'skipped') AS answers,
    (SELECT json_group_array(json_object('number', number, 'agentId', agent_id))
     FROM (SELECT number, agent_id FROM meeting_answers
       WHERE meeting_id = meetings.id AND status = 'open' ORDER BY number))
      AS asked
    FROM meetings`;
  const select = {
    one: database.prepare(`${MEETINGS} WHERE id = ?`),
    open: database.prepare(
      `${MEETINGS} WHERE status NOT IN ${ENDED}
       ORDER BY created_at DESC, rowid DESC`,
    ),
    ended: database.prepare(
      `${MEETINGS} WHERE status IN ${ENDED}
       ORDER BY ended_at DESC, rowid DESC LIMIT ${String(MOST_ENDED)}`,
    ),
    endedBefore: database.prepare(
      `${MEETINGS} WHERE status IN ${ENDED} AND (ended_at, rowid) <
         (SELECT ended_at, rowid FROM meetings WHERE id = ?)
       ORDER BY ended_at DESC, rowid DESC LIMIT ${String(MOST_ENDED)}`,
    ),
    hasOlder: database.prepare(
      `SELECT 1 FROM meetings WHERE status IN ${ENDED} AND (ended_at, rowid) <
         (SELECT ended_at, rowid FROM meetings WHERE id = ?) LIMIT 1`,
    ),
    running: database.prepare(
      `${MEETINGS} WHERE status = 'running' ORDER BY started_at, rowid`,
    ),
    count: database.prepare(
      `SELECT count(*) AS count FROM meetings WHERE status NOT IN ${ENDED}`,
    ),
    proposal: database.prepare(
      `${MEETINGS} WHERE task_id = ? AND proposed_by IS NOT NULL
         AND status = 'draft'`,
    ),
    /** With the number of the remark, for an answer. */
    texts: database.prepare(
      `SELECT meeting_executions.*, (SELECT meeting_remarks.entry
         FROM meeting_answers JOIN meeting_remarks
           ON meeting_remarks.id = remark_id
         WHERE kind = 'answer'
           AND meeting_answers.meeting_id = meeting_executions.meeting_id
           AND meeting_answers.number = meeting_executions.number) AS answers
       FROM meeting_executions
       WHERE meeting_id = ? AND status = 'completed' ORDER BY entry`,
    ),
    remarks: database.prepare(
      'SELECT * FROM meeting_remarks WHERE meeting_id = ? ORDER BY entry',
    ),
    remark: database.prepare('SELECT * FROM meeting_remarks WHERE id = ?'),
    answers: database.prepare(
      'SELECT * FROM meeting_answers WHERE meeting_id = ? ORDER BY number',
    ),
    lastEntry: database.prepare(
      `SELECT max(entry) AS entry FROM (
         SELECT entry FROM meeting_executions WHERE meeting_id = :id
         UNION ALL SELECT entry FROM meeting_remarks WHERE meeting_id = :id)`,
    ),
    attendance: database.prepare(
      `SELECT status, problem, closing,
         (SELECT json_group_array(agent_id) FROM
           (SELECT agent_id FROM meeting_participants
            WHERE meeting_id = meetings.id ORDER BY position)) AS participants
       FROM meetings WHERE id = ?`,
    ),
    tasks: database.prepare(
      'SELECT position, task_id FROM meeting_tasks WHERE meeting_id = ?',
    ),
    usedMemories: database.prepare(
      `SELECT DISTINCT memory_id AS id FROM meeting_memories
         JOIN meeting_executions ON meeting_executions.id = execution_id
       WHERE meeting_id = ? AND status = 'completed'`,
    ),
  };
  const insert = database.prepare(
    `INSERT INTO meetings (id, created_by, proposed_by, reason, task_id, title,
       purpose, agenda, language, status, turns, closing, version, created_at,
       updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, 0, 1, ?, ?)`,
  );
  const updateContent = database.prepare(
    `UPDATE meetings SET task_id = ?, title = ?, purpose = ?, agenda = ?,
       version = version + 1, updated_at = ?
     WHERE id = ?`,
  );
  const updateState = database.prepare(
    `UPDATE meetings SET status = ?, problem = ?, closing = ?,
       turns = coalesce(?, turns), version = version + 1, updated_at = ?,
       started_at = CASE WHEN ? = 'running' THEN coalesce(started_at, ?)
         ELSE started_at END,
       ended_at = ?
     WHERE id = ? AND status = ?`,
  );
  const removeParticipants = database.prepare(
    'DELETE FROM meeting_participants WHERE meeting_id = ?',
  );
  const addParticipant = database.prepare(
    `INSERT INTO meeting_participants (meeting_id, agent_id, position)
     VALUES (?, ?, ?)`,
  );
  const addExecution = database.prepare(
    `INSERT INTO meeting_executions (id, meeting_id, kind, number, agent_id,
       status, provider, model, simulated, started_at)
     VALUES (?, ?, ?, ?, ?, 'running', ?, ?, ?, ?)`,
  );
  const endExecution = database.prepare(
    `UPDATE meeting_executions SET status = 'completed', content = ?,
       entry = ?, shortened = ?, condensed = ?, model = coalesce(?, model),
       simulated = coalesce(?, simulated),
       ended_at = ?
     WHERE id = ? AND status = 'running'`,
  );
  const addRemark = database.prepare(
    `INSERT INTO meeting_remarks (id, meeting_id, entry, to_agent_id, content,
       created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const addAnswer = database.prepare(
    `INSERT INTO meeting_answers (meeting_id, number, remark_id, agent_id,
       status, created_at)
     VALUES (:meeting, 1 + (SELECT coalesce(max(number), 0)
       FROM meeting_answers WHERE meeting_id = :meeting), :remark, :agent,
       'open', :at)`,
  );
  const endAnswer = database.prepare(
    `UPDATE meeting_answers SET status = ?
     WHERE meeting_id = ? AND number = ? AND status = 'open'`,
  );
  const skipAnswers = database.prepare(
    `UPDATE meeting_answers SET status = 'skipped'
     WHERE meeting_id = ? AND status = 'open'`,
  );
  const updateMode = database.prepare(
    `UPDATE meetings SET ceo_mode = ?, version = version + 1, updated_at = ?
     WHERE id = ?`,
  );
  const stopRunning = database.prepare(
    `UPDATE meeting_executions SET status = ?, problem = ?, ended_at = ?
     WHERE meeting_id = ? AND status = 'running'`,
  );
  const addUsedMemory = database.prepare(
    `INSERT INTO meeting_memories (execution_id, memory_id, version)
     VALUES (?, ?, ?) ON CONFLICT DO NOTHING`,
  );
  const addTask = database.prepare(
    `INSERT INTO meeting_tasks (meeting_id, position, task_id, created_at)
     VALUES (?, ?, ?, ?)`,
  );

  function read(row: Row): Meeting {
    const id = String(row.id);
    const open = (column: Parameters<typeof meetingPlace>[1]) =>
      cipher.open(meetingPlace(id, column), row[column]);
    const meeting: unknown = {
      id,
      title: open('title'),
      purpose: open('purpose'),
      agenda: JSON.parse(open('agenda')) as unknown,
      participants: JSON.parse(String(row.participants)) as unknown,
      taskId: row.task_id,
      state: row.status,
      version: row.version,
      ...(row.problem !== null && { problem: row.problem }),
      ...(row.proposed_by !== null && {
        proposal: { agentId: row.proposed_by, reason: open('reason') },
      }),
      spoken: row.spoken,
      turns: row.turns,
      closing: row.closing === 1,
      ceoMode: row.ceo_mode,
      remarks: row.remarks,
      answers: row.answers,
      asked: JSON.parse(String(row.asked)) as unknown,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      ...(row.started_at !== null && { startedAt: row.started_at }),
      ...(row.ended_at !== null && { endedAt: row.ended_at }),
    };
    if (!isMeeting(meeting)) throw new Error('Stored meeting data is invalid');
    return meeting;
  }

  let reported = false;
  /** One damaged meeting must not hide all the others. */
  function readAll(rows: readonly Row[]): Meeting[] {
    const meetings = rows.flatMap((row) => {
      try {
        return [read(row)];
      } catch {
        return [];
      }
    });
    if (meetings.length < rows.length && !reported) {
      reported = true;
      onProblem(
        `${String(rows.length - meetings.length)} stored meetings can't be read and are not shown`,
      );
    }
    return meetings;
  }

  const find = (id: string) => {
    const row = select.one.get(id);
    return row && read(row);
  };

  const placeOf = (row: Row) =>
    meetingTextPlace({
      id: String(row.id),
      meetingId: String(row.meeting_id),
      kind: String(row.kind),
      agentId: String(row.agent_id),
      number: Number(row.number),
    });

  /** What was said. Throws if a text is damaged. */
  const contributions = (id: string): Contribution[] =>
    select.texts
      .all(id)
      .filter(({ kind }) => kind !== 'minutes')
      .map((row) => ({
        number: Number(row.entry),
        agentId: String(row.agent_id),
        text: cipher.open(placeOf(row), row.content),
        shortened: row.shortened === 1,
        model: String(row.model),
        simulated: row.simulated === 1,
        condensed: row.condensed === 1,
        ...(row.answers !== null && { answers: Number(row.answers) }),
        at: Number(row.ended_at),
      }));

  const readRemark = (row: Row): Omit<Remark, 'asked'> => {
    const remark = {
      id: String(row.id),
      number: Number(row.entry),
      to: row.to_agent_id === null ? null : (row.to_agent_id as string),
    };
    const place = remarkPlace({ ...remark, meetingId: String(row.meeting_id) });
    return {
      ...remark,
      text: cipher.open(place, row.content),
      at: Number(row.created_at),
    };
  };

  /** What the CEO said. Throws if a text is damaged. */
  const remarks = (id: string): Remark[] => {
    const answers = select.answers.all(id);
    return select.remarks.all(id).map((row) => ({
      ...readRemark(row),
      asked: answers
        .filter(({ remark_id }) => remark_id === row.id)
        .map(({ agent_id, status }) => ({
          agentId: String(agent_id),
          state: status as Remark['asked'][number]['state'],
        })),
    }));
  };

  function minutes(id: string): Minutes | undefined {
    const row = select.texts.all(id).find(({ kind }) => kind === 'minutes');
    if (!row) return undefined;
    const { actions, ...content } = JSON.parse(
      cipher.open(placeOf(row), row.content),
    ) as MinutesContent;
    const tasks = new Map(
      select.tasks
        .all(id)
        .map((one) => [Number(one.position), String(one.task_id)]),
    );
    return {
      ...content,
      actions: actions.map((action) => {
        const taskId = tasks.get(action.position);
        return { ...action, ...(taskId !== undefined && { taskId }) };
      }),
      agentId: String(row.agent_id),
      model: String(row.model),
      simulated: row.simulated === 1,
      condensed: row.condensed === 1,
      at: Number(row.ended_at),
    };
  }

  function setParticipants(id: string, participants: readonly string[]): void {
    removeParticipants.run(id);
    participants.forEach((agentId, position) => {
      addParticipant.run(id, agentId, position);
    });
  }

  /** Only from the state that was seen. */
  function move(
    meeting: Meeting,
    to: MeetingState,
    {
      problem,
      closing = meeting.closing,
      turns,
    }: { problem?: MeetingProblem; closing?: boolean; turns?: number } = {},
  ): Meeting {
    const at = now();
    const { changes } = updateState.run(
      to,
      problem ?? null,
      Number(closing),
      turns ?? null,
      at,
      to,
      at,
      to === 'completed' || to === 'cancelled' ? at : null,
      meeting.id,
      meeting.state,
    );
    const moved = find(meeting.id);
    if (Number(changes) !== 1 || !moved) {
      throw new Error('The meeting has changed');
    }
    return moved;
  }

  /** In one row for everything that is said, by the CEO or an employee. */
  const nextEntry = (id: string) =>
    Number(select.lastEntry.get({ id })?.entry ?? 0) + 1;

  /** After something has been said or left out. */
  function goOn(id: string): Meeting {
    const meeting = find(id);
    if (!meeting) throw new Error('The meeting is gone');
    if (nextStep(meeting)) return move(meeting, 'running');
    // An attending CEO may still have a question about the last contribution.
    return meeting.ceoMode === 'attend'
      ? move(meeting, 'waiting', { problem: 'your_turn' })
      : move(meeting, 'running', { closing: true });
  }

  /** Pages must notice it, and nothing else about its state changes. */
  const touch = (meeting: Meeting) =>
    move(meeting, meeting.state, {
      ...(meeting.problem && { problem: meeting.problem }),
    });

  /** When nothing is left to say, a new question lets the meeting go on. */
  function ask(
    meeting: Meeting,
    remarkId: string,
    agentId: string,
    mostRunning: number,
  ): Meeting {
    addAnswer.run({
      meeting: meeting.id,
      remark: remarkId,
      agent: agentId,
      at: now(),
    });
    return meeting.problem === 'your_turn' &&
      select.running.all().length < mostRunning
      ? goOn(meeting.id)
      : touch(meeting);
  }

  const mayTalk = (meeting: Meeting) =>
    meeting.state !== 'draft' &&
    canAttendMeeting(meeting) &&
    meeting.ceoMode === 'attend';

  /** For one that runs. Whatever is being said now is dropped. */
  function wait(
    meeting: Meeting,
    problem: MeetingProblem,
    status: 'cancelled' | 'interrupted' | 'failed',
  ): Meeting {
    stopRunning.run(status, problem, now(), meeting.id);
    return move(meeting, 'waiting', { problem });
  }

  function end(
    execution: Execution,
    content: string,
    shortened: boolean,
    { model, simulated, condensed }: Origin,
  ): boolean {
    const { changes } = endExecution.run(
      cipher.seal(meetingTextPlace(execution), content),
      execution.kind === 'minutes' ? null : nextEntry(execution.meetingId),
      Number(shortened),
      Number(condensed),
      model,
      Number(simulated),
      now(),
      execution.id,
    );
    return Number(changes) === 1;
  }

  /** The meeting of an attempt that still counts. */
  const runningOf = ({ meetingId }: Execution) => {
    const meeting = find(meetingId);
    return meeting?.state === 'running' ? meeting : undefined;
  };

  const isSame = (one: MeetingContent, other: MeetingContent) =>
    one.title === other.title &&
    one.purpose === other.purpose &&
    one.taskId === other.taskId &&
    JSON.stringify([one.agenda, one.participants]) ===
      JSON.stringify([other.agenda, other.participants]);

  const seal = (
    id: string,
    column: Parameters<typeof meetingPlace>[1],
    text: string,
  ) => cipher.seal(meetingPlace(id, column), text);

  return {
    find,
    contributions,
    remarks,

    /** The first page also has every meeting that has not ended. */
    page(before?: string): Pick<MeetingList, 'meetings' | 'next'> {
      const open = before === undefined ? select.open.all() : [];
      const rows =
        before === undefined
          ? select.ended.all()
          : select.endedBefore.all(before);
      // From the row, because the last meeting can be damaged.
      const last = rows.at(-1)?.id;
      return {
        meetings: readAll([...open, ...rows]),
        next:
          typeof last === 'string' && select.hasOlder.get(last) ? last : null,
      };
    },
    running: (): Meeting[] => readAll(select.running.all()),

    details(id: string): MeetingDetails | undefined {
      const meeting = find(id);
      if (!meeting) return undefined;
      const written = minutes(id);
      const details = {
        meeting,
        contributions: contributions(id),
        remarks: remarks(id),
        ...(written && { minutes: written }),
      };
      if (!isMeetingDetails(details)) {
        throw new Error('Stored meeting data is invalid');
      }
      return details;
    },

    languageOf: (id: string) =>
      select.one.get(id)?.language as ChatLanguage | undefined,

    /** Memories that have gone into what was said, also deleted ones. */
    usedMemories: (id: string): string[] =>
      select.usedMemories.all(id).map((row) => String(row.id)),

    /** A proposal for this task that the CEO has not decided about. */
    openProposal(taskId: string): Meeting | undefined {
      const row = select.proposal.get(taskId);
      return row && read(row);
    },

    /**
     * The same meeting again adds nothing, so a repeated request is harmless.
     * With another content it is refused, because the first one counts.
     */
    add(
      meeting: NewMeeting,
      mostOpen: number,
      proposal?: { agentId: string; reason: string },
    ): { meeting: Meeting; added: boolean } | 'outdated' | 'too_many_meetings' {
      const { id, title, purpose, agenda, participants, taskId } = meeting;
      return inTransaction(database, () => {
        const known = find(id);
        if (known) {
          return isSame(known, meeting)
            ? { meeting: known, added: false }
            : 'outdated';
        }
        if (Number(select.count.get()?.count) >= mostOpen) {
          return 'too_many_meetings';
        }
        const at = now();
        insert.run(
          id,
          proposal?.agentId ?? INITIAL_TEAM.ceo.id,
          proposal?.agentId ?? null,
          proposal ? seal(id, 'reason', proposal.reason) : null,
          taskId,
          seal(id, 'title', title),
          seal(id, 'purpose', purpose),
          seal(id, 'agenda', JSON.stringify(agenda)),
          meeting.language,
          at,
          at,
        );
        setParticipants(id, participants);
        const added = find(id);
        if (!added) throw new Error('The meeting was not saved');
        return { meeting: added, added: true };
      });
    },

    /** Only before it starts, so that it stays what the discussion was about. */
    change(
      id: string,
      { version, ...changes }: MeetingChange,
    ): Meeting | 'not_found' | 'outdated' {
      return inTransaction(database, () => {
        const before = find(id);
        if (!before) return 'not_found';
        if (before.version !== version || before.state !== 'draft') {
          return 'outdated';
        }
        const after = { ...before, ...changes };
        updateContent.run(
          after.taskId,
          seal(id, 'title', after.title),
          seal(id, 'purpose', after.purpose),
          seal(id, 'agenda', JSON.stringify(after.agenda)),
          now(),
          id,
        );
        setParticipants(id, after.participants);
        return find(id) ?? 'not_found';
      });
    },

    /**
     * For the first time, or again after it has stopped. Needs the version that
     * the CEO has seen, so two windows can't start it twice.
     */
    start(
      id: string,
      version: number,
      turns: number,
      mostRunning: number,
    ): Meeting | 'not_found' | 'outdated' | 'meeting_running' {
      return inTransaction(database, () => {
        const meeting = find(id);
        if (!meeting) return 'not_found';
        if (meeting.version !== version || !canStartMeeting(meeting)) {
          return 'outdated';
        }
        if (select.running.all().length >= mostRunning) {
          return 'meeting_running';
        }
        if (meeting.state === 'draft')
          return move(meeting, 'running', { turns });
        // If everything is said, going on means that the minutes are written.
        return move(meeting, 'running', {
          closing: meeting.closing || !nextStep(meeting),
        });
      });
    },

    /**
     * When the model is asked. Undefined if the meeting has gone on or stopped
     * since this step was prepared.
     */
    begin(
      meetingId: string,
      step: Step,
      memories: readonly UsedMemory[],
      origin?: AiOrigin,
    ): Execution | undefined {
      return inTransaction(database, () => {
        const meeting = find(meetingId);
        if (meeting?.state !== 'running') return undefined;
        const next = nextStep(meeting);
        if (
          next?.kind !== step.kind ||
          next.number !== step.number ||
          next.agentId !== step.agentId
        ) {
          return undefined;
        }
        const id = randomUUID();
        addExecution.run(
          id,
          meetingId,
          step.kind,
          step.number,
          step.agentId,
          origin?.provider ?? null,
          origin?.model ?? null,
          origin ? Number(origin.simulated) : null,
          now(),
        );
        for (const memory of memories) {
          addUsedMemory.run(id, memory.id, memory.version);
        }
        return { ...step, id, meetingId };
      });
    },

    /** Undefined if this attempt had already ended, which then counts. */
    speak(
      execution: Execution,
      {
        text,
        shortened,
        ...origin
      }: Origin & Pick<Contribution, 'text' | 'shortened'>,
    ): Meeting | undefined {
      return inTransaction(database, () => {
        const meeting = runningOf(execution);
        if (!meeting || !end(execution, text, shortened, origin)) {
          return undefined;
        }
        if (execution.kind === 'answer') {
          endAnswer.run('answered', meeting.id, execution.number);
        }
        return goOn(meeting.id);
      });
    },

    /** The only way for a meeting to be completed. */
    complete(
      execution: Execution,
      content: MinutesContent,
      origin: Origin,
    ): Meeting | undefined {
      return inTransaction(database, () => {
        const meeting = runningOf(execution);
        if (
          !meeting ||
          !end(execution, JSON.stringify(content), false, origin)
        ) {
          return undefined;
        }
        return move(meeting, 'completed');
      });
    },

    /** It can't go on. What was said until now stays. */
    fail(id: string, problem: MeetingProblem): Meeting | undefined {
      return inTransaction(database, () => {
        const meeting = find(id);
        return meeting?.state === 'running'
          ? wait(meeting, problem, 'failed')
          : undefined;
      });
    },

    /** The CEO can let it go on later. */
    stop(id: string): Meeting | 'not_found' | 'outdated' {
      return inTransaction(database, () => {
        const meeting = find(id);
        if (!meeting) return 'not_found';
        return meeting.state === 'running'
          ? wait(meeting, 'cancelled', 'cancelled')
          : 'outdated';
      });
    },

    /** Nobody speaks any more, and the leader writes the minutes. */
    finish(
      id: string,
      mostRunning: number,
    ): Meeting | 'not_found' | 'outdated' | 'meeting_running' {
      return inTransaction(database, () => {
        const meeting = find(id);
        if (!meeting) return 'not_found';
        if (!canFinishMeeting(meeting)) return 'outdated';
        if (
          meeting.state === 'waiting' &&
          select.running.all().length >= mostRunning
        ) {
          return 'meeting_running';
        }
        stopRunning.run('cancelled', 'cancelled', now(), id);
        skipAnswers.run(id);
        return move(meeting, 'running', { closing: true });
      });
    },

    /** For good. What was said stays readable. */
    cancel(id: string): Meeting | 'not_found' | 'outdated' {
      return inTransaction(database, () => {
        const meeting = find(id);
        if (!meeting) return 'not_found';
        if (!canCancelMeeting(meeting)) return 'outdated';
        stopRunning.run('cancelled', 'cancelled', now(), id);
        skipAnswers.run(id);
        return move(meeting, 'cancelled');
      });
    },

    /** Which remark an answer is for. */
    remarkOf: (id: string, number: number) =>
      select.answers.all(id).find((one) => one.number === number)?.remark_id,

    /** Who is there, without decrypting anything. */
    attendance(id: string): Attendance | undefined {
      const row = select.attendance.get(id);
      return (
        row && {
          id,
          running: row.status === 'running',
          problem: row.status === 'waiting' ? String(row.problem) : null,
          closing: row.closing === 1,
          participants: JSON.parse(String(row.participants)) as string[],
        }
      );
    },

    /** Whether the CEO attends or observes. */
    attend(id: string, mode: CeoMode): Meeting | 'not_found' | 'outdated' {
      return inTransaction(database, () => {
        const meeting = find(id);
        if (!meeting) return 'not_found';
        if (!canAttendMeeting(meeting)) return 'outdated';
        if (meeting.ceoMode === mode) return meeting;
        updateMode.run(mode, now(), id);
        return find(id) ?? 'not_found';
      });
    },

    /**
     * Saves what the CEO says. Sent twice, it is saved once. When there are no
     * answers left it is saved as well, and the next speakers read it.
     */
    remark(
      meetingId: string,
      { id, to, text, answer }: NewRemark,
      { mostRemarks, mostAnswers, mostRunning }: RemarkLimits,
    ):
      | { meeting: Meeting; added: boolean }
      | 'not_found'
      | 'outdated'
      | 'not_available' {
      return inTransaction(database, () => {
        const meeting = find(meetingId);
        if (!meeting) return 'not_found';
        const row = select.remark.get(id);
        if (row) {
          if (row.meeting_id !== meetingId) return 'outdated';
          const known = readRemark(row);
          return known.text === text && known.to === to
            ? { meeting, added: false }
            : 'outdated';
        }
        if (!mayTalk(meeting)) return 'outdated';
        const [leader] = meeting.participants;
        const answering = to ?? leader;
        if (
          meeting.remarks >= mostRemarks ||
          !answering ||
          !meeting.participants.includes(answering)
        ) {
          return 'not_available';
        }
        const number = nextEntry(meetingId);
        const place = remarkPlace({ id, meetingId, to, number });
        addRemark.run(
          id,
          meetingId,
          number,
          to,
          cipher.seal(place, text),
          now(),
        );
        return {
          added: true,
          meeting:
            answer && meeting.answers < mostAnswers
              ? ask(meeting, id, answering, mostRunning)
              : touch(meeting),
        };
      });
    },

    /** One more participant answers a remark. */
    askAnother(
      meetingId: string,
      remarkId: string,
      agentId: string,
      { mostAnswers, mostRunning }: RemarkLimits,
    ): Meeting | 'not_found' | 'outdated' | 'not_available' {
      return inTransaction(database, () => {
        const meeting = find(meetingId);
        if (!meeting || select.remark.get(remarkId)?.meeting_id !== meetingId) {
          return 'not_found';
        }
        const known = select.answers
          .all(meetingId)
          .some(
            (one) => one.remark_id === remarkId && one.agent_id === agentId,
          );
        if (known) return meeting;
        if (!mayTalk(meeting)) return 'outdated';
        return meeting.answers < mostAnswers &&
          meeting.participants.includes(agentId)
          ? ask(meeting, remarkId, agentId, mostRunning)
          : 'not_available';
      });
    },

    /** Goes on without the answer that the meeting has stopped at. */
    skipAnswer(
      id: string,
      version: number,
      mostRunning: number,
    ): Meeting | 'not_found' | 'outdated' | 'meeting_running' {
      return inTransaction(database, () => {
        const meeting = find(id);
        if (!meeting) return 'not_found';
        const [first] = meeting.asked;
        if (
          meeting.state !== 'waiting' ||
          meeting.version !== version ||
          !first
        ) {
          return 'outdated';
        }
        if (select.running.all().length >= mostRunning) {
          return 'meeting_running';
        }
        endAnswer.run('skipped', id, first.number);
        return goOn(id);
      });
    },

    /**
     * Part of the transaction that adds the tasks. The database refuses a
     * second task for the same action item.
     */
    recordTasks(
      id: string,
      tasks: readonly { position: number; taskId: string }[],
    ): void {
      const at = now();
      for (const { position, taskId } of tasks) {
        addTask.run(id, position, taskId, at);
      }
      const meeting = find(id);
      if (meeting?.state !== 'completed') {
        throw new Error('Only a completed meeting has action items');
      }
      // Pages must notice it. When it ended stays as it was.
      database
        .prepare(
          'UPDATE meetings SET version = version + 1, updated_at = ? WHERE id = ?',
        )
        .run(at, id);
    },

    /** For the emergency pause, and after a restart. Only the CEO goes on. */
    holdAll(problem: 'paused' | 'interrupted'): Meeting[] {
      return inTransaction(database, () =>
        readAll(select.running.all()).map((meeting) =>
          wait(
            meeting,
            problem,
            problem === 'paused' ? 'cancelled' : 'interrupted',
          ),
        ),
      );
    },
  };
}

export type MeetingStore = ReturnType<typeof createMeetingStore>;
