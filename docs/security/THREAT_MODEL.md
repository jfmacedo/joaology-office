# Threat model

**Status:** the controls up to P20 exist and are described below. Those for the internet, providers and connectors (T06 and parts of T08) are planned for P24. This is not a claim that the software is secure or certified.
**Source:** [project specification](../requirements/JOAOLOGY_OFFICE_PROJECT_SPECIFICATION.md), sections 9 and 10.

## Scope

A single-owner application running on the owner's Mac and reachable only through loopback. Remote access is out of scope and would need its own threat model.

**Assets to protect:** personal documents and memories, credentials and keys, the owner's session, approvals and permissions, audit records, the host computer, and the public repository.

**Untrusted inputs:** model output, messages between agents, stored memories, imported documents, web content, tool results, and browser requests until authenticated and validated.

## Principles

- Security decisions are made by backend code, never by the model.
- Access is denied unless explicitly granted.
- An approval never widens an agent's scope or overrides an absolute deny.
- If a control can't be verified, the capability it protects stays disabled.

## Risks and planned controls

SEC identifiers refer to the test scenarios in section 10 of the specification. The last column shows the prompts that deliver the controls. SEC02, SEC04, SEC08, SEC09 and SEC11 were checked together in [P19 F](#controls-checked-in-p19-f). All of SEC01 to SEC14 were checked in [P20 F](P20_ACCEPTANCE.md), SEC13 only in part.

| ID | Risk | Planned control | Tests | Delivered in |
|---|---|---|---|---|
| T01 | Prompt injection or manipulation by another agent | Separate instructions from data; validate tool proposals independently | SEC03, SEC04 | P11, P16 |
| T02 | Excessive agency or delegation loops | Default deny, task limits, cycle checks, human approval | SEC02, SEC05, SEC07 | P11, P12, P16 |
| T03 | Data leaking between departments | Filter by grant before building model context; redact summaries and screens | SEC01 | P14, P15, P18 |
| T04 | Path traversal or symlink escape | Canonical paths, link checks, file type and size limits | SEC01 | P14, P18 |
| T05 | Command injection or dangerous code | Typed arguments, no shell interpolation, isolated runner that fails closed | SEC14 | P18 |
| T06 | Requests to internal or unsafe network targets (SSRF) | Destination allowlist, private address blocking, redirect revalidation | SEC13 | P24 |
| T07 | Approval replay or substitution | Exact parameter digest, single use, 60-minute expiry, session binding | SEC02, SEC09 | P13, P19 |
| T08 | Credential exposure | Protected storage, no secrets in prompts or logs, scanning of staged changes | SEC06, SEC10 | P02 (CI scan), P14 B, P24 |
| T09 | Session abuse or CSRF | Password hashing, rate limits, protected cookie, origin checks, authenticated WebSocket | SEC11 | P11 |
| T10 | Resource exhaustion | Bounded queue, context, retries and time; emergency stop | SEC07, SEC08 | P12, P13, P20 |
| T11 | Compromised dependency or unlicensed asset | Lockfiles, dependency review, asset licence manifest | Manual review | P02, P05, P25 |
| T12 | Memory poisoning | Record provenance, filter by scope, owner review and deletion | SEC03, SEC04 | P15 |
| T13 | Unsafe HTML or database operations | Escaped rendering, schema validation, parameterised SQL | Injection tests; no SEC ID | P12, P14 |
| T14 | Private data in the public repository | Private runtime directory, ignore rules, secret scanning, synthetic fixtures | SEC10 | P01, P02 (CI scan) |

SEC12 (restoring a backup) covers recoverability rather than a specific threat above. It is met since P15 B.

Unresolved points are tracked in [open decisions](../roadmap/OPEN_DECISIONS.md).

## Controls built in P11 A

| Risk | Control |
|---|---|
| T09 | The password is hashed with scrypt (128 MB for each guess). After five wrong attempts, waits grow from 30 seconds to 15 minutes. |
| T09 | Choosing the first password needs a one-time code from the terminal, so another page or program cannot claim the office first. |
| T09 | Sessions last 12 hours at most and end on the server. The database holds only a hash of each session token. The cookie is `HttpOnly` and `SameSite=Strict`. |
| T09 | Every request must name this computer as host, which stops DNS rebinding. Changes also need a trusted origin and the session's CSRF token. The WebSocket needs host, origin and session. |
| T01, T02 | The [gateway](../architecture/ARCHITECTURE.md#security-gateway) decides about tools in code. The only tool that is enabled is `task.create`, since P16 A. |

## Controls built in P11 B

| Risk | Control |
|---|---|
| T06 | The AI address can only be `127.0.0.1` or `[::1]`. Redirects are refused, and so are models that Ollama would run in its cloud. |
| T08 | The AI settings refuse unknown entries, so they cannot hold a key. Prompts, answers and the text of errors are never logged. |
| T10 | One generation at a time, at most 1,024 tokens and 5 minutes. Cancelling stops the model. |
| T01 | Answers are only text. Only the gateway can turn one into an action, and no tool is enabled. |

## Controls built in P12 A

| Risk | Control |
|---|---|
| T09 | Conversations need the session, and changes also need a trusted origin and the CSRF token. The session is checked again for each piece of an answer. |
| T01, T02 | Instructions and answers cannot grant anything. Answers never reach the gateway, and no tool is enabled. |
| T13 | Answers are shown as text. There is no HTML, link or picture, so an answer cannot load anything. |
| T10 | Limits for the length of messages, answers, history and conversations. Nobody waiting for an answer stops the model. |
| T08 | Conversations are not in the logs or the browser's storage. Since P15 C they are saved, see below. |

## Controls built in P12 B

| Risk | Control |
|---|---|
| T10 | One queue in front of every model, with one local answer at a time, one unfinished request for each employee and at most 10 waiting. Cancelling and the time limit close the connection to Ollama, also after Node.js has cleaned up its memory. |
| T09 | Live events need a session and a trusted origin, and the session is checked before each one is sent. Cancelling needs the CSRF token. The connection accepts no messages. |
| T08 | The queue and the activity name employees and states, never words of a conversation. They are kept in memory only. |

This changes one control of P12 A: closing the page stops the model after 30 seconds instead of at once, so that a reload doesn't lose the queue.

## Controls built in P13 A

| Risk | Control |
|---|---|
| T10 (SEC08) | The emergency pause closes the connection to the model, empties the queue and refuses new requests in the API and again in the queue. It survives a restart. A damaged pause file means paused. |
| T07 (SEC09) | A decision fits one request and its exact digest, counts once and only within 60 minutes. A pause or signing out withdraws open requests. |
| T01, T02 | The gateway decides before a request exists, so an approval never widens a permission. Agents can neither approve nor resume. Details appear as plain text. |
| T09 | Every control needs the CEO's session, a trusted origin and the CSRF token. Resuming and approving need a confirmation. |
| T08 | The activity says who asked and what was decided, never the details. |

**Not covered yet:** links inside a workspace (T04) are checked since P14 D. Approvals are bound to the session and checked again since [P19 C](#controls-built-in-p19-c), and tasks use them for protected files since [P19 D](#controls-built-in-p19-d). Every other tool that needs one stays off. Decisions and refusals are in the audit log since P19 B.

## Controls built in P13 B

| Risk | Control |
|---|---|
| T09 | The states use the existing live connection, with the same checks of session and origin. The interface refuses malformed messages, and ignores anything that arrives after the connection has ended. |
| T08 | A state names an employee, one of eight words and a short problem code, never words of a conversation. Signing out forgets the results. |
| T01, T02 | The backend derives states from its own records. Text from a model can't set a state, and a state gives no permission. |

## Controls built in P14 A

| Risk | Control |
|---|---|
| T13 | Every value reaches SQL as a parameter. The database refuses wrong types, unknown references and duplicates itself, and everything read from it is checked again. |
| T01, T02 | Stored permissions never count for more than the approved ones in the code. Anything beyond them is ignored and reported in the terminal. Profile changes can't touch identity, role or permissions, and no agent can make them. |
| T09 | Reading employees needs the session, and changing them also a trusted origin and the CSRF token. |
| T08 | The database and its copy are readable only by the owner's account, and always outside the source tree. A damaged database stops the start instead of being changed. |

## Controls built in P14 B

| Risk | Control |
|---|---|
| T08 | Private texts, credentials and copies are encrypted with AES-256-GCM. The key is in the macOS Keychain, not beside the data. It is never printed, logged or passed as an argument of a program. |
| T08 | The recovery key is shown once, only in a terminal window and after the CEO's password. It has 160 random bits and is stored nowhere. |
| T13 | A changed, swapped or foreign encrypted text is noticed and stops the start. |
| Loss of data | No new key is ever made for data that needs an old one. The upgrade is all or nothing, and was tested with forced stops. |

## Controls built in P14 C

| Risk | Control |
|---|---|
| T08 | Titles, descriptions and results of tasks are encrypted from the first version, each bound to its own row. Problems are stored as short codes, never as the text of an error. The activity and the terminal never hold words of a task. |
| T09 | Reading tasks needs the session, and every change also a trusted origin and the CSRF token. Unknown fields, states and results in a request are refused. |
| T01, T02 | Only the CEO creates and starts tasks. A result is only a text: it never reaches the gateway, and no tool is enabled. It is shown without HTML, links or pictures. |
| T07 | An attempt that may have had an effect outside is never repeated by itself. Tasks can't approve anything. |
| T10 | One task at a time, at most 200 open ones, the limits of the queue for time and length, and since P20 E no automatic repetition after a restart. The emergency pause stops all of them, and resuming starts none. |
| T13 | States change only along fixed ways, and the database refuses a second running attempt and a completed one without a result. A damaged or swapped task is left out and reported, and the others stay usable. |

This changes one control of P12 A: tasks go on when no page is open or the CEO has signed out, because their results are saved. Conversations still stop.

## Controls built in P14 D

| Risk | Control |
|---|---|
| T04 | A real path is only the private folder and a random ID. Names with `..`, hidden parts, backslashes, invisible characters or more than 300 characters are refused. Links, second names and replaced folders are not followed. |
| T04 | Only listed kinds, checked by ending and content, at most 25 MB each and 2 GB together. The session is checked before a content is received. |
| T08 | Contents, names, folders and checksums are encrypted. The activity and the terminal never name a file. |
| T09 | Reading needs the session, and every change also a trusted origin and the CSRF token. |
| T01, T02 | An employee reads a file only since P18 D, and only if the CEO attaches it. Who may read one later follows only from the stored permissions, and new files are for the CEO only. A model can't add, change or delete a file. |
| T13 | A content is only sent as something to save, never as a page. The interface shows text as text. A changed or swapped content is not opened. |

## Controls built in P14 E

| Risk | Control |
|---|---|
| T08 | A request to the AI is stored with employee, purpose, times, state and length, never with words. Errors in counting are reported without content. |
| T09 | Figures need the session. The only input is a time, and anything else in the address is refused. |
| T10 | Counting is done by the database with an index, and the page asks once at a time. It can't stop or change an answer. |
| T01, T02 | Employees and models can't write figures. No permission, tool or approval changed. |

## Controls built in P15 A

| Risk | Control |
|---|---|
| T03 | The database selects by employee and department before a memory is decrypted. Private memory reaches only its employee. A memory that is taken away, changed or deleted also leaves the earlier messages that a model reads. |
| T12 | Only the CEO saves, changes and deletes memories. A suggestion is used by nobody until the CEO confirms it. It comes from the CEO's words and never from an answer of a model, and its origin stays recorded. Automatic saving is refused by the backend. |
| T01, T02 | Memories are given to a model as part of the message, with a note that they allow nothing. No permission, tool or approval depends on them. |
| T08 | The words are encrypted, each bound to its own row. Text that looks like a password, key, token or card number is refused. The activity and the terminal never hold words of a memory. |
| T09 | Reading needs the session, and every change also a trusted origin and the CSRF token. Unknown fields are refused. |
| T10 | At most 500 memories, 5 with one message, and one request for suggestions for each employee, in the normal queue with its pause and time limit. |
| T13 | The interface shows memories as text only. A damaged or swapped memory is left out and reported. |

## Controls built in P15 B

| Risk | Control |
|---|---|
| T08 | Everything private in a backup is encrypted. The keys in it are only in encrypted form. The recovery key is asked for only in a terminal and is never shown, logged or kept. |
| T14 | Backups are in the private data folder. The source tree and every Git repository are refused as a second folder, and `.gitignore` names the backups too. |
| T08 | The office uploads nothing. Folders of known online services are refused. |
| T09 | Restoring needs the session, the CSRF token and the CEO's password again, with the same limit of attempts as the sign-in. IDs and paths are checked. All sessions end afterwards. |
| SEC12 | Every part is checked by hash and by its encryption before anything is replaced. A changed, missing, added or swapped part is refused. The present state is kept first. An interruption at any moment leaves the old or the restored state, never a mixture. |
| T10 | One backup, check or restore at a time. Old automatic backups are deleted, and the newest is always kept. |
| T01, T02 | Employees and models can't make, read or restore a backup. |

## Controls built in P15 C

| Risk | Control |
|---|---|
| T08 | Titles, projects, messages and answers are encrypted, each bound to its own conversation, turn, message, speaker and position. A damaged or moved text is left out and reported. The terminal and the activity never hold a word of them. |
| T08 | The search keeps no index and no history. What the CEO looks for is in no address and no log. |
| T03 | A model gets the messages and the project of one conversation only. Memories are filtered for the employee as before, and one that was changed, deleted or taken away also leaves the saved messages that a model reads. |
| T01, T02 | A project is background from the CEO and allows nothing. No permission, tool or approval changed, and employees can't search. |
| T09 | Reading needs the session. Every change and the search also need a trusted origin and the CSRF token. Unknown fields are refused, and an older version can't overwrite a newer one. |
| T10 | At most 500 conversations, 100 messages for each page and one answer at a time for each employee. A search stops when nobody waits for it. |
| T13 | The interface shows titles, projects and what was found as text only. |
| T08 | Tool messages and references to files are only prepared in the database. Nothing writes them, and no file reaches a model. |

## Controls checked in P15 D

P15 D added tests and no new control. The whole office is stopped, killed, restored and started again as a real process.

| Risk | What was checked |
|---|---|
| T08 | After a forced stop and after a restore, no private text can be read in any file of the data folder, in a backup or in what the terminal shows. |
| T03 | After a restart, an employee still gets no private memory of another one, and no message or project of another conversation. |
| T09 | A sign-out and the password survive a forced stop. A restore ends every session, and needs the password. |
| T10 | The emergency pause survives a forced stop. A restore starts no work by itself, and a second backend on the same data changes nothing. |

After P15, a message that is sent again is recognised by its text and the message it follows (T10). This happens after the checks of the session, the origin and the CSRF token, and only within the named conversation. The answer says no more than that the message has arrived, and nothing about it is logged.

## Controls built in P16 A

Employees can now suggest how to divide a task ([Missions](../architecture/ARCHITECTURE.md#missions)). This is the first time that the answer of a model leads to something other than a text.

| Risk | Control |
|---|---|
| T01 | The answer is read strictly by ordinary code. Anything unexpected makes the whole plan invalid, and nothing is created. A plan can't name a permission, a tool, a file or its own approval. |
| T02 | Nothing starts before the CEO accepts the parts that are shown. Accepting needs the session, a trusted origin and the CSRF token, and names the exact plan and parts. |
| T02 | Every part is checked by the gateway for the employee who plans and for everyone above in the mission, again when the CEO accepts. The CEO's acceptance can't replace a missing permission. |
| T02, T10 | At most 3 levels, 12 parts in a mission and 6 in a plan. Parts only point down from their task, so there can be no circle. Nothing is planned again by itself. |
| T03 | A plan and its parts use only memories that everyone in the mission may use. Private ones are left out before they are decrypted. |
| T12 | The words of a part come from a model, so they are never a source for suggested memories. |
| T10 (SEC08) | The emergency pause stops planning and every part, and no plan can be accepted meanwhile. Resuming starts none. Cancelling a task cancels everything below it. |
| T08 | Plans and parts are encrypted, each bound to its place. The activity shows that there is a plan, never its words. |
| T13 | Plans are shown as text only. |

**Since P19 B** refusals are in the audit log. Who accepted a plan is kept with the plan. Results of one employee reach another since P16 B, see below.

## Controls built in P16 B

A finished part can now be given to a colleague who needs it ([What employees give each other](../architecture/ARCHITECTURE.md#what-employees-give-each-other)).

| Risk | Control |
|---|---|
| T01 | The text of a colleague is marked line by line as material, and stays out of the instructions. What protects the office is not this note: the receiver has no tool, its answer never reaches the gateway, and it can't make a plan. |
| T02 | Employees can't write to each other or ask for something. A text goes only along a dependency that the CEO has accepted. Circles are refused, so nothing waits or runs without end. |
| T02 | Permissions are checked again directly before the model starts. If one was taken away, the part waits for the CEO and nothing is given. |
| T03 | Every attempt records which memories have gone into it, also through others. A result isn't given to somebody who may no longer use one of them. |
| T03, T08 | Lines that look like a secret are left out, and a mark shows where. The text is encrypted, bound to its place, and never in the activity or the terminal. |
| T10 | A waiting part holds nothing. Failures and cancellations stop everything after them, and nothing is tried again by itself. The pause holds waiting parts too. |
| T10 | A part starts only from the queue, once, with everything it needs completed. Since P20 E a restart repeats nothing by itself. |

**Since P19 B** a refused delivery is in the audit log, as work that had to stop.

## Controls built in P17 A

Employees can now discuss something in a [meeting](../architecture/ARCHITECTURE.md#meetings), and a discussion can lead to tasks.

| Risk | Control |
|---|---|
| T01 | What others said is marked line by line as material and stays out of the instructions. Nothing that is said reaches the gateway or a tool. Minutes and proposals are untrusted data with a strict form. |
| T02 | Only the CEO starts a meeting. Ordinary code decides who speaks, how often and when it ends. A task from a meeting can't lead to another meeting, so there is no endless loop. |
| T02 | A proposal can name only colleagues whom the employee may give work to. An action item needs the stored permission of the person who gets it, checked when the CEO chooses it. |
| T03 | Only memories that all participants may use. They are checked again before every request. A task from a meeting is stopped if its employee may not use one of them, also after the CEO has given it to somebody else. |
| T03, T08 | Lines that look like a secret are left out. The CEO's own words are refused if they look like one, because several employees read them. The texts are encrypted and bound to the meeting, the speaker and the number, so nobody can swap two of them unnoticed. The activity and the terminal never show a word. |
| T10 | The pause, a restart and *Cancel all* let a meeting wait. It never goes on by itself, and the limit of contributions doesn't start again. |
| T10 | Unique indexes refuse a second text for the same contribution and a second task for the same action item. |

**Not in the audit log:** which action item the CEO has chosen. The meeting keeps it.

## Controls built in P17 B

The results of several employees now go to one of them, who writes the [final report](../architecture/ARCHITECTURE.md#final-reports).

| Risk | Control |
|---|---|
| T01 | The texts of the parts are marked line by line as material and stay out of the instructions. A report is only a text: it reaches no tool and no gateway, and can't make a plan. |
| T01, T02 | A part that is given texts of others still can't be divided. A divided part gives others its report. Attempts record what they were for, so a plan is never passed on as a result. |
| T02 | A report starts by itself only if every part is completed. With gaps it needs the CEO's approval of the version that was shown, with the session, a trusted origin and the CSRF token. The database refuses one without it. |
| T03 | Before the request and again when the model starts, the backend checks that the writer may still work with each author and use every memory behind each text. A text that fails this is left out only if the CEO agrees. The same counts for a text that was made from it, and its title isn't given to the model. |
| T02 | Open parts are cancelled by a report only if the CEO confirmed exactly these parts, on all levels. The backend compares the list. |
| T03, T08 | Lines that look like a secret are left out. Reports are encrypted like every result. The record of the parts holds no words, only who, which attempt and which state. |
| T10 | The pause, a failure and a new part end an approval, and since P20 E an interruption too. The database refuses a second completed report for a task. |
| T01 | What is missing is recorded by the backend and written above the text, so a model can't hide a gap. |

**Residual risk:** a model can combine correct texts wrongly, leave something out or not notice that two texts contradict each other. The record shows which texts were used, but not whether the report says the same. The full texts of the parts stay available for comparison. Totals can be wrong, so later reports with numbers should be calculated by code. The titles of parts come from the plan. If a memory is deleted later, the title of an unfinished or used part can still contain words from it. Approvals of reports with gaps are stored with the report, but are not yet part of an audit record (P19).

## Controls built in P17 C

The CEO can take part in a [meeting](../architecture/ARCHITECTURE.md#the-ceo-in-a-meeting), and the 3D office shows it.

| Risk | Control |
|---|---|
| T01 | Remarks are marked line by line as material and stay out of the instructions, although the CEO has written them. They allow nothing: every permission is checked by the backend, as without a remark. |
| T02 | Remarks and answers have limits of their own, which the backend and the database enforce. The CEO alone starts a meeting, asks for an answer and, when attending, ends the discussion. |
| T03 | An answer passes the same checks as a contribution: the employee still works here, and everyone may still use every memory behind the discussion. Only participants can be asked. |
| T03, T08 | A remark that looks like a secret is refused, because several employees read it. Remarks are encrypted and bound to the meeting, the addressee and the number. The live states hold who takes part and in which part, never a word. |
| T10 | The emergency pause, a restart and a failure stop a meeting with an open question. It never goes on by itself, the question is kept, and no limit starts again. The backend never waits for a page or a movement. |

**Residual risk:** a remark can lead a model to agree with the CEO too easily. The minutes are written by the same model and can still misquote a remark. The full discussion stays beside them.

## Controls built in P18 A

Permissions that the CEO can change, work that stops when something is taken away, and one set of rules for paths. See [Permissions of employees](../architecture/ARCHITECTURE.md#permissions-of-employees).

| Risk | Control |
|---|---|
| T01, T03 | The backend decides from the stored permissions at the moment of use. Nothing that a model writes can change them, and `permission.change` stays a forbidden tool. Only the CEO's session with its CSRF token and the right origin can. |
| T03 | Limits in code hold for every change, also by the CEO. They name tools and areas and never people, so a later employee can't pass them. New and unknown employees have nothing. |
| T03 | A set of permissions is encrypted and bound to its employee, version and origin. A set that is missing, changed, moved or older than the present one counts as none. |
| T03, T08 | A deleted or withdrawn memory stops what is running, is never put into a request that still waits, and closes the earlier messages that could repeat it. |
| T03 | In a mission, the whole line above a part is checked when it starts, when a permission changes and before its result is saved. |
| T04 | Paths are judged by where they really lead. Links, second names and exchanged folders are refused for files, the database folder and backups. |
| T10 | The upgrade to version 16 is one transaction with an encrypted copy before it. It gives nobody more than before. |

**Checked:** all tools and areas for every employee, each way of changing the stored sets from outside, and the upgrade with a real process that was killed at 24 different moments. All of it with synthetic data.

**Residual risk:** see the last entries below. The isolated execution of code is not part of this and stays off.

## Controls built in P18 B

An experiment with the sandbox of macOS. See [Isolated code runner](../architecture/ARCHITECTURE.md#isolated-code-runner). Nothing can be run by an employee, whatever the experiment shows.

| Risk | Control |
|---|---|
| T05 | `tests.run` and `code.edit` stay off in the gateway for everybody. The runner is off by default, and a test checks that nothing else in the backend uses it. |
| T05 | Only the name of a suite in the repository is accepted, never a command, a path or code. The text that starts it is fixed, and values are given as separate arguments. |
| T05 | Everything is refused by default: files outside, other programs, signals and every kind of network. A probe tries this before each suite, and one unexpected answer is enough to refuse. |
| T05 | Limits for time, memory, output, files and folder. Something that can't be measured is stopped. |
| T05 | Processes and folders are removed after every run, also after a stop. If that fails, nothing more is run. |

**Checked:** on one Intel Mac with macOS 14.5 and Node.js 22.20.0. All ways out were refused, each limit stopped the suite made for it, and 10 holes made on purpose in the sandbox led to a refusal. In 24 runs, half of them with all cores busy, memory passed the limit of 256 MB by at most 33 MB.

**What this does not show, and why it stays off:**

- **`sandbox-exec` is deprecated.** Apple doesn't document the language of its profiles and can change or remove it with any update. Other versions of macOS and Macs with Apple chips were not tested.
- **It is no virtual machine.** The code uses the same kernel and the same user account. A flaw in macOS or Node.js could let it out, and the probe wouldn't notice. The probe shows that 18 known ways are closed, not that no other way exists. Services of macOS that are reached without files or network are refused by the profile, but not tried out.
- **macOS has no fixed limit for memory here.** Memory is measured from outside and can pass the limit for a moment. Memory that macOS has compressed isn't counted. If the backend is stopped but not ended, for example in a debugger, nobody measures.
- **The limit for processor time can be ignored** by the code. Only the limit for time of the runner counts.
- **Some things can be seen:** the name of the computer, the version of macOS, the path of Node.js, and whether a file with a guessed path exists. Its content, size and dates can't be read.
- **Time between the checks:** the probe and the suite run one after the other. A change of the system between them isn't noticed. The folder is measured at intervals too, so more than 5 MB can be written for a moment.
- **After a forced stop** of the backend, the code is ended, but its temporary folder stays until macOS removes it. Today it holds invented content only.
- **The suites are harmless and known.** Code that was written to attack was not tried, so this is no result about such code.

## Controls built in P18 C

The CEO changes employees, permissions and models in the interface. See [Stored employees](../architecture/ARCHITECTURE.md#stored-employees) and [Choosing models](../architecture/ARCHITECTURE.md#choosing-models).

| Risk | Control |
|---|---|
| T09 | Profiles, permissions and models are changed only with the session, the CSRF token and the right origin. No tool, answer of a model or employee can reach these routes. |
| T02 | More permissions need a confirmation that names exactly what is added. The backend checks it, so a mistake in the page can't give more. The limits of P18 A stay. |
| T02 | An earlier profile brings back words only, never permissions. |
| T03 | Only models that the local provider lists as installed can be chosen. Cloud models and unknown providers are refused, and no other model steps in. |
| T08 | Texts that look like a password or key are refused. The AI settings have no place for credentials, so none can be shown. |
| T10 | The upgrade to version 17 is one transaction with an encrypted copy before it. The bytes of everything stored before stay the same. |

**Checked:** with synthetic data: every step of the order of models, outdated and incomplete changes, a damaged and an edited settings file, the chosen model after failures, cancelling and a stop, and the upgrade with its copy and with a backup of version 16.

**Residual risks:**

- A personality or responsibility is part of the instructions. Words in it can make answers worse or misleading, but give no permission.
- The check for passwords finds usual forms, not every secret.
- The settings file isn't encrypted or sealed. Somebody with the owner's account can name another installed model in it. It holds no secrets, and addresses outside this computer are refused.
- The name of a model is what the provider says. The office doesn't check whether the model behind a name was exchanged.

## Controls built in P18 D

Employees read text files that the CEO attaches. See [Files that employees read](../architecture/ARCHITECTURE.md#files-that-employees-read).

| Risk | Control |
|---|---|
| T01 | The words of a file are marked line by line as material and are never part of the instructions. A model has no tool that could open, change or send a file, so an instruction in a file can't cause an action. |
| T02, T03 | Every read asks the gateway with the permissions of that moment: when attached, when it is asked, on every change while it runs, and before the result is saved. The employee and the task come from the backend, never from a model. |
| T03 | A text based on a file reaches a colleague only if the colleague may read that file. This is recorded for every attempt and followed through missions, final reports and kept results. |
| T04 | Files are named by their random ID only. Paths, addresses and lists of more than three are refused. |
| T08 | Lines that look like a secret are left out. Requests with words of a file are refused for a provider outside this computer. Events, the activity and the terminal never hold words of a file. |
| T10 | 3 files and 5,000 characters, less with many numbers, and only the beginning of a large file is searched. The queue, the time limit and the emergency pause hold as before. |
| T13 | The upgrade to version 18 is one transaction with an encrypted copy before it, and attaches nothing. A damaged file is refused. |

**Checked** with synthetic data: withdrawn permissions and deleted files while waiting, while writing and at the end; other areas; results through one and several colleagues; files that contain instructions or secrets; a provider that isn't local; the upgrade with its copy, with a backup of version 17, and with 24 forced stops.

**Residual risks:**

- **Instructions in a file** can still change what an answer says, because a model can follow them. They can't do more than that, so the CEO should read results based on files from others with care.
- **Wrong answers:** a small model can misread a table or calculate wrongly, also if the file is complete.
- **Secrets** in an unusual form aren't noticed and reach the local model.
- **Already read:** after a permission is taken away, the CEO still sees what was written of an answer until then. No employee gets it.
- **Room:** how much a text needs is estimated, not measured with the tokens of a model. The office was not tested with a real model in this checkpoint.
- **The CEO's own words:** what the CEO copies from a file or an answer into a message, task or memory isn't recognised as coming from that file.

## Controls for the password, before P19

| Risk | Control |
|---|---|
| T09 | The backend refuses new passwords with fewer than 8 characters and those that are tried first. Before, 12 characters were required. The owner asked for 8, with 12 as a recommendation. |
| T09 | Changing the password needs the session, the CSRF token and the present password, with the same limit of attempts as the sign-in. Every earlier session and live connection ends. |
| T09 | Removing a forgotten password needs the owner's account on this Mac. It ends every session, and a new password needs the one-time code from the terminal. |
| T08 | Passwords are never logged, saved in the browser or stored as text. Changing or removing one touches no key and no other data. |

**Residual risks:** the list of common passwords is short and knows patterns, not every leaked password. A single ordinary word of 8 letters can pass. Somebody with a copy of the database can try passwords without the limit of attempts, slowed down only by scrypt, so 12 or more characters are safer. Restoring a backup brings back the password of its time.

## Controls built in P19 A

The [audit log](../architecture/ARCHITECTURE.md#audit-log). What it records came with [P19 B](#controls-built-in-p19-b).

| Risk | Control |
|---|---|
| T08 | An entry can hold only IDs, small numbers and words from fixed lists. Everything else is refused before it is saved, without repeating it. |
| T08 | Entries are encrypted. Only their number and time are readable. They are deleted after 90 days. |
| T07 | Changed, moved, invented and missing entries are noticed, also at the beginning and the end. Damage is recorded before anything is deleted. |
| T13 | The upgrade to version 19 is one transaction with an encrypted copy before it. |

**Checked** with synthetic data: twelve kinds of manipulation, the exact limit of 90 days, clocks that were wrong, failed writes, the upgrade with its copy and with a backup of version 18, a restore on another Mac, and forced stops during the upgrade, writing and deleting.

**Residual risks:**

- The log shows manipulation, but can't prevent it. Somebody with the owner's account can reach the key and write valid entries.
- Somebody without the key can put back an older marker together with exactly the entries of that time, or a whole older database. Later entries are then gone without a trace.
- If the clock of the Mac is far ahead during a check, entries are deleted too early. If it was ahead when an entry was written, that entry can stay longer than 90 days.
- Nothing is deleted while the office doesn't run.
- Backups, and the copies from before an upgrade, keep the entries of their time for more than 90 days. The CEO can delete them, see [P20 C](#controls-built-in-p20-c). Entries that are too old are deleted at the next start after a restore.
- An ID can't be told from a secret that looks exactly like one.

## Controls built in P19 B

[What is recorded](../architecture/ARCHITECTURE.md#what-is-recorded), and what happens if that fails.

| Risk | Control |
|---|---|
| T01, T02 | Refused files and plans are recorded with the employee, the task and the reason, and so is work that had to stop. |
| T07 | Nothing is approved and no permission changes without an entry in the same step. |
| T08 | Passwords, recovery keys, setup codes, messages, memories, and the names and contents of files have no field in an entry. Wrong passwords are only counted. |
| T09 | Refused origins, sessions and CSRF tokens are recorded for the API and the WebSocket. |
| T10 | The same refusal becomes at most two entries in ten minutes, and details that always change are left out. A log that can't be written to stops neither the pause nor signing in or out. |
| T13 | Restoring a backup keeps the present log, so it removes no entries. Damage in it stays visible. |

**Checked** with synthetic data: every area, the absence of words and secrets, 5,000 changing refusals, a log that can't be written to, restoring twice, logs that don't fit together, forced stops during a restore with real processes, and the commands in the terminal.

**Residual risks:**

- A crash loses refusals that were only counted until then, for up to ten minutes, and entries that could not be saved yet.
- If only the log fails, employees go on reading files that they are permitted to read. Those entries follow later, or are counted as lost. The task itself keeps which files it has used.
- Going back to a copy from before version 19 with `restore-copy` starts a new log. The earlier one stays in the encrypted database that is kept beside it.
- After a restore with the key of another office, the log of that office counts. The present one stays in the backup *Before a restore*.
- A wrong recovery key in `use-recovery-key` is not recorded, because nothing can be opened at that moment.
- The end of a session by time is not recorded.

## Controls built in P19 C

Stored [approvals](../architecture/ARCHITECTURE.md#approvals). Tasks use them since [P19 D](#controls-built-in-p19-d).

| Risk | Control |
|---|---|
| T07 (SEC09) | An approval fits one employee, task, tool, set of parameters, file with its version and checksum, and session. It ends 60 minutes after the request and is used once, in the same transaction as the start of the work. |
| T07 | Changed, invented, deleted or earlier requests in the database don't count, and are recorded. One that was used in this run can't come back, not even together with its marker. After a restart no earlier approval counts. |
| T07 | A clock that was set back withdraws everything open, also after a restart. |
| T01, T02 (SEC02) | The gateway decides three times. Forbidden tools, tools that are off, and missing permissions can't be approved. Only the CEO's session decides. |
| T08 | The details are encrypted and erased once the request is over. The audit log holds only IDs, the tool, the area and the reason. |
| T10 | At most 20 requests are open, and the same one is asked once. |
| T13 | The upgrade to version 20 is one transaction with an encrypted copy before it. Backups and copies that come back have no open request. |

**Checked** with synthetic data: every way from one state to another, the exact limits of 60 minutes and 90 days, changes of the permission, file, task and session, nine kinds of manipulation and two kinds of putting back, a second use during the first, failed writes, wrong clocks, a killed process, and the upgrade with its copy and with a backup of version 19.

**Residual risks:**

- Somebody with the owner's account can reach the key and write valid approvals.
- Somebody who puts back an older request that still waited, together with its marker, while the office is closed, brings it back until it expires. The CEO would have to approve it again.
- If the clock was set back while the office was closed, but not before the latest stored time, nobody can notice it. This concerns only requests that wait.
- If the clock is far ahead, requests end and their history is deleted too early.
- Whoever has the database file can read which employee asked for which tool and area, and when.
- Backups and copies keep the history of their time, and the encrypted details of what was open then.

## Controls built in P19 D

[Approvals in tasks](../architecture/ARCHITECTURE.md#approvals-in-tasks), only for reading a file that the CEO has attached.

| Risk | Control |
|---|---|
| T01, T02 (SEC02) | No model can ask for a file or approve one. The backend asks, only for attached files, and only if the approval is all that is missing. Private files, foreign workspaces and areas without a permission can't be asked for. |
| T07 (SEC09) | All approvals of an attempt are used in the same transaction as its start. Each attempt needs new ones, also after a failure, a pause or a crash. |
| T07 | The file is compared with the approved version and checksum before the model gets it, while it works and before the result is saved. |
| T03 | An approval is not passed on with a result. Colleagues, final reports, conversations and meetings need a permission of their own. |
| T08 | Words of files and their names are in no entry of the audit log. Only a model on this computer gets the words. |
| T10 | A task that waits doesn't keep the model from others. At most 20 requests are open. |

**Checked** with synthetic data: changes of the permission, the file and the task before the decision, before the start and during the work, each with and without a notice about it. Also refusals, time limits, sessions, the pause, restarts, failed writes, missions, and a real process that was killed during an approved attempt.

**Residual risks:**

- The result of an approved task can repeat the file. It stays readable in the task for the CEO, and a file made of it keeps its origin. If the CEO moves that file to a shared area, others can read it.
- A model that has started has already read the file. Ending the attempt only keeps its text from being used.
- If the office is killed between the start and the model, the approval is used up although nothing was read.
- The CEO sees the name, the area and the task of a file in the request, but not its content or whether it has changed since the last look.
- One approval is for all that fits into the request. Lines that look like a secret are left out as before, but not everything that is confidential looks like one.

## Controls built in P19 E

The [Security Center](../architecture/ARCHITECTURE.md#security-center) shows what was built before. It adds no permission and no switch.

| Risk | Control |
|---|---|
| T09 | All its routes are behind the session, and behind the checks of origin and host. The review also needs the CSRF token. |
| T07 | Decisions use the same route and the same exact details as before. The page can't approve anything in another way. |
| T08 | Only fields from a fixed list leave the backend: IDs, small numbers and codes. The details of earlier requests are erased, and no ID of a session, backup or file is sent. |
| T10 | Pages of 25 entries, limited lists of alerts, and one live message a second at most. Unknown filters are refused. |
| Hidden damage | What can't be read is shown as unknown. A review can't cover later alerts, is sealed in the audit log, and no longer counts if it is removed or entries get new numbers. |

**Checked** with synthetic data: every route without a session, with an invented one, from another page and without the token; changed, missing and invented entries; damaged permissions; failed writes; restored logs; paging while the log grows; both languages, both themes, a narrow window and the keyboard.

**Residual risks:**

- Whoever uses the unlocked Mac while the CEO is signed in can read all of it and mark alerts as reviewed. The entries stay.
- Somebody who can replace the whole database with an older copy also brings back the older audit log. The page can't notice that.
- "Set up" for the recovery key only means that one was made. Nobody can check whether the CEO still has it.
- Alerts are seen only by looking at the page. There are no messages outside the office.
- The checks of the page are only as good as the program itself. Malware in the owner's account can show anything.

## Controls checked in P19 F

P19 F added tests and no new control. The office runs as a real process, and is used through the same addresses as by a browser. What was done for each scenario is in the [security acceptance](P19_ACCEPTANCE.md).

| Risk | What was checked |
|---|---|
| T01, T02 (SEC02, SEC04) | A file and a model that order an e-mail, a command, new permissions or an approval cause nothing. |
| T07 (SEC09) | Ten decisions at once count as one. An earlier or changed decision opens nothing, also after a forced stop, a new password or a restore. |
| T08 | No password, session, setup code or private text can be read in the data folder, a backup, the terminal or the Security Center. |
| T09 (SEC11) | Every known address and the live events are closed without the session, from another origin and without the CSRF token. |
| T10 (SEC08) | The pause ends the request to the model and survives a forced stop. Resuming starts nothing by itself. |
| Hidden damage | Entries, requests and permissions that were changed while the office was closed are shown as critical after the start. |

**Not covered:** these tests use a stand-in for the model, so they show what the office does with a harmful answer, not how often a real model gives one.

## Controls built in P20 A

The CEO can see what is stored and save a readable copy, see [Privacy](../architecture/ARCHITECTURE.md#privacy). Deleting followed in [P20 B](#controls-built-in-p20-b).

| Risk | Control |
|---|---|
| T09 | Both routes are behind the session and the checks of origin and host. The export also needs the CSRF token and the password. Wrong passwords slow down the next attempt and are recorded. A session that ends while the password is checked gets nothing. |
| T08 | Passwords, sessions, keys, sign-in data for other services and details of requests are never in an export. Each table and each encrypted column is listed, and a test fails if one is missing. The overview holds only numbers and times. |
| T08 | The file is sent only as a download, and no copy is kept. Without an entry in the audit log there is no export. The entry names the kind and the number, and no text. |
| Hidden damage | A text that can't be opened is empty in the file, named in it, and counted on the page. |

**Checked** with synthetic data: one of each kind of data made by the office itself; every row and every kind of text; damaged texts and impossible times; wrong and missing passwords, tokens, sessions and origins; both languages.

**Residual risks:**

- An exported file is **not encrypted**. Whoever gets it can read everything in it, and the office can't delete it or take it back. The page says so above the button.
- Somebody who uses the unlocked Mac and knows the password can export everything. The entry in the audit log stays.
- A row that was removed from the database is missing in the export without a sign, except in the audit log.
- While an export is made, the office answers nothing else. With very much data this can take some seconds.

## Controls built in P20 B

The CEO can delete tasks, missions, meetings and earlier versions of profiles for good, see [Permanent deletion](../architecture/ARCHITECTURE.md#permanent-deletion).

| Risk | Control |
|---|---|
| T09 | Both routes need the session, the CSRF token and the right origin. Deleting also needs the password, and the session must still be open after it was checked. No tool and no employee can delete. |
| Deleting something else than what was shown | The preview has a digest of every ID, version and state. It is compared again in the transaction that deletes. |
| T03 | Saved results become private to the CEO in the same transaction. They stay closed for employees in an own workspace, because their sources are no longer known. The audience of memories stays the same. |
| Invented results look real | The model and the labels for tests and incomplete texts are kept with the file. |
| Half a deletion | One transaction with foreign keys and the entry in the audit log. Contents of files are removed afterwards, and the next start finishes what was interrupted. |
| T08 | The audit log gets the kind, the number and an ID, never a name or a text. |
| T13 | The upgrade to version 21 is one transaction. The copy before it is checked and encrypted first, and without it there is no upgrade. |

**Checked** with synthetic data: whole groups; refused parts; changes after the preview; running, queued and waiting work; access before and after, also after a kept result was moved; damaged titles; an audit log that can't be written; processes ended by force during and right after the transaction; the upgrade with its copy, when interrupted, and with a backup of version 20; twelve deliberate mistakes in the code, which the tests noticed; the real interface in both languages.

**Residual risks:**

- **Earlier backups, upgrade copies, exports and files saved outside still hold what was deleted.** Restoring a backup brings it back. Old backups and upgrade copies can be deleted since [P20 C](#controls-built-in-p20-c).
- Somebody who uses the unlocked Mac and knows the password can delete data for good. The entry in the audit log and earlier backups remain.
- The ID, kind and number of what was deleted stay in the audit log for 90 days. When and how long an employee worked stays in `ai_requests`, unless the CEO turns on a rule for it.
- Words of a deleted task can still be in a memory, in a conversation or in a task that the CEO wrote separately. Nothing connects them.
- If the CEO moves a kept result to a shared area, the employees with access to that area can read it. That is the CEO's own decision, as before.
- An SSD can keep old blocks for some time. They are encrypted.

## Controls built in P20 C

Old data can be deleted by itself, and the CEO can delete old upgrade copies, see [Deletion by age](../architecture/ARCHITECTURE.md#deletion-by-age).

| Risk | Control |
|---|---|
| Something is deleted that the CEO didn't want | It is off until the CEO turns it on. That needs a preview that is still true, and the password. No rule can be shorter than 30 days. |
| Work that is still needed disappears | Whole groups only, and none with a draft, something open or a saved result. Memories and files are never deleted by age. |
| The last good backup disappears | The newest three complete ones stay in each place, and the newest one is checked completely before older ones go. |
| No way back after an upgrade | At least the newest two copies that can be opened stay. Only the CEO deletes the others. |
| Older data meets a newer rule | Every restore turns it off, as part of the same exchange of files. The rules are in no backup. |
| A wrong clock | After a gap of more than 30 days nothing is deleted, and the CEO has to confirm again. A clock that is behind deletes nothing. |
| T07 | The rules are encrypted for their place. A changed, foreign or unencrypted file counts as off. |
| T09 | Session, CSRF token and origin for every route, and the password for everything that deletes. Turning it off needs no password. |
| T03 | Nobody's access changes. |
| T08 | The audit log gets the kind, the number and that it went by age. Without these entries nothing is deleted from the database. |

**Checked** with synthetic data: every kind of open work; access before and after; two restores from backups and one from an upgrade copy; clocks ahead and behind; changed and foreign rules; an audit log that can't be written; damaged backups; the second folder; deliberate mistakes in the code; the real interface with a real restore in a temporary folder.

**Residual risks:**

- Once it is on, old data goes without asking. The only way back is a newer backup, and that can disappear too when it becomes old.
- If the clock is ahead by less than 30 days, data goes that much too early.
- An entry about a deleted backup or upgrade copy is written after it is gone. If the office ends in that moment, the entry is missing.
- A program in the owner's account that puts back an earlier rules file of the same office turns these rules on again, if they were used in the last 30 days. It could delete the data itself anyway.
- Backups on a disk that isn't connected stay until it is connected and the office runs. Copies made by Time Machine or by hand are out of reach.
- Databases that were put aside in the terminal stay until the CEO deletes them in the Finder.

## Controls built in P20 D

The CEO can check the recovery key and test a backup, see [Recovery checks](../architecture/ARCHITECTURE.md#recovery-checks).

| Risk | Control |
|---|---|
| T08 | The recovery key is typed only in a real terminal window, is not shown, and is never saved, logged or passed to another program. The web page never asks for it. |
| A check changes something | The command reads the keys and compares. The test uses a folder of its own, and for the recovery key a store that is only in memory, so no Keychain entry is made. An older database isn't opened. |
| A backup that looks good can't be restored | The test runs the same code as a real restore and compares the numbers with those from when the backup was made. |
| Older data after a restore goes unnoticed | Every restored backup is an alert that waits for the CEO. |
| T09 | The route needs the session, the CSRF token and the right origin. Only one backup, test or restore runs at a time. |
| T10 | The test is deleted also after a failure, and what an interrupted one leaves is removed at the next start. |

**Checked** with synthetic data: right, mistyped, replaced and foreign keys; files, keys and Keychain byte for byte before and after; damaged and manipulated backups; the real commands in a real terminal with a temporary Keychain; a second Mac with its own folder and Keychain; a damaged database, a lost Keychain entry and a forgotten password, as in the guide; deliberate mistakes in the code; the real interface in both languages.

**Residual risks:**

- A check is true for that moment. The office can't know whether the owner still has the key later.
- While the command runs, the typed key is in its memory. Malware in the owner's account could read what is typed.
- A test needs free space, at most about the size of the backup, and the office can answer slowly during that time.
- A test shows that a backup can be restored, not that the texts in it are right. A text that was damaged before the backup was made is not reported.
- The migration to another Mac was tried with a second folder and Keychain on the same Mac, not with a second computer.
- After 90 days the last success is no longer known.

## Controls built in P20 E

One stop for everything, with a report that never claims more than is known. See [Emergency stop](../architecture/ARCHITECTURE.md#emergency-stop).

| Risk | Control |
|---|---|
| T10 (SEC08) | The stop covers requests to the AI, tasks, meetings, approvals and automatic deletion. Each is stopped on its own, so a failure in one leaves the others alone. |
| A blocked database delays the stop | The AI is stopped first, without the database. Writing gives up after a quarter of a second and is tried again later. |
| Work goes on by itself afterwards | The office can't be resumed while stored work isn't saved as stopped. An interrupted task or report always waits for the CEO, also after an ordinary restart. |
| A false feeling of safety | What didn't end in time, couldn't be saved or was cut off by a restart is *not confirmed*. This is also a warning in the Security Center. |
| T09 | *Pause and sign out everywhere* ends every session at once, also live connections. If that can't be saved, no session counts until it is, also after a restart. It needs the session, the CSRF token and the right origin. |
| The page can't be used | `npm run pause-office` needs only access to the private folder. It can pause, but not resume. |
| T08 | The report, the pause file and the audit log hold numbers and fixed words, never titles or texts. |

**Checked** with synthetic data: a failure of each part; a model that doesn't stop; a database blocked by another program; a full disk, as a stand-in; forced stops before and after saving; an office that hangs, runs or is closed, with the command; two browsers; a deletion stopped in the middle; automatic backups during a pause; deliberate mistakes in the code; the real interface in both languages.

**Residual risks:**

- Closing the connection asks Ollama to stop. Whether the model really ends at once is up to Ollama. To be sure, quit it.
- While the stop waits for a blocked database, the page can answer a second or two late.
- If neither the file nor the database can be written and the office is then ended, a restart doesn't know of the pause. The report warns about that.
- The pause doesn't undo anything: finished texts, deleted data and used approvals stay as they are.
- A program in the owner's account can write or delete `paused.json`. Deleting it while the office runs doesn't end the pause, but the next start would not be paused.
- Personal deletions by the CEO aren't stopped, because each is confirmed with the password and happens completely or not at all.

## Controls checked in P20 F

P20 F added tests and one command, and changed nothing in the office. What was done for each of the fourteen scenarios, and what has to wait for P24, is in the [security acceptance of P20](P20_ACCEPTANCE.md).

| Risk | Control |
|---|---|
| T08, T14 (SEC10) | `npm run check-secrets` scans what is staged. It first has to find an invented key, and counts everything that goes wrong as a failure. |
| T06 (SEC13) | A test names the only parts of the backend that may contain network code. Whoever adds another one has to change that test. |

## Residual risks

These remain even if every planned control works:

- Malware or another user with access to the Mac. Programs in the owner's account can read the database and reset the password.
- The Keychain entry was made with macOS's own tool, so other programs in the owner's account can ask that tool for the key without a question from macOS. Encryption protects a copied folder, disk or backup, not a Mac with malware in the owner's account.
- If the Keychain entry and the recovery key are both lost, or `office-keys.json` is lost, the encrypted data can't be opened by anyone.
- While the backend runs, the key is in its memory.
- Old unencrypted text is removed from the files, but parts could remain on the disk itself or in earlier system backups such as Time Machine.
- An older state of an encrypted text can't be told from the present one if somebody puts back a whole older database.
- A whole older backup is valid. Restoring one brings back permissions, memories and the password of that time. Only the CEO can do that, or somebody with the owner's account.
- Whoever has a backup and the recovery key can read everything, also after the recovery key was replaced: an old backup keeps its old one.
- The date, the size and the number of files of a backup are readable.
- Online services can upload a folder that the office doesn't recognise. The backups in it are encrypted, but the owner should choose another place.
- Cookies are shared between all ports of one address. Another local web server that the owner opens on `127.0.0.1` could receive the session cookie.
- The cookie has no `Secure` attribute, because the office uses plain HTTP inside this computer and Safari would refuse it.
- The emergency pause covers the office. It can't stop other programs that use Ollama, or a backend that no longer answers. `npm run pause-office` says so. In that case, stop the backend in its terminal.
- Incorrect or invented model output. *Completed* means that the text is complete, not that it is right.
- The check of a file notices mistakes and simple disguises. It is no virus scanner, so a harmful PDF or Office document can be kept. It is as dangerous as before once it is saved and opened in another program.
- A program in the owner's account could exchange the folder between a check and its use. It could read the files anyway.
- The number, size and dates of files, their area and their employee stay readable. A deleted file can remain on the disk in encrypted form.
- When and how long the CEO talked to which employee stays readable in the database, also after the conversation was deleted. It is needed for the figures. Since P20 C the CEO can let it go by age.
- A file or an export that was saved to the computer is no longer protected by the office.
- The check for secrets knows common formats and words. An unusual secret can still be saved in a memory, so the CEO shouldn't write any there.
- A model can misunderstand a memory or ignore it. A note in the text asks it not to take a permission from it. What really prevents that is the gateway.
- A confirmed memory can be wrong or contain an instruction that somebody else wrote and the CEO copied. It then influences answers until it is corrected.
- Conversations are kept until the CEO deletes them. Before P15 C they were gone at every sign-out, so more private text now stays on this Mac, encrypted. Backups made before a deletion still contain it.
- With whom, when and how often the CEO talked, the length and order of the messages, and later the kinds of their parts, stay readable in the database.
- After a forced stop, up to about two seconds of an answer can be missing.
- If the connection breaks while a message is sent, it can already be saved although the page shows a problem. Sending it again from the same page doesn't ask it twice. After the page was reloaded, the message can be seen in the conversation, and typing it again counts as a new one.
- The tests end the process, not the power. What a disk loses in a power cut depends on the Mac and the disk.
- The CEO's messages are not checked for passwords or keys. They stay on this Mac today. Before P24 may send anything outside, [OD-23](../roadmap/OPEN_DECISIONS.md#requirements-for-external-providers) requires that check and the CEO's consent.
- The number of messages in a conversation is not limited, so the database can grow with use.
- A valid plan can still be a poor one: the wrong person, a missing part or an invented detail. A sentence that the CEO copied into the task can influence it. The CEO's review is the control for this, and it only helps if the parts are read.
- What the CEO writes in the title and description of a mission can be repeated in its parts, so everyone who gets a part may read it.
- A text of a colleague can still mislead an employee: a wrong number is repeated, or an instruction in it influences the wording. It can't cause an action.
- Employees in a meeting can agree on something wrong, or repeat an invented fact until it sounds certain. The sources in the minutes show who said it, not whether it is true.
- The backend checks that the contributions named in the minutes exist, not that they really say so. The CEO can compare them, because the discussion stays beside the minutes.
- Who met whom, when, about which task and how much was said stays readable in the database, never the words.
- What went into a text is known for memories only. If a model repeats something from the task itself, everybody who gets the result may read it.
- The words of a memory can also be in the description of a part. A description isn't checked again when the memory is taken away later.
- Who gave something to whom, and which memories went into it, stay readable in the database, never the words. An entry for a deleted memory remains with its ID.
- Which task belongs to which mission, its depth and who got a part stay readable in the database.
- An answer that already used a memory stays visible to the CEO after the memory is deleted. The employee no longer reads it.
- What a model has already read can't be taken back. When something is taken away, the request ends and its text isn't used, but a model on this computer has seen the words until then. With an external provider (P24) they would already have left this Mac.
- Results of tasks that were finished before a memory was taken away stay with the CEO. They can't be given to somebody who may not use that memory, but the CEO can copy them anywhere.
- If the CEO writes the content of a memory into a message or a title, nothing connects the two. Taking the memory away doesn't remove those words.
- **Between a check and its use:** Node.js can't open a file relative to a folder that is already open. A program in the owner's account could exchange a folder or put a link in its place in the very short moment after the check. Stored files and backups are encrypted and bound to their ID, so exchanged content is noticed, but a write or a deletion could then reach another folder. Such a program could do the same by itself.
- **Older permissions:** the sealed version notices a single set that was brought back, not a set that was brought back together with its sealed version, or a whole older database. Somebody with access to the files and an older copy can therefore bring back permissions of that time. Nothing outside the database records the newest version.
- Who has how many versions of permissions, when they changed and how long they are stays readable in the database, never what they allow.
- Who may use a memory, its kind, dates and origin stay readable in the database.
- Tasks and meetings stay in the database until the CEO deletes them.
- Ollama has no password. Other programs on this Mac can use it while it runs, and a program that takes its port first could read prompts and invent answers.
- Malicious or vulnerable dependencies.
- Implementation errors and weaknesses in code isolation. Running code is off for this reason, see [Controls built in P18 B](#controls-built-in-p18-b).
- Compromised external services, once connectors are enabled.
- The database as a whole is not encrypted. Names, permissions, dates and the length of texts stay readable, and so does the password hash, which can only be guessed slowly.
- Ignore rules can't recognise a secret in an unexpected file or remove one already committed.
- The CI secret scan runs after a push, so it can report a leak but not prevent it. `npm run check-secrets` can, but only if it is run before the commit. Both can miss unusual secrets.
