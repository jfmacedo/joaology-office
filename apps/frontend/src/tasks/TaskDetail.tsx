import {
  canCancel,
  canEdit,
  canStart,
  type Task,
  type TaskExecution,
} from '@office/shared';
import { use, useEffect, useState } from 'react';
import { Dialog } from '../app/Dialog.tsx';
import { SessionContext } from '../auth/useSession.ts';
import { AnswerText } from '../chat/AnswerText.tsx';
import { TaskFiles } from '../files/TaskFiles.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { useControl } from '../live/liveStore.ts';
import { SuggestMemories } from '../memories/SuggestMemories.tsx';
import { findPerson } from '../people/roster.ts';
import {
  cancelTask,
  loadTask,
  startTask,
  type TaskFailure,
} from '../services/tasks.ts';
import { taskStore } from './taskStore.ts';
import { Deadline, taskProblemText, useNow } from './TaskParts.tsx';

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
  const [executions, setExecutions] = useState<readonly TaskExecution[]>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<TaskFailure>();
  const { id, version, state, title, description, assigneeId, priority } = task;

  // Again after every change, because an attempt may have ended.
  useEffect(() => {
    let left = false;
    void loadTask(id).then((answer) => {
      if (left) return;
      if (typeof answer === 'string') {
        setFailure(answer);
        return;
      }
      setExecutions(answer.executions);
      setFailure(undefined);
      taskStore.apply(answer.task);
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

  const reason = taskProblemText(t, task);
  const withResult = executions?.find(({ result }) => result);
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
        {reason && <p className="chat-note">{reason}</p>}
        {description && <p className="task-text">{description}</p>}
        {withResult && <Result execution={withResult} />}
        <TaskFiles
          key={withResult?.attempt}
          task={task}
          execution={withResult}
          onLeave={onClose}
        />
        <SuggestMemories
          key={assigneeId}
          agentId={assigneeId}
          name={findPerson(assigneeId, locale)?.name ?? ''}
          source={{ type: 'task', taskId: id }}
          onLeave={onClose}
        />
        {executions && executions.length > 0 && (
          <History executions={executions} />
        )}
        <p className="secondary">
          {t.tasks.createdAt}{' '}
          <time dateTime={new Date(task.createdAt).toISOString()}>
            {format.shortDateTime(new Date(task.createdAt))}
          </time>
        </p>
        {paused && canStart(state) && (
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
        {canEdit(state) && (
          <button type="button" onClick={onEdit}>
            {t.tasks.edit}
          </button>
        )}
        {canStart(state) && (
          <button
            type="button"
            className="primary"
            disabled={busy || paused}
            onClick={() => {
              void act(startTask(task, csrfToken));
            }}
          >
            {executions?.length ? t.tasks.startAgain : t.tasks.start}
          </button>
        )}
      </div>
    </Dialog>
  );
}
