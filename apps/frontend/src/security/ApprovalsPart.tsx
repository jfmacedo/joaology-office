import type { ApprovalRecord } from '@office/shared';
import { useState } from 'react';
import type { IconName } from '../app/Icon.tsx';
import type { Level } from '../events/eventStore.ts';
import { useI18n } from '../i18n/I18n.ts';
import { useApprovals } from '../live/liveStore.ts';
import { loadApprovalHistory } from '../services/security.ts';
import { ApprovalList } from '../supervision/ApprovalList.tsx';
import {
  actionText,
  EmployeeName,
  Mark,
  Pager,
  SecurityTable,
  TaskLink,
  When,
  wordFor,
} from './SecurityParts.tsx';
import { usePages } from './usePages.ts';

const MARKS: Record<ApprovalRecord['state'], readonly [IconName, Level]> = {
  approved: ['clock', 'info'],
  denied: ['close', 'warning'],
  expired: ['hourglass', 'warning'],
  withdrawn: ['close', 'warning'],
  consumed: ['check-circle', 'success'],
};

export function HistoryTable({
  records,
}: {
  records: readonly ApprovalRecord[];
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const words = t.security.approvals;
  return (
    <SecurityTable
      labelledBy="security-history"
      columns={[
        words.requested,
        words.request,
        t.security.log.employee,
        t.security.facts.task,
        words.state,
        words.ended,
        words.result,
      ]}
    >
      {records.map((one) => {
        const [icon, level] = MARKS[one.state];
        const at = one.endedAt ?? one.decidedAt;
        return (
          <tr key={one.id}>
            <td>
              <When at={one.requestedAt} />
            </td>
            <th scope="row">
              {one.test && (
                <span className="demo-tag">{t.supervision.test}</span>
              )}{' '}
              {actionText(i18n, one.tool, one.scope)}
            </th>
            <td>
              <EmployeeName id={one.agentId} />
            </td>
            <td>{one.taskId === null ? '—' : <TaskLink id={one.taskId} />}</td>
            <td>
              <Mark icon={icon} level={level}>
                {words.states[one.state]}
              </Mark>
              {one.reason !== null && (
                <span className="secondary">
                  {wordFor(t.security.reasons, one.reason)}
                </span>
              )}
            </td>
            <td>{at === null ? '—' : <When at={at} />}</td>
            <td>
              {one.state !== 'consumed'
                ? '—'
                : one.outcome === null
                  ? words.running
                  : words.results[one.outcome]}
            </td>
          </tr>
        );
      })}
    </SecurityTable>
  );
}

export function ApprovalsPart({ revision }: { revision: number }) {
  const { t } = useI18n();
  const words = t.security.approvals;
  const requests = useApprovals();
  const [decided, setDecided] = useState('');
  const pages = usePages(loadApprovalHistory, revision);
  const { page, failure } = pages;
  return (
    <>
      <section aria-labelledby="security-waiting" className="dashboard-part">
        <h2 id="security-waiting">{words.waiting}</h2>
        <p role="status" className="security-feedback">
          {decided}
        </p>
        {!requests ? (
          <p className="empty">{t.security.loading}</p>
        ) : requests.length === 0 ? (
          <p className="empty">{words.none}</p>
        ) : (
          <div className="security-approvals">
            <ApprovalList
              requests={requests}
              onDecided={(decision, title) => {
                setDecided(
                  (decision === 'approve' ? words.approved : words.denied)(
                    title,
                  ),
                );
              }}
            />
          </div>
        )}
      </section>
      <section aria-labelledby="security-history" className="dashboard-part">
        <h2 id="security-history">{words.history}</h2>
        <p className="secondary">{words.historyHelp}</p>
        {failure && (
          <p role="alert" className="problem">
            {t.security.failures[failure]}{' '}
            {!pages.isFirst && (
              <button type="button" onClick={pages.newest}>
                {t.security.newest}
              </button>
            )}
          </p>
        )}
        {!page ? (
          !failure && <p className="empty">{t.security.loading}</p>
        ) : page.records.length === 0 ? (
          <p className="empty">{words.noHistory}</p>
        ) : (
          <HistoryTable records={page.records} />
        )}
        <Pager {...pages} />
      </section>
    </>
  );
}
