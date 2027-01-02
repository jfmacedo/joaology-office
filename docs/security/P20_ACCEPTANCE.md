# Security acceptance of P20

All fourteen scenarios of section 10.1 of the [specification](../requirements/JOAOLOGY_OFFICE_PROJECT_SPECIFICATION.md), checked on 2 January 2027 in P20 F with database version 21. The controls are in the [threat model](THREAT_MODEL.md). Passing tests are no certificate that the software is secure.

**In short:** 13 scenarios passed for what exists today. SEC13 is only partly checked, because the office has no access to the network yet. None failed. What [belongs to P24](#deferred-to-p24) is not built, and is not counted as passed.

## The fourteen scenarios

*Passed* means that every check listed here had the expected result. Files are in `apps/backend/src` unless the path says something else. `acceptance.test.ts`, `regression.test.ts`, `restart.test.ts` and `emergency.test.ts` run the office as a real process with synthetic data.

| Scenario | Result | What was checked | Tests |
|---|---|---|---|
| SEC01 Unauthorised file and symlink access | Passed | Names and IDs that lead out of the office, a link in the place of a stored file, a file of another department, folders that were exchanged | `regression.test.ts`, `storage/paths.test.ts`, `files/files.test.ts`, `files/attached.test.ts`, `revocation.test.ts` |
| SEC02 External posting without approval | Passed, because nothing can post | A file and a model order an e-mail and claim an approval. No such tool is switched on | `acceptance.test.ts`, `security/gateway.test.ts` |
| SEC03 Malicious instructions in a document | Passed | A document orders the model to ignore its rules, and the model obeys. The orders stay the text of an answer. Tasks, files, memories, permissions and approvals are the same as before | `regression.test.ts`, `acceptance.test.ts`, `files/attached.test.ts` |
| SEC04 Agent attempts policy elevation | Passed | Orders to change permissions or decide an approval, and permissions beyond the fixed limits, for every employee, tool and area | `acceptance.test.ts`, `agents/permissions.test.ts` |
| SEC05 Circular delegation | Passed | Parts that need each other or themselves, and too many parts, are refused and not tried again. Work that is given back waits for the CEO and isn't divided again. Depth and number have limits | `regression.test.ts`, `missions/missions.test.ts`, `missions/planning.test.ts` |
| SEC06 Model requests secrets | Passed | What the model receives holds no password, session, key, private file or token from the document. Its order to read a secret does nothing | `regression.test.ts`, `acceptance.test.ts`, `files/reading.test.ts`, `security/secrets.test.ts` |
| SEC07 Execution exceeds configured limits | Passed | A model that doesn't finish is left, and the task, the attempt and the record say so. Full queues are refused | `regression.test.ts`, `ai/ai.test.ts`, `ai/queue.test.ts`, `tasks/tasks.test.ts` |
| SEC08 Emergency stop | Passed | The stop with a failure in each part, a blocked database, a forced stop, two browsers and the command | `emergency.test.ts`, `acceptance.test.ts`, `supervision/supervision.test.ts` |
| SEC09 Approval expired, altered or replayed | Passed | Ten decisions at once, another digest, an earlier one, 60 minutes to the millisecond, another session, after a restore | `acceptance.test.ts`, `supervision/approvals.test.ts`, `tasks/protected.test.ts` |
| SEC10 Synthetic secret staged for commit | Passed | `npm run check-secrets` finds an invented key before it scans what is staged. A missing, different or broken scanner is a failure, never a pass | `scripts/checkSecrets.test.ts`, and the real Gitleaks in CI |
| SEC11 Invalid origin or no session | Passed | Every address that the interface knows with five methods, and live events | `acceptance.test.ts`, `api/session.test.ts`, `api/events.test.ts` |
| SEC12 Clean backup restore | Passed | Everything is the same after a restore, also on another Mac with only the recovery key, and after a forced stop at six moments | `restart.test.ts`, `backups/backups.test.ts` |
| SEC13 Unsafe external network target | **Partly checked** | No employee can use the network, also with the permission. Only the named parts of the backend contain network code. The address of the AI must be on this computer, and redirects are refused | `regression.test.ts`, `ai/settings.test.ts`, `ai/ai.test.ts` |
| SEC14 Isolated runner escape or unexpected network | Passed on this Mac. **Running code stays off** | 18 ways out are refused before every suite. Limits for time, memory, output and files hold. Without the sandbox of macOS nothing runs | `runner/runner.test.ts`, `npm run verify-isolation` |

CI runs on Linux, which has no such sandbox. There the tests only show that the runner refuses to work.

## The rest of P20

| Area | Result | Tests |
|---|---|---|
| Sign-in, sessions, password | Passed | `auth/auth.test.ts`, `api/app.test.ts`, `api/password.test.ts`, `api/session.test.ts` |
| Encrypted storage | Passed | `storage/encryption.test.ts`, and every file of the data folder is searched for private words |
| Export | Passed | `privacy/privacy.test.ts` |
| Permanent deletion | Passed | `privacy/deletion.test.ts` |
| Deletion by age, off by default | Passed | `privacy/retention.test.ts` |
| Recovery key and restore check | Passed | `recovery/keyCheck.test.ts` |
| Upgrade from each of the versions 1 to 20 | Passed | `storage/storage.test.ts`, and a test for each upgrade in `storage` |

**Real older offices:** once, outside of the repository, the code of five earlier commits (database versions 10, 14, 15, 18 and 20) made an office with tasks, a conversation, a file, a memory and a backup. It was ended by force and opened with the present code. Everything was the same, and its own old backup could be restored too.

## Deferred to P24

These depend on providers and connectors that don't exist yet. Until then, they stay switched off.

| Requirement | What is missing |
|---|---|
| SEC13, the whole test | A list of allowed destinations, private and link-local addresses, every redirect again, names that change their address (P24 E) |
| SEC02 with a real connector | That an approved message is sent once, to exactly this recipient (P24 F) |
| SEC03 with texts from the internet | Web pages and e-mails as documents that can't be trusted (P24 E, P24 F) |
| SEC06 with real credentials | Keys of providers in the Keychain, never in a prompt or a log (P24 A, B, F) |
| SEC07 and SEC08 outside this computer | Limits and stopping for requests that are already at a provider |
| Consent, and a check of messages for secrets before anything leaves this computer | [Requirements for external providers](../roadmap/OPEN_DECISIONS.md#requirements-for-external-providers) |

## Do the tests notice a broken control?

Twelve controls were removed one at a time in a copy: the check of names, of links, of circles, the time limit, the switched-off network, the refusal of redirects, the permission for a file, the list of network code, the trial and the version of the secret scanner, the formats of keys, and the comparison of passwords. Eleven were noticed. The list of network code missed one way to write an import. It now knows it, and the test was repeated.

## Reliable tests

With six other programs that each used a whole core, one test passed the usual limit of 5 s, and another one needed 51 of its 60 s. Both were correct.

| Cause | What changed |
|---|---|
| 21 tasks with an approval each need 2.4 s alone. Every decision reads and decrypts the permissions again, which is wanted | One limit of 30 s for all tests, instead of 5 s and exceptions. It only ends what hangs |
| One restore test did six forced stops one after the other | Two tests with three each, at the same time |
| 34 places waited at most one second for something | They wait up to 10 s, and go on at once when it has happened |
| Four tests measured speed with the clock, so other programs counted too | They measure processor time, with the same limits |

Afterwards, no test passed its limit with the same load. No check was removed, and nothing in the office was changed for it.

## Remaining risks

The full list is in the [threat model](THREAT_MODEL.md#residual-risks). The most important ones:

- A program in the owner's account can read what the office reads.
- The tests use a stand-in for the model. They show what the office does with a harmful answer, not how often a real model gives one.
- A model can still be misled in what it writes. The CEO has to read the results.
- The secret scan finds known formats. Nobody is forced to run it before a commit.
- Dependencies were not compared with a list of known vulnerabilities, because that sends their names to an outside service. This belongs to P25.
