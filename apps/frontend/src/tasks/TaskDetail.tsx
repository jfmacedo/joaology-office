import {
  canCancel,
  canEdit,
  canStart,
  type Task,
  type TaskDetails,
} from '@office/shared';
import { use, useEffect, useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { AnswerText } from '../chat/AnswerText.tsx';
import { TaskFiles } from '../files/TaskFiles.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { useControl } from '../live/liveStore.ts';
import { ProposeMeeting } from '../meetings/ProposeMeeting.tsx';
import { SuggestMemories } from '../memories/SuggestMemories.tsx';
import { findPerson } from '../people/roster.ts';
import {
  acceptPlan,
  cancelTask,
  loadTask,
  rejectPlan,
  startTask,
  type TaskFailure,
} from '../services/tasks.ts';
import {
  Contributions,
  NeededParts,
  PartList,
  PartOf,
  PlanReview,
} from './PlanParts.tsx';
import { taskStore } from './taskStore.ts';
import { Deadline, planNote, taskProblemText, useNow } from './TaskParts.tsx';

type TaskExecution = TaskDetails['executions'][number];

/** The latest text, and whether it is all of it. */
function Result({ execution }: { execution: TaskExecution }) {
  const { t } = useI18n();
  const { state, result = '', model, simulated } = execution;
  return (
    <section>
      <h3>{state === 'completed' ? t.tasks.result : t.tasks.partialResult}</h3>
      <div className="task-result" tabIndex={0} role="region">
        <AnswerText text={result} />
      </div>
      <p className="secondary">
        {model && `${t.tasks.writtenBy(model)} `}
        {simulated && `${t.chat.simulated}. `}
        {t.chat.disclaimer}
      </p>
    </section>
  );
}

function History({ executions }: { executions: readonly TaskExecution[] }) {
  const { t, locale, format } = useI18n();
  return (
    <details>
      <summary>
        {t.tasks.history} ({format.number(executions.length)})
      </summary>
      <ol className="task-history">
        {executions.map((execution) => {
          const { attempt, agentId, state, startedAt } = execution;
          const reason = taskProblemText(t, execution);
          return (
            <li key={attempt}>
              <strong>
                {t.tasks.attempt(format.number(attempt))}:{' '}
                {t.tasks.attemptStates[state]}
              </strong>
              <span className="secondary">
                {findPerson(agentId, locale)?.name ?? agentId} ·{' '}
                <time dateTime={new Date(startedAt).toISOString()}>
                  {format.shortDateTime(new Date(startedAt))}
                </time>
              </span>
              {reason && state !== 'interrupted' && <span>{reason}</span>}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

interface TaskDetailProps {
  task: Task;
  onEdit: () => void;
  onClose: () => void;
}

/** Everything about one task, and what the CEO can do with it now. */
export function TaskDetail({ task, onEdit, onClose }: TaskDetailProps) {
  const { t, locale, format } = useI18n();
  const { csrfToken, refresh } = use(SessionContext);
  const paused = useControl()?.paused === true;
  const now = useNow();
  const [details, setDetails] = useState<TaskDetails>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<TaskFailure>();
  const { id, version, state, title, description, assigneeId, priority } = task;
  const { executions, plan, parts, messages } = details ?? {};

  // Again after every change, because an attempt may have ended.
  useEffect(() => {
    let left = false;
    void loadTask(id).then((answer) => {
      if (left) return;
      if (typeof answer === 'string') {
        setFailure(answer);
        return;
      }
      setDetails(answer);
      setFailure(undefined);
      for (const one of [answer.task, ...(answer.parts ?? [])]) {
        taskStore.apply(one);
      }
    });
    return () => {
      left = true;
    };
  }, [id, version]);

  const act = async (request: Promise<Task | TaskFailure>) => {
    setBusy(true);
    const answer = await request;
    setBusy(false);
    if (typeof answer !== 'string') {
      setFailure(undefined);
      taskStore.apply(answer);
      return;
    }
    setFailure(answer);
    if (answer === 'signed_out') await refresh();
  };

  const reason = taskProblemText(t, task) ?? planNote(t, task);
  // A plan is shown below, and is no result.
  const withResult = task.coordinate
    ? undefined
    : executions?.find(({ result }) => result);
  const isOpen = task.plan === 'proposed' || task.plan === 'incomplete';
  return (
    <Dialog title={title} className="task-dialog" onClose={onClose}>
      <div className="task-detail">
        <p className="task-tags" role="status">
          <span className="task-state" data-state={state}>
            {t.tasks.states[state]}
          </span>
          <span className="secondary">
            {findPerson(assigneeId, locale)?.name} ·{' '}
            {t.tasks.priorities[priority]}
          </span>
          <Deadline task={task} now={now} />
        </p>
        {task.part && <PartOf parentId={task.part.parentId} />}
        {reason && <p className="chat-note">{reason}</p>}
        {description && <p className="task-text">{description}</p>}
        {isOpen &&
          plan &&
          plan.state === task.plan &&
          state === 'waiting_input' && (
            <PlanReview
              key={plan.id}
              plan={plan}
              busy={busy}
              paused={paused}
              onAccept={(chosen) => {
                const acceptance = { planId: plan.id, parts: chosen };
                void act(acceptPlan(id, acceptance, csrfToken));
              }}
              onReject={() => {
                void act(rejectPlan(id, plan.id, csrfToken));
              }}
            />
          )}
        {task.part?.needs && <NeededParts ids={task.part.needs} />}
        {parts && <PartList parts={parts} />}
        {messages && <Contributions messages={messages} />}
        {withResult && <Result execution={withResult} />}
        <TaskFiles
          key={withResult?.attempt}
          task={task}
          execution={withResult}
          onLeave={onClose}
        />
        <ProposeMeeting key={`${id} ${assigneeId}`} task={task} />
        {/* Only the CEO's own words can become a memory. */}
        {!task.part && !task.meetingId && (
          <SuggestMemories
            key={assigneeId}
            agentId={assigneeId}
            name={findPerson(assigneeId, locale)?.name ?? ''}
            source={{ type: 'task', taskId: id }}
            onLeave={onClose}
          />
        )}
        {executions && executions.length > 0 && (
          <History executions={executions} />
        )}
        <p className="secondary">
          {t.tasks.createdAt}{' '}
          <time dateTime={new Date(task.createdAt).toISOString()}>
            {format.shortDateTime(new Date(task.createdAt))}
          </time>
        </p>
        {paused && (canStart(task) || isOpen) && (
          <p className="secondary">{t.tasks.pausedHelp}</p>
        )}
      </div>
      <div role="alert" className="problem">
        {failure && t.tasks.failures[failure]}
      </div>
      <div className="confirm-actions">
        <button type="button" autoFocus onClick={onClose}>
          {t.tasks.close}
        </button>
        {canCancel(state) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void act(cancelTask(id, csrfToken));
            }}
          >
            {t.tasks.cancelTask}
          </button>
        )}
        {canEdit(task) && (
          <button type="button" onClick={onEdit}>
            {t.tasks.edit}
          </button>
        )}
        {canStart(task) && (
          <button
            type="button"
            // While a plan waits, accepting it is the main thing to do.
            className={isOpen ? undefined : 'primary'}
            disabled={busy || paused}
            onClick={() => {
              void act(startTask(task, csrfToken));
            }}
          >
            {task.coordinate && executions?.length
              ? t.tasks.plan.again
              : executions?.length
                ? t.tasks.startAgain
                : t.tasks.start}
          </button>
        )}
      </div>
    </Dialog>
  );
}
