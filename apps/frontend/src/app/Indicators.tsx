import { INITIAL_TEAM, totalOf, type AgentState } from '@office/shared';
import { useCurrentFigures } from '../figures/figureStore.ts';
import type { Messages } from '../i18n/en-GB.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useAgentStates, useApprovals, useControl } from '../live/liveStore.ts';
import { useCurrentTasks } from '../tasks/taskStore.ts';
import { Icon, type IconName } from './Icon.tsx';

const EMPLOYEES = INITIAL_TEAM.employees.filter(({ active }) => active).length;

/** Those without a value below may not show one yet. */
const ITEMS = [
  ['chip', 'activeAgents'],
  ['activity', 'working'],
  ['person-check', 'available'],
  ['clock', 'inProgress'],
  ['check-circle', 'completed'],
  ['shield-check', 'approvals'],
  ['chart', 'aiUsage'],
  ['server', 'system'],
] as const satisfies readonly (readonly [
  IconName,
  keyof Messages['indicators'],
])[];

export function Indicators() {
  const { t, format } = useI18n();
  const teamSize = t.indicators.teamSize(format.number(EMPLOYEES));
  const agents = useAgentStates();
  const count = (...states: readonly AgentState[]) =>
    format.number(
      agents?.filter(({ state }) => states.includes(state)).length ?? 0,
    );
  const approvals = useApprovals()?.length;
  const tasks = useCurrentTasks();
  const today = useCurrentFigures('today');
  const usage = today && totalOf(today.employees);
  const requests =
    usage &&
    format.number(
      usage.taskRequests +
        usage.chatRequests +
        usage.memoryRequests +
        usage.meetingRequests,
    );
  // Not from the task list, which holds only the latest finished ones.
  const everything = useCurrentFigures('all');
  const control = useControl();
  const paused = control?.paused;
  const measured: Partial<
    Record<keyof Messages['indicators'], { value: string; help: string }>
  > = {
    ...(agents && {
      activeAgents: {
        value: count('queued', 'thinking', 'working'),
        help: t.queue.activeHelp,
      },
      working: {
        value: count('thinking', 'working'),
        help: t.queue.workingHelp,
      },
      available: { value: count('available'), help: t.queue.availableHelp },
    }),
    ...(tasks && {
      inProgress: {
        value: format.number(
          tasks.filter(({ state }) => state === 'running').length,
        ),
        help: t.tasks.inProgressHelp,
      },
    }),
    ...(everything && {
      completed: {
        value: format.number(totalOf(everything.employees).completed),
        help: t.tasks.completedHelp,
      },
    }),
    ...(usage &&
      requests !== undefined && {
        aiUsage: {
          value: requests,
          help: t.figures.usageHelp(requests, format.number(usage.characters)),
        },
      }),
    ...(approvals !== undefined && {
      approvals: {
        value: format.number(approvals),
        help: t.supervision.approvals,
      },
    }),
    ...(paused !== undefined && {
      system: {
        value: paused ? t.supervision.paused : t.supervision.running,
        help: paused ? t.supervision.pausedHelp : t.supervision.runningHelp,
      },
    }),
  };
  return (
    <dl className="indicators" aria-label={t.indicators.label}>
      <div title={teamSize}>
        <dt>
          <Icon name="people" />
          {t.indicators.team}
        </dt>
        <dd>
          {format.number(EMPLOYEES + 1)}
          <span className="visually-hidden">: {teamSize}</span>
        </dd>
      </div>
      {ITEMS.map(([icon, id]) => {
        const known = measured[id];
        return (
          <div
            key={id}
            data-unavailable={known ? undefined : true}
            data-paused={id === 'system' && paused ? true : undefined}
            title={known?.help ?? t.notAvailable}
          >
            <dt>
              <Icon name={icon} />
              {t.indicators[id]}
            </dt>
            <dd>
              {known ? (
                known.value
              ) : (
                <>
                  <span aria-hidden="true">—</span>
                  <span className="visually-hidden">{t.notAvailable}</span>
                </>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
