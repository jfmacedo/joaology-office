import type { ApprovalDecision, ApprovalRequest } from '@office/shared';
import { useState } from 'react';
import { Icon } from '../app/Icon.tsx';
import { useI18n } from '../i18n/I18n.ts';
import { findPerson } from '../people/roster.ts';
import { useTaskState } from '../tasks/taskStore.ts';
import { decideApproval } from '../services/supervision.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { useSupervision } from './useSupervision.ts';

/** Every detail, as plain text, because it comes from an AI model. */
function Details({ request }: { request: ApprovalRequest }) {
  const { t, format } = useI18n();
  const { fields } = t.supervision;
  const { tasks } = useTaskState();
  const task = tasks?.get(request.taskId ?? '');
  const areas: Readonly<Record<string, string>> = t.files.areas;
  return (
    <>
      <dl className="approval-details">
        {task && (
          <div>
            <dt>{t.supervision.forTask}</dt>
            <dd>{task.title}</dd>
          </div>
        )}
        {Object.entries(request.parameters).map(([key, value]) => (
          <div key={key}>
            <dt>{Object.hasOwn(fields, key) ? fields[key] : key}</dt>
            <dd>
              {key === 'area' && Object.hasOwn(areas, value)
                ? areas[value]
                : value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="secondary">
        {t.supervision.expires(format.time(new Date(request.expiresAt)))}
      </p>
    </>
  );
}

/** Told once the backend has confirmed it. */
type OnDecided = (decision: ApprovalDecision, title: string) => void;

function Approval({
  request,
  onDecided,
}: {
  request: ApprovalRequest;
  onDecided?: OnDecided | undefined;
}) {
  const { t, locale } = useI18n();
  const { busy, failure, forget, send } = useSupervision();
  const [asking, setAsking] = useState(false);
  const { tools } = t.supervision;
  const name = findPerson(request.agentId, locale)?.name ?? request.agentId;
  const action = Object.hasOwn(tools, request.tool)
    ? tools[request.tool]
    : request.tool;
  const title = `${name}: ${action}`;
  const problem = failure && t.supervision.problems[failure];
  // Once decided, the request disappears by itself.
  const decide = (decision: ApprovalDecision) =>
    void send((token) => decideApproval(request, decision, token)).then(
      (worked) => {
        if (worked) onDecided?.(decision, title);
      },
    );
  return (
    <li className="approval">
      <span className="level" data-level="warning">
        <Icon name="shield-check" />
      </span>
      <div>
        <p>
          {request.test && (
            <span className="demo-tag">{t.supervision.test}</span>
          )}{' '}
          {title}
        </p>
        <Details request={request} />
        {!asking && problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
        <div className="approval-actions">
          <button
            type="button"
            aria-label={`${t.supervision.deny}: ${title}`}
            disabled={busy}
            onClick={() => {
              decide('deny');
            }}
          >
            {t.supervision.deny}
          </button>
          <button
            type="button"
            aria-label={`${t.supervision.approve}: ${title}`}
            onClick={() => {
              forget();
              setAsking(true);
            }}
          >
            {t.supervision.approve}
          </button>
        </div>
      </div>
      {asking && (
        <ConfirmDialog
          title={t.supervision.approveTitle}
          confirm={t.supervision.confirmApprove}
          busy={busy}
          problem={problem}
          onClose={() => {
            setAsking(false);
            forget();
          }}
          onConfirm={() => {
            decide('approve');
          }}
        >
          <p>
            <strong>{title}</strong>
          </p>
          <Details request={request} />
          <p>
            {request.tool === 'file.read'
              ? t.supervision.approveFileHelp
              : t.supervision.approveHelp}
          </p>
        </ConfirmDialog>
      )}
    </li>
  );
}

/** What waits for the CEO. Nothing if there is none. */
export function ApprovalList({
  requests,
  onDecided,
}: {
  requests: readonly ApprovalRequest[];
  onDecided?: OnDecided;
}) {
  const { t } = useI18n();
  if (requests.length === 0) return null;
  return (
    <ul aria-label={t.supervision.approvals}>
      {requests.map((request) => (
        <Approval key={request.id} request={request} onDecided={onDecided} />
      ))}
    </ul>
  );
}
