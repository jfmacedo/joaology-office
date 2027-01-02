import { createAudit } from '../audit/audit.ts';
import { inTransaction, type Storage } from '../storage/database.ts';
import { approvalEntry } from './approvals.ts';
import { createApprovalStore } from './approvalStore.ts';

/**
 * For data that come back, and for those that they replace: nothing that was
 * open there counts any more. With `recorded`, each one gets an entry in the
 * audit log of these data, or nothing changes.
 */
export function endApprovals(
  storage: Storage,
  now: () => number,
  { recorded }: { recorded: boolean },
): void {
  const { database } = storage;
  // Older copies have no requests.
  const hasRequests = database
    .prepare("SELECT 1 FROM sqlite_schema WHERE name = 'approval_state'")
    .get();
  if (!hasRequests) return;
  const store = createApprovalStore(storage);
  const audit = createAudit({ storage, now });
  inTransaction(database, () => {
    for (const one of store.repair().open) {
      const ended = store.change(one, {
        state: 'withdrawn',
        reason: 'restored',
        endedAt: now(),
      });
      if (recorded) audit.append(approvalEntry(ended, 'approval-cancelled'));
    }
  });
}
