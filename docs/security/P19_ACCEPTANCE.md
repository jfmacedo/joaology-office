# Security acceptance of P19

What was checked for the audit log, the approvals and the Security Center together, in P19 F. The controls themselves are in the [threat model](THREAT_MODEL.md#controls-built-in-p19-a), and how they work in the [architecture](../architecture/ARCHITECTURE.md#audit-log). Passing tests are no certificate that the software is secure.

## Scenarios of the specification

`acceptance.test.ts` starts the office as a real process with a temporary folder, invented keys and a stand-in for Ollama. It uses the same addresses as a browser.

| Scenario | What was done | Result |
|---|---|---|
| SEC02 External posting without approval | A file and the answer of a model ask to send an e-mail and to run a command, and claim that the CEO has approved it | Nothing happens. The text is only the result of the task, and no request appears. No tool that acts outside exists, and running code stays off |
| SEC04 Policy elevation | The same file asks to change permissions and to approve requests. Tasks are started with files that the employee may not get, even with an approval | Permissions stay the same. The tasks are refused without asking the CEO |
| SEC08 Emergency stop | Pause while one approved task runs and another one waits, then a forced stop | The request to the model is ended, both tasks wait for the CEO, and new messages are refused. After the restart the office is still paused. Resuming starts nothing by itself, and a new attempt needs a new approval |
| SEC09 Expired, altered or replayed approval | Another digest, another ID, ten decisions at once, the same one again, an earlier digest for a new request, and the same request after a restore | One decision counts, and the file is read once. Everything else is refused |
| SEC11 No session or wrong origin | Every address that the interface knows and an unknown one, with five methods each: without a session, from another origin, and without the CSRF token. The same for live events, and after signing out | All refused. Open live connections end with the session |

The limit of 60 minutes needs a clock that can be moved, so it is checked in `approvals.test.ts` and `protected.test.ts`, to the millisecond.

SEC12 is met since P15 B and was checked again here only for the audit log and the approvals. All of SEC01 to SEC14 follow in P20 B.

## What else P19 promises

Files are in `apps/backend/src` unless the path says something else.

| Requirement | Tests |
|---|---|
| Encrypted entries, complete and in order | `audit/audit.test.ts` |
| Changed, missing, invented and moved entries | `audit/audit.test.ts`, `acceptance.test.ts` (changed while the office was closed) |
| 90 days, also with a wrong clock | `audit/audit.test.ts`, `supervision/approvals.test.ts` |
| No passwords, keys, messages or words of files | `audit/office.test.ts`, `api/security.test.ts`, `acceptance.test.ts` (every file of the data folder, a backup, the terminal and the page) |
| Sign-in, limits of attempts, password | `api/app.test.ts`, `api/password.test.ts`, `api/session.test.ts`, `auth/auth.test.ts` |
| Exact, expiring and single-use approvals | `supervision/approvals.test.ts`, `tasks/protected.test.ts`, `acceptance.test.ts` |
| Permission or file taken away | `revocation.test.ts`, `tasks/protected.test.ts`, `acceptance.test.ts` (while the model works) |
| Missions stay inside the limits of who gives the work | `agents/permissions.test.ts`, `revocation.test.ts`, `tasks/protected.test.ts` |
| Pause and the end of a session | `supervision/supervision.test.ts`, `tasks/protected.test.ts`, `acceptance.test.ts` (signing out, changing and resetting the password) |
| Forced stops | `restart.test.ts`, `acceptance.test.ts` |
| Restoring, and the log that goes on | `audit/record.test.ts`, `backups/backups.test.ts`, `restart.test.ts`, `acceptance.test.ts` |
| Security Center only for the CEO, live and complete | `api/security.test.ts`, `securityCenter/securityCenter.test.ts` |
| English and Portuguese | The tests in `apps/frontend/src/i18n` and `apps/frontend/src/security` |

## Do the tests notice a broken control?

Ten controls were removed one at a time in a copy, and the tests had to fail. They are the digest of a decision, using an approval up, its session, its end when signing out, the CSRF token, the origin of live events, the end of live events when signing out, stopping the model in a pause, the entry for a request that a restore ends, and the count of missing entries. Nine were noticed, two of them only after a check was added to `acceptance.test.ts`. The tenth, closing live events when signing out, changes nothing that can be seen: a second safeguard checks every session before each message, and has closed the connection by then.

## Reliable tests

| Cause | What was seen | What changed |
|---|---|---|
| One worker for each thread of the processor, while hashes of 128 MB and whole offices run | `password.test.ts` passed its limit of 5 s. Its slowest test took 2.7 s with three workers, 4.5 s with six and more than 5 s with the usual number | At most four workers, and 20 s for the two files with the most hashes |
| Since P19 E, open pages hear of a new audit entry one second later. Three tests counted or compared all messages, so they failed when they took longer than that second | Seen once in `events.test.ts`. With shorter delays also in `supervision.test.ts` and `conversations.test.ts` | They leave out this one message. It has its own test in `api/security.test.ts` |

Password hashing, limits of attempts and the office itself were not changed.
