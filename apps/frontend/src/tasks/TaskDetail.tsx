import {
  canCancel,
  canEdit,
  canStart,
  combinationOf,
  isClosed,
  type Task,
  type TaskDetails,
} from '@office/shared';
import { use, useEffect, useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { AnswerText } from '../chat/AnswerText.tsx';
import { DeletionDialog } from '../deletion/DeletionDialog.tsx';
import { UsedFiles } from '../files/FilePicker.tsx';
import { TaskFiles } from '../files/TaskFiles.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { useControl } from '../live/liveStore.ts';
import { ProposeMeeting } from '../meetings/ProposeMeeting.tsx';
import { SuggestMemories } from '../memories/SuggestMemories.tsx';
import { findPerson } from '../people/roster.ts';
import {
  acceptPlan,
  cancelTask,
  combineResults,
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
import { ReportBasis, ReportReview } from './FinalReport.tsx';
import { taskStore, useTaskState } from './taskStore.ts';
import { Deadline, planNote, taskProblemText, useNow } from './TaskParts.tsx';

type TaskExecution = TaskDetails['executions'][number];

/** The latest text, and whether it is all of it. */
function Result({ execution }: { execution: TaskExecution }) {
  const { t } = useI18n();
  const {
    state,
    result = '',
    model,
    simulated,
    kind,
    report,
    files,
  } = execution;
  const title =
    kind !== 'report'
      ? t.tasks.result
      : report?.partial
        ? t.tasks.report.titlePartial
        : t.tasks.report.title;
  return (
    <section>
      <h3>{state === 'completed' ? title : t.tasks.partialResult}</h3>
      <div className="task-result" tabIndex={0} role="region">
        <AnswerText text={result} />
      </div>
      <p className="secondary">
        {model && `${t.tasks.writtenBy(model)} `}
        {simulated && `${t.chat.simulated}. `}
        {t.chat.disclaimer}
      </p>
      {files && (
        <p className="secondary">
          <UsedFiles files={files} />
        </p>
      )}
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
          const { attempt, agentId, state, startedAt, kind } = execution;
          const { provider, model, simulated, files } = execution;
          const reason = taskProblemText(t, execution);
          return (
            <li key={attempt}>
              <strong>
                {t.tasks.attempt(format.number(attempt))}
                {kind && ` (${t.tasks.attemptKinds[kind]})`}:{' '}
                {t.tasks.attemptStates[state]}
              </strong>
              <span className="secondary">
                {findPerson(agentId, locale)?.name ?? agentId} ·{' '}
                <time dateTime={new Date(startedAt).toISOString()}>
                  {format.shortDateTime(new Date(startedAt))}
                </time>
              </span>
              <span className="secondary">
                {model && provider
                  ? t.employee.models.usedBy(provider, model)
                  : (model ?? t.employee.models.unknown)}
                {simulated && ` · ${t.chat.simulated}`}
              </span>
              {files && (
                <span className="secondary">
                  <UsedFiles files={files} />
                </span>
              )}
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
  const [deleting, setDeleting] = useState(false);
  const { id, version, state, title, description, assigneeId, priority } = task;
  const { tasks } = useTaskState();
  const { executions, plan, messages } = details ?? {};
  const parts = details?.parts?.map((part) => tasks?.get(part.id) ?? part);
  /** Its texts belong to a report that is being written or finished. */
  const closed = isClosed(task, (one) => tasks?.get(one));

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
  const withResult = executions?.find(
    ({ result, kind }) => result && kind !== 'plan',
  );
  const complete = combinationOf(task, parts ?? []);
  // All parts can be finished, but a text can't be used.
  const leftOut = details?.leftOut ?? [];
  const unfinished = details?.unfinished ?? [];
  const kind = complete && leftOut.length > 0 ? 'partial' : complete;
  const isOpen = task.plan === 'proposed' || task.plan === 'incomplete';
  if (deleting) {
    return (
      <DeletionDialog
        title={t.deletion.title(title)}
        target={{ type: 'task', id }}
        onClose={() => {
          setDeleting(false);
        }}
        onDeleted={onClose}
      />
    );
  }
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
        {closed && state !== 'completed' && (
          <p className="chat-note">{t.tasks.failures.closed}</p>
        )}
        {description && <p className="task-text">{description}</p>}
        {isOpen &&
          plan &&
          plan.state === task.plan &&
          !closed &&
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
        {kind && parts && !closed && (
          <ReportReview
            // A confirmation counts only for what was shown with it.
            key={unfinished.map((one) => one.id).join()}
            task={task}
            kind={kind}
            parts={parts}
            leftOut={leftOut}
            unfinished={unfinished}
            busy={busy}
            paused={paused}
            onCombine={() => {
              const request = {
                version,
                partial: kind === 'partial',
                without: leftOut.map(({ taskId }) => taskId),
                cancels: unfinished.map((one) => one.id),
              };
              void act(combineResults(id, request, csrfToken));
            }}
          />
        )}
        {withResult && task.plan === 'accepted' && (
          <Result execution={withResult} />
        )}
        {withResult?.report && <ReportBasis report={withResult.report} />}
        {task.part?.needs && <NeededParts ids={task.part.needs} />}
        {/* A finished report already names all of them. */}
        {parts && !(withResult?.report && state === 'completed') && (
          <PartList parts={parts} />
        )}
        {messages && <Contributions messages={messages} />}
        {withResult && task.plan !== 'accepted' && (
          <Result execution={withResult} />
        )}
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
        {paused && (canStart(task) || isOpen || kind) && (
          <p className="secondary">{t.tasks.pausedHelp}</p>
        )}
        {task.part && <p className="secondary">{t.deletion.onlyMission}</p>}
      </div>
      <div role="alert" className="problem">
        {failure && t.tasks.failures[failure]}
      </div>
      <div className="confirm-actions">
        <button type="button" autoFocus onClick={onClose}>
          {t.tasks.close}
        </button>
        {!task.part && (
          <button
            type="button"
            onClick={() => {
              setDeleting(true);
            }}
          >
            {t.deletion.open}
          </button>
        )}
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
        {canEdit(task) && !closed && (
          <button type="button" onClick={onEdit}>
            {t.tasks.edit}
          </button>
        )}
        {canStart(task) && !closed && (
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
