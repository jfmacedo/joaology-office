import type { AuditEvent } from './events.ts';

/** What the parts of the office know of the audit log. */
export interface Recorder {
  /**
   * For what has happened, or must always be possible, such as the emergency
   * pause and signing in. Never throws. What can't be saved is tried again.
   */
  record: (event: AuditEvent) => void;
  /**
   * For what must not happen without an entry. Throws if there can't be one.
   * Inside a transaction, both are saved or neither.
   */
  demand: (event: AuditEvent) => void;
}

/** For parts that are used alone, such as in tests. */
export const NO_AUDIT: Recorder = { record: () => {}, demand: () => {} };
