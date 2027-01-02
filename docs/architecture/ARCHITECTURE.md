# Architecture

**Status:** planned design. Only the workspace skeleton, the application frame with its navigation, a 3D preview of the furnished office with its characters, the team's profile data, the CEO's sign-in, the permission gateway, the connection to a local AI model and conversations with single employees exist.
**Source:** [project specification](../requirements/JOAOLOGY_OFFICE_PROJECT_SPECIFICATION.md), sections 7 to 9.

## Overview

Joaology Office is planned as a modular monolith in a TypeScript monorepo, used through a local browser. The backend is the source of truth, and the 3D office only displays the state it reports. There are no microservices, and no paid hosting or paid APIs are required.

```mermaid
flowchart TD
  U[CEO / Local Browser] --> UI[React UI + 3D Scene]
  UI --> API[Authenticated Local API]
  API --> OR[Agent Orchestrator]
  API --> DB[(SQLite)]
  OR --> Q[Persistent Task Queue]
  Q --> P[Local Model Provider]
  OR --> GW[Security Gateway]
  GW --> T[Typed Tools]
  T --> WS[Scoped Private Workspace]
  T --> EXT[Optional External Connectors]
  OR --> DB
  API --> E[WebSocket Event Stream]
  E --> UI
```

## Components

The last column is where each component is first delivered in the [25-prompt plan](../roadmap/JOAOLOGY_OFFICE_25_PROMPTS.md).

| Component | Planned technology | Responsibility | First delivered |
|---|---|---|---|
| Web interface | React, Vite | Administration views that work without 3D | P09 |
| 3D office | Three.js, React Three Fiber, Drei | Displays backend state; decorative motion is never shown as work | P03 |
| Local API | Node.js, Express | Validated REST, sessions, origin and CSRF checks | P11 |
| Event stream | Authenticated WebSocket | Safe live events and resynchronisation after reconnect | P11 (handshake), P12 (queue, chat, activity), P13 (pause, approvals, 3D states) |
| Security gateway | Deterministic TypeScript | Checks every tool call and resource access | P11 |
| Model provider | Configurable adapters; Ollama for local AI | Text generation, with no automatic change of provider | P11 |
| Queue | Lanes in backend memory | One local generation at a time | P12, with saved tasks in front of it since P14 C |
| Database | SQLite with versioned migrations | Transactional persistent state | P11 (sign-in only, see [OD-01](../roadmap/OPEN_DECISIONS.md#od-01-storage-is-delivered-after-features-that-need-it)), P14 A (employees), P14 C (tasks), P14 D (what is known about files), P15 A (memories), P15 B (settings of the interface), P15 C (conversations) |
| Files | One encrypted file for each content, in a private folder | The CEO's documents and pictures, and kept results | P14 D |
| Backups | Encrypted folders, checked before use | Recovery on this Mac or another one | P15 B |
| Encryption | AES-256-GCM, key in the macOS Keychain | Protects sensitive fields, credentials, copies and backups | P14 B |
| Cloud AI providers | Adapters for Claude and OpenAI | Chosen per employee and task, off until the owner approves | P24 A to C |
| [Orchestrator](#missions) | Custom deterministic code | Validated plans, bounded delegation, dependencies | P16 A (plans and delegation), P16 B (dependencies, passing on results), P17 B (final reports) |
| [Meetings](#meetings) | Custom deterministic code | Agenda, order of speakers, remarks of the CEO, minutes and action items | P17 A, in the conference room from P17 C |
| Isolated code runner | `sandbox-exec` of macOS, as an experiment | Runs invented test suites only. Off for all employees and not connected to anything, see [Isolated code runner](#isolated-code-runner) | P18 |
| Scheduler | Local, persisted | Recurring jobs and missed-job review | P23 |
| External connectors | Undecided | Opt-in and individually verified | P24 |

## Application interface

The approved look and the delivery of each part are in the [interface direction](../design/INTERFACE_DIRECTION.md). The frame is in `apps/frontend/src/app` and the pages in `apps/frontend/src/pages`.

- **Pages:** Office View, CEO Dashboard, Task Manager, Conversations, Meetings, Team, Files and Settings. The current page is in the address (`#/team`), so Back and bookmarks work without a routing library. Unknown addresses open the office.
- **Planned entries** in the navigation are visible but do nothing. They can become links only when their page is added to `navigation.ts`.
- **Team page:** everyone's profile and all rooms as text. It works without WebGL, and the 3D fallback links to it.
- **3D view on other pages:** it stays loaded but draws nothing, so João keeps his position. A walk to a clicked place waits and then goes on. Held movement keys are forgotten.
- **Employee directory:** `src/people` groups everyone by the departments of the team data. The search covers names, titles and departments, and ignores accents.
- **One selection:** `App.tsx` holds who is selected, for the directory, the 3D view and the profile. A person found with the [search](#search) is selected too. It starts with the CEO, and only the owner changes it afterwards. A click on the floor or on empty space clears it.
- **Events:** `src/events/eventStore.ts` keeps activity and notifications in memory until the page is reloaded, at most 200 and 50. It receives backend changes, 3D failures and what the backend reports about the employees. Demo content never enters the activity feed.
- **Notifications:** the same problem is shown once, with a count. The owner can add three labelled examples. Requests that wait for approval stand above the others with every detail, and count on the bell until they are decided.
- **Task board:** `src/tasks` holds the nine task states of the specification in five columns, filled with the CEO's real [tasks](#tasks). `taskStore.ts` keeps them as the backend reports them, and the higher version of a task always wins. Labelled demo tasks can be shown in their place, never together with real ones, and count nowhere. Without a connection the last known tasks stay, with a note that they may be out of date.
- **Profile:** shows only stored data of the employee. *Employee settings* changes the [profile](#stored-employees), the [permissions](#permissions-of-employees) and the [AI models](#choosing-models). It names the AI model in use and shows the live state and current activity. It also shows the open tasks and the one that ended last. *Assign task* and *Task history* open the Task Manager for this employee, *Files* opens the files that belong to them, and *Memories* what they can use of the [memories](#memories). *Performance* shows the employee's [figures](#figures), and *Locate employee* lets the [camera](#3d-view) follow. *New meeting* prepares a [meeting](#meetings) with this employee.
- **Conversation:** the second view of the same panel, for the employee selected in the directory or the 3D office. `src/chat/chatStore.ts` holds the conversations outside React, so writing an answer never redraws the 3D view, and it goes on while something else is selected. The browser saves none of it. A row below the employee's name chooses between the [conversations](#conversations) with them, starts a new one and opens its name and project. A line shows how many memories came with a message. Answers become text, bold text or code, never HTML, links or pictures.
- **Conversations page:** `pages/ConversationsPage.tsx` lists all saved conversations beside the same panel, with a search, a filter by employee, the archived ones and *Delete all*.
- **Search:** `app/Search.tsx`, in the top bar. It works with the arrow keys, Enter and Escape. In narrow windows it is a symbol until it is used.
- **Queue:** `src/live` holds the queue as the backend reports it. A line above the activity feed lists everyone in order, with a way to cancel. Without a connection nothing is shown, because nothing is known.
- **States:** the backend gives every employee one state (see [Agent states](#agent-states)). The directory, the profile, the conversation, the indicators and the 3D office all read this one value, so they can't disagree. *Working* counts thinking and working, *Active agents* also counts the queue. *In progress* and *Completed* count tasks: those that run now, and all with a complete result.
- **Side panels:** each keeps its own width, so dragging its edge redraws only the panel and the 3D view. The edge also works with the arrow keys, and a double-click resets it. Narrow windows start with panels closed, unless the owner has chosen otherwise. The choices and sizes are saved.
- **3D toolbar:** lies over the 3D view but is separate from it for the keyboard, so its keys never move anyone. It holds the camera, employee names, navigation guides, view options, help, fullscreen and Focus Mode.
- **Focus Mode:** hides everything except the 3D view and its toolbar. A button or Escape ends it, and so does opening another page or losing the 3D view.
- **Supervision:** `src/supervision` holds the pause button in the top bar, the list of approvals and the dialog that confirms sensitive steps. Pausing works with one click, because it is always safe. Resuming and approving ask first. The state shown is always the one that the backend reports. Focus Mode hides the button, like the rest of the top bar.
- **Indicators:** all are real. *AI usage* is the number of requests to the AI today, and its description adds the characters written. What isn't known has an em dash.
- **CEO Dashboard:** the third mode, as a page of its own. It shows what is going on now and the [figures](#figures) of a period, for everyone together and for each employee. The 3D office is not drawn meanwhile.
- **Backend status:** checked 10 seconds after each answer. No answer within 5 seconds counts as unavailable.
- **Themes:** the colours are variables in `styles.css`, and tests check their contrast. The theme also sets the empty space around the 3D office, never the office itself. The brand can change the accent colours.
- **Languages:** English (`en-GB`, the default) and Brazilian Portuguese (`pt-BR`), without a library. Interface texts are in `src/i18n/en-GB.ts` and `pt-BR.ts`. A missing key fails the type check, and tests find empty or untranslated texts. Components read them with `useI18n`, which also formats numbers, dates and times.
- **Translated team and rooms:** the English originals stay in the team data and the floor plan. `src/i18n/pt-BR.content.ts` translates them by their stable IDs, and anything without a translation keeps its original text. Names and the brand are never translated.
- **Changing the language** needs no reload and keeps the 3D view. Events are stored as codes, so older entries change too. Screens and boards painted inside the 3D office stay in English, as the owner decided on 30 December 2026.
- **Preferences:** `src/config/preferences.ts` lists every saved choice with its key, its default and a check for saved text. Components use them through `usePreference`. Each has its own key in the browser's local storage, so one damaged value never affects the others, and the interface still works when storage is blocked. Never add secrets or personal data. The office keeps an encrypted [copy](#settings-of-the-interface), so that backups include them.
- **Brand:** the office name, company, slogan, colours and logo are data (`src/config/brand.ts`), never identifiers. The office name is also on the reception wall, and the company on two screens in the 3D office. Those signs are drawn again when a new brand is saved. A logo is drawn again in the browser as a PNG of 128 pixels, which removes hidden details in the file. SVG and links are refused, and nothing is uploaded.
- **Movement and sound:** the owner can reduce movement, or follow the system. Mute and volume are saved, but there is no sound yet.
- **Keyboard:** opening a page moves the focus to it. When the sidebar shows only icons, their names appear on hover and on focus, and Escape hides them.

- **Sign-in:** without a session, only the sign-in page is loaded and shown. Losing the backend doesn't close an open office. The session is checked again when the window gets the focus.

## Backend

The code is in `apps/backend/src`. `server.ts` puts the parts together. `run.ts` starts them with the real database, and again after a restore.

- **Database:** `storage` uses the SQLite included in Node.js, which Node.js 22 still calls experimental. `migrations.ts` lists all changes in order. They are applied together or not at all, and a database from a newer version is refused. See [Database](#database).
- **Password and sessions:** `auth/auth.ts`. The [threat model](../security/THREAT_MODEL.md#controls-built-in-p11-a) describes the protection.
- **Rules for a new password:** `password.ts` in `packages/shared`, so the interface explains exactly what the backend decides. 8 to 256 characters, and 12 or more are recommended. There are no rules about kinds of characters. What is tried first is refused: common words in English and Portuguese, names of this office, years, dates, sequences and repetitions. An earlier password still works for signing in.
- **Changing it:** *Settings*, *Security*. It needs the present password, ends every session and gives this browser a new one.
- **A forgotten password:** `npm run reset-password` in a terminal removes the password hash and every session, also while the office runs. The page then asks for a new one, with a setup code from the terminal of the backend. Nothing is encrypted with the password, so no key and no data changes.
- **API:** `api/app.ts` checks every request in this order: host and origin, session, CSRF token. Only the health check, the session state, setup and sign-in work without a session. New routes belong below these checks. Unknown addresses also need a session.
- **Live events:** `api/events.ts` protects the WebSocket at `/api/events`. It sends a snapshot first, then every change of the pause, the queue, the states, the approvals, the tasks, the conversations and the activity. For new figures, changed backups and a changed list of conversations it only says that there are some. It accepts no messages. The session is checked before each one is sent. `live/live.ts` keeps the latest 200 activities in memory: who, what and when, but never words of a conversation or a task, or the name of a file.
- **Errors** are short codes, which the interface translates. Requests are never logged.

| Route | Purpose |
|---|---|
| `GET /api/health` | Whether the backend runs |
| `GET /api/session` | Setup needed, signed out, or signed in with the CSRF token |
| `POST /api/auth/setup` | Choose the password, with the code from the terminal |
| `POST /api/auth/login`, `POST /api/auth/logout` | Sign in and out |
| `POST /api/auth/password` | Change the password, with the present one as `password` and the other as `newPassword`. Ends all sessions and answers with a new one |
| `GET /api/ai` | Whether the AI is ready, disabled or has a problem |
| `GET /api/ai/:agentId` | The same for the model of one employee, before there is a conversation |
| `GET /api/agents` | The stored employees with their permissions |
| `GET /api/ai-settings` | Which model is chosen for whom, and what is installed. Names no secrets |
| `PUT /api/ai-settings` | Choose the model of the office, or all models of one employee, with the `version` that was seen. Refused with 409 if it has changed since, or if a model isn't installed |
| `PATCH /api/agents/:agentId` | Change `personality`, `responsibilities`, `responsibilitiesPt` or `preferredLanguage`, with the `version` that was seen. Refused with 409 if the profile has changed since |
| `GET /api/agents/:agentId/versions` | The latest 50 profiles of an employee, the newest first |
| `POST /api/agents/:agentId/restore` | Bring the profile `from` back as a new version, with the `version` that was seen |
| `GET /api/agents/:agentId/permissions` | What this employee may ask for, and what the CEO could give or take away |
| `PUT /api/agents/:agentId/permissions` | Replace all of it, with the `version` that was seen. Refused with 409 if it has changed since, goes beyond the limits, or adds something that `confirmed` doesn't name exactly. Counts at once |
| `GET /api/conversations` | All saved conversations without their messages, the latest first |
| `POST /api/conversations` | Add one for an employee, with an optional title and project. The page chooses the ID, so sending it twice adds one |
| `DELETE /api/conversations` | Delete all of them |
| `GET /api/conversations/:id` | One with its latest 100 messages, and the state of the AI. `?before=` with the ID of a message gives the ones before it |
| `PATCH /api/conversations/:id` | Change `title`, `context` or `archived`, with the `version` that was seen |
| `DELETE /api/conversations/:id` | Delete it with every message |
| `POST /api/conversations/:id/messages` | Ask, with the ID of the last message that the page has seen. The answer follows through `/api/events`. A [message sent again](#messages-sent-again) is confirmed, but not asked again. Refused with 409 while the employee has an unfinished request, if the page has missed a newer message, or if the conversation is archived |
| `POST /api/conversations/:id/stop` | Cancel the request, waiting or running |
| `POST /api/search` | Find words in tasks, conversations and files. The words are in the body, so they are in no address |
| `GET /api/tasks` | All open tasks, and the latest 500 finished ones. `next` is set if there are more. With `before`, the finished ones before that task |
| `POST /api/tasks` | Add a task, as a draft or started. The page chooses the ID, so sending it twice adds one task |
| `GET /api/tasks/:taskId` | One task with its latest 20 attempts and their results |
| `PATCH /api/tasks/:taskId` | Change the texts, employee, priority or deadline, with the `version` that was seen. Refused with 409 while it runs, when it is completed, or if it has changed since |
| `POST /api/tasks/:taskId/start` | Start it, also again, with the `version` that was seen. A part that needs others waits for them. Refused with 409 and `dependency_open` if one of them has stopped |
| `POST /api/tasks/:taskId/report` | Have the results of a divided task combined into its final report, with the `version` that was seen. `partial` is the CEO's agreement that something is missing. `without` names finished parts whose texts can't be used, and `cancels` every open part that ends with the report. A missing agreement is refused with 409 and `needs_approval`, other parts than the current ones with `outdated`, and everything with 423 during a pause |
| `POST /api/tasks/:taskId/cancel` | Cancel it, waiting or running, with all its parts |
| `GET /api/tasks/delegates` | Who can plan with whom, from the permissions as they are now |
| `POST /api/tasks/:taskId/plan/accept` | Turn the chosen parts of this plan into tasks. Sending the same again adds nothing. Refused with 409 if the plan is no longer open, or if a permission or limit doesn't allow it, and with 423 during a pause |
| `POST /api/tasks/:taskId/plan/reject` | Reject this plan |
| `GET /api/meetings` | All open meetings and the latest 200 ended ones, the limits, and who can be asked for a proposal. `next` is set if there are more. With `before`, the ended ones before that meeting |
| `POST /api/meetings` | Prepare a meeting. The page chooses the ID, so sending it twice adds one |
| `GET /api/meetings/:meetingId` | One with everything that was said, and its minutes |
| `PATCH /api/meetings/:meetingId` | Change a meeting that has not started, with the `version` that was seen |
| `POST /api/meetings/:meetingId/start` | Start it, or let it go on, with the `version` that was seen. Refused with 409 and `meeting_running` while another one runs, and with 423 during a pause |
| `POST /api/meetings/:meetingId/stop` | Let it wait. Also stops an employee who thinks about a proposal |
| `POST /api/meetings/:meetingId/finish` | No more contributions, only the minutes |
| `POST /api/meetings/:meetingId/cancel` | End it for good. What was said stays |
| `POST /api/meetings/:meetingId/attendance` | Take part or only observe, until the minutes are written |
| `POST /api/meetings/:meetingId/remarks` | Say something to everyone or to one participant, with or without the wish for an answer. The page chooses the ID, so sending it twice adds one |
| `POST /api/meetings/:meetingId/answers` | Ask one more participant about a remark. Asking twice adds nothing |
| `POST /api/meetings/:meetingId/skip` | Go on without the answer at which the meeting has stopped, with the `version` that was seen |
| `POST /api/meetings/:meetingId/tasks` | Make drafts of tasks of the chosen action items, all or none. Sending it again adds nothing |
| `POST /api/meetings/propose` | Ask the employee of a task whether a meeting would help. Answered when the model has finished |
| `GET /api/files` | What is known about all files, and which employees may read each area |
| `POST /api/files` | Add a file. The body is its content, and the header `x-file-details` holds the rest. Sending it twice adds one |
| `POST /api/files/from-task` | Keep the text of one attempt as a file |
| `GET /api/files/:fileId/content` | The content, only as something to save |
| `PATCH /api/files/:fileId` | Change name, folder, area, employee or tasks, with the `version` that was seen |
| `DELETE /api/files/:fileId` | Delete it for good |
| `GET /api/memories` | All memories, the suggestions that wait and the mode |
| `POST /api/memories` | Add a memory, or confirm a suggestion with its `suggestionId`. The page chooses the ID, so sending it twice adds one |
| `PATCH /api/memories/:memoryId` | Change words, kind or who may use it, with the `version` that was seen |
| `DELETE /api/memories/:memoryId` | Delete it for good |
| `POST /api/memories/suggest` | Let an employee look for memories in one own conversation or one task. Answered when the model has finished |
| `POST /api/memories/suggest/stop` | Stop looking |
| `DELETE /api/memories/suggestions/:suggestionId` | Discard a suggestion |
| `PUT /api/memories/mode` | Choose `manual` or `automatic`. Automatic is refused with 409 until a later checkpoint makes it available |
| `GET /api/backups` | The backups, their settings, history and whether something is going on |
| `POST /api/backups` | Make one. Answered at once, and the result follows through `/api/events` |
| `PUT /api/backups/settings` | Frequency, how many are kept, and the second folder |
| `POST /api/backups/:id/verify` | Check every part of it |
| `POST /api/backups/:id/restore` | Replace everything with it. Needs the CEO's password again |
| `DELETE /api/backups/:id` | Delete it everywhere it is |
| `GET`, `PUT /api/interface-settings` | The copy of the browser's settings |
| `GET /api/figures?since=` | The figures of every employee since a time, in milliseconds since 1970. 0 means from the beginning |
| `POST /api/queue/cancel` | Cancel all requests, and all tasks that are queued or running. A running meeting waits |
| `POST /api/control/pause` | [Emergency stop](#emergency-stop). Its report comes with the live events |
| `POST /api/control/pause-everywhere` | The same, and every session ends, also this one |
| `POST /api/control/resume` | End the pause with this `id`. An older one is refused with 409, and with 503 and `stop_unconfirmed` while stored work could go on by itself |
| `POST /api/approvals/:id/decision` | `approve` or `deny`, with the `digest` of what was shown. Refused with 409 if it was decided, has expired or is different |
| `POST /api/approvals/test` | Create a harmless test request |
| `/api/events` | WebSocket for live events |

## Database

One SQLite file, `office.db`, in the private data folder. The driver is `node:sqlite`, part of Node.js, so there is nothing to compile for an Intel Mac.

| Table | Holds |
|---|---|
| `users`, `sessions` | The CEO's password hash and sign-ins |
| `departments` | The seven departments |
| `agents` | Who each employee is: name, role, department, workstation and 3D character |
| `agent_profiles` | Personality, responsibilities, preferred language and languages taught. Every change adds a version |
| `permission_sets` | Everything that an employee may ask for, as one encrypted set. Every change adds a version |
| `current_permissions` | Which version of the set counts for each employee, encrypted too |
| `tasks` | What the CEO asked for: texts, employee, priority, deadline, state and version |
| `task_plans` | The plans that employees have suggested: encrypted content, state, level of autonomy and who decided |
| `task_dependencies` | Which parts of a plan need which others |
| `execution_memories` | Which memories have gone into an attempt at a task, directly or with a colleague's result, by ID and version |
| `agent_messages` | What an attempt was given from a colleague's finished part: both attempts and the encrypted text |
| `task_reports`, `task_report_parts` | What a final report is based on: each part with its author and state at that moment, the attempt whose text was used, and the CEO's approval if something was missing |
| `approvals` | Requests for approval: employee, task, tool, area, file by ID, state, reason and times. The details are encrypted, and erased once it is over |
| `approval_state` | An encrypted marker: the open requests and the latest time that was seen |
| `task_executions` | Every attempt to carry out a task, with what it was for, its state, times, problem code, result and model |
| `ai_requests` | Every request to the AI: employee, whether for a task, a conversation, suggested memories or a meeting, times, state and length. Never a word of it |
| `meetings` | Each meeting: encrypted title, purpose, agenda and reason of a proposal, its task, state, limit of contributions, whether the CEO attends, and version |
| `meeting_participants` | Who takes part, in which order. The first one leads |
| `meeting_executions` | Every request to the AI for a meeting: who, which contribution or answer or the minutes, state, times, model, the encrypted text, its place in the discussion and whether older texts were shortened for it |
| `meeting_remarks` | What the CEO said in a meeting: encrypted text, to whom, and its place in the discussion |
| `meeting_answers` | Who was asked for an answer to which remark, and whether it is open, given or skipped |
| `meeting_memories` | Which memories have gone into a contribution, by ID and version. Never their words |
| `meeting_tasks` | Which action item has become which task |
| `files` | What is known about each file: name, area, employee, kind, size, origin and version. If its task was deleted, also the model and whether the text was complete or invented for a test |
| `task_files` | Which files belong to which tasks, as input or as output |
| `memories` | What employees may remember: the encrypted words, kind, owner, origin and version |
| `memory_grants` | Which employees and departments may use shared knowledge |
| `memory_settings` | Whether suggestions need the CEO's confirmation |
| `conversations` | Each conversation: employee, encrypted title and project, when it was archived, from where the model reads, and from where nothing that was taken away is left |
| `conversation_turns` | The record of one piece of work in a conversation: employee, state, provider, model and times. Never a word |
| `messages` | Who said something in a turn, in which order and when |
| `message_parts` | What was said, encrypted, in one or more parts |
| `turn_memories` | Which memories came with which turn, by ID and version. Never their words |
| `interface_settings` | The encrypted copy of the browser's settings |
| `audit_events` | The [audit log](#audit-log): number, time and the encrypted entry |
| `audit_state` | The encrypted marker for the first and last number of the audit log |
| `encryption` | Which key belongs to this database |
| `credentials` | Sign-in data for AI providers, encrypted. Empty until P24 |

- **At every start** the file is checked for damage, missing migrations are applied in one transaction, and entries that belong to nothing undo the whole change.
- **Copy first:** before an existing database is changed, an encrypted copy such as `office-version-1.db.encrypted` is kept beside it, one for each version. `npm run restore-copy` goes back to one. Changes made since then are then no longer in the office. This is not a [backup](#backups). Since P20 B the copy itself is checked for damage and for its version before it is encrypted. Without a good copy nothing is changed.
- **Transactions:** everything that belongs together goes through `inTransaction`, which does all or nothing.
- **Rules in the database itself:** strict types, checks and foreign keys refuse a second employee with the same ID, name, workstation or character, and permissions for nobody. An employee can't be deleted, only made inactive.
- **Later tables** can refer to the IDs in `agents`. They are added with the checkpoint that uses them.

### Encryption

Built in P14 B, in `storage` of the backend, with the cryptography that is part of Node.js.

- **Method:** AES-256-GCM, with a new random nonce each time. It also notices every change. Each text is bound to its table, row and column, so it can't be moved to another place.
- **Protected:** personalities and responsibilities, the permissions of each employee, the titles, descriptions and results of tasks, the contents, names, folders and checksums of files, the words of memories, the titles, projects, messages and answers of conversations, the copy of the browser's settings, the entries of the audit log, backups, the copies made before an upgrade, and `credentials`.
- **Readable:** names, roles, IDs, languages, states and dates, because the database checks and sorts them. Passwords and session tokens were already stored only as hashes and are unchanged.

| Key | Where it is |
|---|---|
| Data key, encrypts everything | Only in encrypted form, in `office-keys.json` beside the database |
| Keychain key, opens the data key | Entry "Joaology Office" in the macOS login Keychain |
| Recovery key, opens the data key too | Only with the owner. It is shown once and stored nowhere |

- **`office-keys.json` belongs to the data.** Without it, neither the Keychain nor the recovery key can open anything. It gives nothing away by itself. Every backup includes it.
- **Never a new key for old data:** if the key is missing, wrong or locked, or the file is damaged, the backend doesn't start, changes nothing and says what to do.
- **Upgrade of an existing database:** the texts are encrypted in one transaction and each is opened again as a check. Then the file is rewritten, so that no old text is left in it. Unencrypted copies from before are encrypted too, and removed only after a check.
- **Only macOS:** the backend needs the Keychain to start. Tests use keys in memory, or a temporary Keychain of their own. `OFFICE_KEYCHAIN` names such a file and is meant only for tests.

| Command | Purpose |
|---|---|
| `npm run recovery-key` | Make or replace the recovery key. Asks for the CEO's password, shows the key on a page that disappears, and saves it only after it was typed correctly |
| `npm run check-recovery-key` | Say whether the recovery key is right, and restore the newest backup for a test with only this key. Changes no data and no key, see [Recovery checks](#recovery-checks) |
| `npm run use-recovery-key` | Make a new Keychain entry when the old one is lost |
| `npm run restore-copy` | Go back to a copy from before an upgrade. The backend must be stopped, and the present database is kept |
| `npm run restore-backup` | Restore a [backup](#backups) on another Mac, or when the office no longer starts |

All of them need a real terminal window, so that no key ends in a log.

### Stored employees

`agents/roster.ts` is the only code that reads and writes them.

- **First start:** the approved team from `initialTeam.ts`, the personalities from `instructions.ts` and the permissions from `policy.ts` are copied in. Later starts only add an employee who is missing completely, and who then has no permissions. They never overwrite a change or bring back a permission that was taken away.
- **Used by** conversations, for who can be talked to, the personality and the first language, and by the [gateway](#security-gateway), for permissions.
- **Can be changed** since P18 C, in *Employee settings* in the profile: the personality, up to 200 characters on one line, the responsibilities, and the preferred language, `auto`, `en-GB` or `pt-BR`. `auto` follows the interface. Name, role, department, workstation and avatar can't be changed through the API.
- **Responsibilities** are written in English and in Portuguese, each on its own: up to 8 lines of 120 characters, and 400 characters together, because they are part of every request. The instructions use the English ones. If one language is empty, the other one is used and shown, and both can't be empty. Nothing is translated automatically.
- **Every version is kept** until the CEO [deletes](#permanent-deletion) it. The present one can't be deleted. The CEO can bring an earlier one back. It becomes a new version that says where it is from, so this can be undone too. Permissions aren't part of a profile and never come back with it. An earlier version that can't be read is left out of the list, and can't be brought back.
- **Shown as stored:** the profile and the Team page read the responsibilities from the backend. What the program contains is only the start of a new office, and what is shown until the backend has answered.
- **Upgrade to version 17:** employees get the Portuguese responsibilities where the English ones are still the original ones. For a text of the CEO's own, the Portuguese one stays empty. Nothing that was stored before is written again.

### Permissions of employees

Built in P18 A, in `security/grants.ts` and `agents/roster.ts`. The choices are recorded in [OD-26](../roadmap/OPEN_DECISIONS.md#od-26-permissions-isolation-and-employee-settings).

- **Only the CEO changes them,** with the session, the CSRF token and the right origin. No tool, model answer or employee can. The page for it is *Permissions* in the employee settings.
- **More needs a confirmation.** The page lists in words what is added, and the backend only accepts a change whose confirmation names exactly that. This also counts for *Allowed* instead of *Ask me each time*. Taking something away needs none and counts at once.
- **Nobody gets any by themselves.** Only the very first start of a new database copies the approved ones from `policy.ts`. An employee who is added later starts with none, whatever the ID.
- **Limits that no grant can exceed** are in code, by tool and area and never by person. So they also hold for employees who are recruited later. The CEO's own files and the forbidden tools can't be given at all. Deleting, publishing and sending mail can never go further than an approval each time.
- **What can be given today:** work for a department (`task.create`) and reading an area of files (`file.read`). The other tools don't exist yet, so their permissions can only be taken away, and can be given back once the tool is built. An area of files only says what an employee may read. The CEO still [attaches each file](#files-that-employees-read).
- **Sealed:** each set is encrypted for one employee, one version and one origin (`initial`, `upgrade` or `ceo`). A second sealed entry says which version counts. A set that was changed, moved, removed or exchanged for an earlier one is noticed.
- **Closed if in doubt:** whoever has a set that can't be trusted has no permissions at all, and the backend says so once in its terminal. The office still starts, and everyone else keeps working. The CEO can then set them anew.
- **Upgrade to version 16:** exactly what counted in version 15 is carried over: what was stored, within the approved list. Entries beyond that list never counted and are left out. They stay in the encrypted copy of version 15.

### When something is taken away

A permission, a memory or a file can be taken away while work waits or runs. Every change is checked against all work at once, and again at three moments: when a request is prepared, when the model is really asked, and before a result is saved.

| Work | While it waits | While it runs |
|---|---|---|
| Task, plan, part or report | Doesn't start, and waits for the CEO with the reason | Ends at once and waits for the CEO. What it had written isn't kept |
| Meeting | The next speaker isn't asked, and the meeting waits | The speaker stops, the contribution isn't kept, and the meeting waits |
| Answer in a conversation | The request is put together only when the model is free, so it never holds what was taken away meanwhile | Ends at once. The CEO still sees what was written, and no later request contains it |
| Suggestion of a memory | Isn't asked if its source or the employee is gone | Goes on, because it reads only the CEO's own words and never a memory or an answer |
| Request for an approval | Is withdrawn. A task asks again if it still may | The attempt that used it ends like every other |

- **Earlier answers:** an answer can repeat a memory or a file, and a later answer can repeat that one. So if one memory or file behind them was deleted or taken away, the employee no longer reads any earlier message of that conversation and starts afresh with the new one. The CEO still sees everything. This stays so if it is given back.
- **Corrected memories** are not taken away. A task or meeting that still waits is prepared again with the present words.
- **Missions:** everyone above in the mission must still be allowed to give the work, and to reach everyone whose text is used. This is checked along the whole line, also for a part that is already running.
- **Not possible:** a model that has read something can't forget it during that request. It is stopped, and what it wrote isn't used.

### Folders and paths

`storage/paths.ts` holds the rules for every folder that the office uses by itself.

- **Where something really leads** counts, and not its name: `..` and links are resolved first. A link that leads to nothing is refused.
- **No links:** the folders `database`, `files` and `backups` in the private data folder, and the folder *Joaology Office Backups* in the chosen place, must be real folders. Files are opened without following a link, and stored files must have only one name.
- **Exchanged folders** are noticed: the folder of the files and that of a backup must stay the same one while they are used.
- **The second folder for backups** is checked again each time. If a link leads elsewhere since it was chosen, it counts as not connected, and nothing is written or deleted there.
- **No AI in the employees:** their tables name no provider and no model. [Choosing models](#choosing-models) stays in the AI settings, by the same stable IDs. So a new model, Claude or OpenAI changes no employee. This differs from the specification, which puts `model_ref` in `agents`. Only a task can name a model of its own, and attempts say which one was chosen.
- **Not stored:** expertise, way of working and the safety rules of the instructions are part of the program, because they are tested together with it.

### Isolated code runner

Built in P18 B, in `apps/backend/src/runner`. It is an experiment that shows whether code could be contained on this Mac. **No employee can run code:** the runner is off by default, the gateway still refuses `tests.run` and `code.edit` to everybody, and no other part of the backend uses it.

- **Only known suites:** a caller gives a name from the list in `suites.ts`. There is no way to give a command, a path or code. All suites are invented, harmless and part of the repository.
- **Sandbox:** `/usr/bin/sandbox-exec` with a profile that refuses everything except what Node needs to start: its own program, one file for OpenSSL, random numbers and seven values about the system. The suite can read its own folder and create, change and delete files in one folder below it. It gets no environment variables and no open files or connections of the backend.
- **Checked before every suite:** a probe tries 18 ways out at invented targets, such as a file outside, a link, another program, a signal, and connections to this and another computer. Each one must be refused with `EPERM` by the sandbox. Another error counts as a failure, because it could be chance. Two things must work, so that a sandbox in which nothing works isn't taken for a safe one.
- **Closed if in doubt:** the suite doesn't run if the probe finds a hole or gives no complete report, if the tool is missing or doesn't belong to the system, or on another system than macOS. After something couldn't be removed, the runner refuses everything until a restart.

| Limit | Value | Kept by |
|---|---|---|
| Time | 10 seconds | The runner |
| Memory | 256 MB | The runner, which measures it about every 25 ms |
| Output | 64 KB | The runner |
| Folder | 5 MB and 200 entries | The runner |
| One file | 2 MB | macOS |
| Open files | 64 | macOS |
| Processor time | 10 seconds | macOS, but code can ignore it. The limit for time is the one that counts |
| Suites at once | 1 | The runner |

- **Ending:** the suite is in a process group of its own, which is always killed as a whole. It can't start other programs. If the backend itself is killed, a small helper outside the sandbox notices and kills the group.
- **Try it:** `npm run verify-isolation` shows each result on this Mac. It opens no database and turns nothing on. The automated tests do the same and also make holes in the sandbox, to see that the runner then refuses. On other systems, such as the CI, the tests of the sandbox itself are skipped and only the refusals are tested.

**Limits of this sandbox:** see [Controls built in P18 B](../security/THREAT_MODEL.md#controls-built-in-p18-b).

## AI models

The code is in `apps/backend/src/ai`. [Conversations](#conversations) use it.

- **One way in:** `ai.ts` chooses the model, puts the request in the [queue](#queue), and ends it after 5 minutes or when it is cancelled. Nothing can reach a model without the queue.
- **Providers:** `provider.ts` describes what every provider must do. `ollama.ts` runs real local models. `mock.ts` gives invented answers for tests, and every one is labelled.
- **Local only:** the address must be `127.0.0.1` or `[::1]`, without anything else in it. Redirects are refused. So are Ollama's cloud models, by their name, their entry in the list of models and their answers.
- **No replacement:** a problem is reported as `disabled`, `unavailable`, `model_missing`, `cloud_model`, `too_long`, `busy`, `paused`, `queue_full`, `timeout`, `cancelled` or `failed`. No other model or provider is tried.
- **Limits:** 4,096 tokens for the prompt and answer together, and 1,024 for the answer. A prompt that is too long is an error and is never shortened silently.
- **Untrusted answers:** they are only text. Using a tool still needs the [gateway](#security-gateway), where only suggested parts of a task are enabled.
- **Privacy:** prompts and answers are never logged, and this part does not store them.
- **Shown to the owner:** the status names the service, the model and whether it runs on this computer.
- **Office and Ollama are separate programs.** The backend never starts or stops Ollama, and the office works without it.

### Queue

`ai/queue.ts` is the one line for all seven employees, first come, first served.

- **One local answer at a time:** all local providers together share one place, because they share the memory and the processor. The settings refuse more.
- **No duplicates:** an employee has at most one unfinished request. Another one is refused by the API with 409, and by the queue itself with `busy`.
- **Limit:** at most 10 requests wait. One more gets `queue_full`.
- **Problems:** each request ends with its own reason, and the next one starts. Nothing is tried again by itself. The 5 minutes count from the start of the answer, not while waiting.
- **Cancelling:** a waiting request never reaches the model. For a running one the connection is closed, so Ollama stops too.
- **Emergency pause:** stops every request at once and refuses new ones with `paused`, whichever provider they use. Nothing starts again by itself.
- **Closed pages:** requests go on while a page reloads. If no page is open for 30 seconds, all messages are cancelled. Tasks go on, because their results are saved.
- **Several at once, later:** another provider gets a lane of its own, as wide as `parallel` in its settings (1 to 4, and 1 by default). Its requests don't wait for the local ones. Today only the mock for tests can use this.
- **Memory only:** a restart of the backend forgets this queue. Tasks and messages are saved before they come here, see [Tasks](#tasks) and [Conversations](#conversations).
- **Why live events:** a browser opens at most six connections of this kind to one address. Seven answers, each with its own open request, would block everything else, including Stop.

### Choosing models

The CEO chooses models in the interface since P18 C: for the office in *Settings*, for one employee in *Employee settings*, and for one task in the task. The choice counts at once, without a restart. It is kept in `ai-settings.json` in the private data folder, which is part of every backup. Without that file, all seven employees share `qwen3:4b-instruct`. Providers and addresses can only be changed in the file, with a restart. Missing parts keep their default:

```json
{
  "enabled": true,
  "providers": {
    "local": { "type": "ollama", "url": "http://127.0.0.1:11434" }
  },
  "models": {
    "standard": { "provider": "local", "name": "qwen3:4b-instruct" },
    "small": { "provider": "local", "name": "qwen3:1.7b" }
  },
  "defaultModel": "standard",
  "agents": { "agent-01": "small" },
  "activities": { "agent-01": { "report": "standard" } }
}
```

- **Order:** the task, then the employee's model for this kind of work, then the employee's model, then the one of the office. `modelFor` in the shared package and `chooseModel` in the backend follow it, and a test compares them.
- **Kinds of work:** `conversation`, `task`, `plan`, `report`, `meeting` and `memory`. They are chosen for each employee. A model for a task counts for everything that is asked for this task, also its plan and its final report, but not for its parts.
- **Only what is there:** the list comes from the provider at this moment. Ollama's models that run in its cloud are left out. A model that isn't installed can't be chosen, and nothing is downloaded. If a chosen model is removed later, requests fail with that reason. No other model steps in.
- **Requests that wait or run** keep the model that was chosen for them.
- **A model is named by both** its provider and its own name there. So Claude and OpenAI fit in without a change to tasks, attempts or the database.
- **The file** is replaced as a whole, so a stop leaves the earlier or the new one. A file with a mistake, or one that was edited while the office runs, is never overwritten: the page says so and changes nothing.
- **What was chosen is saved for every attempt,** before the model is asked: in tasks, meetings and answers, and in `ai_requests` also for suggested memories and questions about a meeting. So failed, cancelled and interrupted attempts have it too. It is missing if no model could be chosen, and for attempts before version 17 that had no provider saved.
- **Older versions** of the office refuse the entry `activities`. They then start with the AI off until it is removed.
- **Upgrade:** install the new model in Ollama, then choose it. No employee has to change.
- **Mistakes** in the file switch the AI off, and the terminal says why. The office still starts.
- **No secrets:** unknown entries are refused, so an API key cannot be put in this file.

### Adding Claude and OpenAI

Both are required for version 1.0 and planned for P24 A to C, with OpenAI image generation. Ollama stays as an optional local provider.

Neither is built, and the settings refuse both today. The provider interface fits them: on 30 December 2026, two throwaway adapters in the style of Claude's Messages API and OpenAI's Responses API worked with it against an invented local server. No real service was contacted.

- **Stays the same:** agents, the choice of model per agent and task, the queue, cancelling, the time limit and the gateway.
- **Has to be added:** an adapter with a fixed official address, its type and model names in `settings.ts`, protected storage for the credentials, its `parallel` setting, and problems such as a refused sign-in, a usage limit or a declined answer. Image generation needs its own kind of request, because the interface so far only returns text.
- **Required by the owner:** consent before older conversations, projects or memories are sent, a check for sensitive information, the provider and the model saved before the start, limits for each model, and no automatic switch. See [OD-23](../roadmap/OPEN_DECISIONS.md#requirements-for-external-providers).
- **Has to be decided first:** the owner's approval, the sign-in method and what may leave this computer, as in [OD-16](../roadmap/OPEN_DECISIONS.md#od-16-ai-providers-subscriptions-and-costs).

## Conversations

Saved since P15 C. `agents/instructions.ts` holds the instructions of the seven employees, `conversations/conversationStore.ts` reads and writes what was said, and `conversations/conversations.ts` decides what a model gets. The choices are recorded in [OD-23](../roadmap/OPEN_DECISIONS.md#od-23-how-conversations-are-saved-and-searched).

- **Instructions** are found by the employee's stable ID. Rules for everyone come first: write complete drafts at once, name assumptions, and never claim an action. Because this part is the same, Ollama remembers it and changing employees stays quick. Then come the role, personality, expertise and way of working. The personality comes from the [database](#stored-employees). Increase `INSTRUCTIONS_VERSION` with every change.
- **Reminders:** a small model forgets rules in a long text, so the backend adds a short reminder to the message for the model only. It gives the language of the answer and the dates of named days. When a message asks for an action or for current facts, it adds that the employee cannot do that. `language.ts`, `dates.ts` and `requests.ts` find this with word lists in code. A wrong guess changes the wording of an answer and never what is allowed.
- **Languages:** the answer follows the CEO's message, not the interface. A message without a clear language, such as "ok", keeps the one used before. The interface language counts only for the first message, unless the employee has a preferred language. Charlotte also teaches English, French, Czech and Spanish, listed as `teaches` in the team data, and explains in the CEO's English or Portuguese.
- **No powers:** instructions are only words. An answer is shown and never reaches the gateway.
- **Several with each employee:** a model gets the messages of the one conversation that is asked in, never those of another one, also not with the same employee. What should be known everywhere is a [memory](#memories).
- **Project:** the CEO can write up to 1,500 characters of background for one conversation. It stands at the end of the instructions, with a note that it allows nothing new. Text that looks like a password or key is refused, as in memories.
- **Put together at the last moment:** what the model gets is decided when it is free, with the memories that are [allowed then](#when-something-is-taken-away).
- **Saved while it happens:** the question is saved before the model is asked, the answer about every two seconds and at its end. A new conversation is saved with its first message, so no empty ones are left over.
- **After a restart** everything is there again. An answer that was not finished keeps what was saved and is marked as *interrupted*. It is never repeated by itself.
- **Title:** the beginning of the first message, until the CEO chooses one.
- **Archiving** puts a conversation aside. It can be read and searched, but takes no message until it is taken out again.
- **Deleting** one or all removes every message for good, also while an answer is written. Memories that the CEO confirmed stay. Earlier [backups](#backups) still contain what was deleted.
- **Turns and messages:** a turn is the record of one piece of work: which employee, state, provider, model and times. Its messages are rows of their own, in order. The CEO's message is written with the turn, and the answer gets its row with its first words, so a turn without an answer has only one message. See [Messages](#messages).
- **Later models:** every finished answer keeps the names of the provider and the model, and whether it was invented for a test. Conversations use the same `ai.generate` as everything else and know no provider, so a change of model needs no change here. What has to be built before anything may be sent to Claude or OpenAI is listed in [OD-23](../roadmap/OPEN_DECISIONS.md#requirements-for-external-providers). Until then nothing leaves this computer.
- **Length:** at most 4,000 characters for a message and 768 tokens for an answer. When the project and the history pass 6,000 characters, only about the last 2,000 are kept for the model, and a line in the chat shows where it still reads. All messages stay saved. There can be 500 conversations.
- **Stopping:** the stop button, deleting the conversation, signing out, and keeping every page closed for 30 seconds all stop the model. What was written so far stays.

### Messages

```text
conversations ─┬─ conversation_turns ─┬─ messages ─── message_parts ─── files (reference)
               │                      └─ turn_memories
               └─ title, project
```

| Part of the structure | Today | Prepared for |
|---|---|---|
| `messages.role` | `user`, `assistant` | `tool` |
| `messages.agent_id` | The employee of the conversation | Several employees in one conversation |
| `messages.position` | The message, then the answer | Any number of messages in a turn |
| `message_parts.kind` | `text` | `image`, `document`, `tool_call`, `tool_result` |
| `message_parts.file_id` | Empty | A file of the office. Never a copy: a deleted file leaves an empty reference |
| `message_parts.call_id` | Empty | The office's own ID, which joins a result to its call |

- **Nothing of this is active.** No code writes tool messages, files or messages of other employees. The database refuses combinations that make no sense, such as a text with a file or a result without a call.
- **For any provider:** the names are the office's own. An adapter translates them, so that no conversation belongs to one provider.
- **The model's version of a message**, with the reminders, is `for_model` beside the text. The page never gets it.
- **Encrypted** are texts, captions, and what a tool gets or returns. Each is bound to its conversation, turn, message, speaker, position and kind, so nobody can move it or change who said it.
- **A turn on the page** still has one message and one answer. If a turn has several of one side, their texts are put together in order. A better view comes with the first feature that needs it.
- **Who may take part or read** in a conversation of several employees is not stored yet. That is a matter of permissions and belongs to P17.
- **Upgrade from version 9:** all texts are opened and encrypted again for their new place, in one transaction and after the encrypted copy. An entry that was already damaged is carried over as it is, so that it neither gets lost nor keeps the office from starting. The time of an old answer is the time when it ended, because its beginning was not saved. On the target Mac, 20,000 messages with answers took about three seconds.

### Messages sent again

A connection can break after a message was saved and before the page hears of it. So each message says which one it follows: `after` is the ID of the last message that the page has seen, or 0. The IDs in a conversation only ever grow, also when the clock is put back. The backend looks at the first readable message after that one:

| What follows there | Result |
|---|---|
| Nothing | It is a new message |
| The same text | It has already arrived. It is confirmed with 202 and not asked again |
| Another text | The page is behind. Refused with 409 `outdated`, or with `already_answering` while an answer is unfinished |

- **At once:** Node handles one such request after the other, and nothing in between waits. So of several equal requests, only the first one is asked.
- **Meant:** the same words again are a new message as soon as the page has seen the first one.
- **In the page:** as long as nothing newer is known, sending the same text again repeats the same request. The page also remembers a message without a confirmation. If the message turns up through a live event or when the conversation is loaded, the field is emptied and the problem disappears. The page never sends anything by itself.
- **Behind:** the page loads what is newer, keeps the text in the field and says why. The CEO then decides whether it still fits.
- **Two windows:** the same text after the same message counts as one, also if it was typed in both.

Nothing about this is stored besides the messages themselves, so it also holds after a restart and a restore, and needs no new version of the database.

### Search

Built in P15 C, in `search` of the backend.

- **What it finds:** titles and descriptions of tasks, names and folders of files, and titles, projects, messages and answers of conversations. Every word must occur, also as a part of a longer one. Accents and capitals don't matter. The contents of files, the results of tasks and memories are not searched. Memories have a search on their own page.
- **No index:** each text is opened for one search and then forgotten. A list of words on the disk would be an unprotected copy. On the target Mac, searching 20,000 messages with their answers took about two seconds and never held up the backend for more than about 20 milliseconds.
- **People** are found in the interface, because their titles are translated only there.
- **For the CEO only.** It needs the session and the CSRF token. Employees and models can't search.

## Tasks

Built in P14 C, in `tasks` of the backend. `taskStore.ts` is the only code that changes a stored task, each time in one transaction. `tasks.ts` gives tasks to the AI.

- **From the CEO only:** no agent and no text of a model can create, change or start one. The parts of a [mission](#missions) are created after the CEO has accepted them.
- **One at a time:** a task waits in the database, the high priority first and then first come, first served. Only the next one is given to the [queue](#queue), so a conversation can come in between. It skips employees who are busy with a message. While an employee works on a task, the chat says so and takes no message.
- **Any provider:** a task uses the same `ai.generate` as a conversation, with the same instructions and the same choice of model. The attempt records which model wrote the result.
- **The result is a text.** It never reaches the gateway or a tool. Only a [plan](#missions) does. Nothing is sent, booked or changed outside the office.
- **Completed** needs a complete text. An empty one is a failure. One that reached the length limit of 1,024 tokens is a failure too, and its text is kept and labelled as incomplete.
- **Nothing is tried again by itself** after a failure. The CEO starts it again, and every attempt is kept.
- **Signing out or closing the page** doesn't stop tasks.
- **Deleting:** since P20 B, alone or as a whole mission, see [Permanent deletion](#permanent-deletion).

| From | To |
|---|---|
| `draft` | `queued`, `cancelled` |
| `queued` | `running`, `waiting_input`, `awaiting_approval`, `cancelled` |
| `running` | `completed`, `failed`, `cancelled`, `waiting_input`, and `queued` only after a restart |
| `waiting_dependency` | `queued`, `waiting_input`, `cancelled` |
| `waiting_input` | `queued`, `waiting_dependency`, `cancelled` |
| `awaiting_approval` | `queued`, `waiting_input`, `cancelled` |
| `failed`, `cancelled` | `queued`, `waiting_dependency` |
| `completed` | Nothing |

`waiting_dependency` is a task whose parts are not finished, or a part that needs others. `awaiting_approval` is a task that needs the CEO to [approve a protected file](#approvals-in-tasks). In the interface, `waiting_input` is called *Waiting for you*.

### Missions

Built in P16 A and B, and P17 B. `missions` of the backend holds the rules, the request for a plan, the reader of the answer and the request for the final report. `tasks/plans.ts` stores plans, `tasks/reports.ts` stores what a report is based on, and `taskStore.ts` creates the parts. The choices are recorded in [OD-24](../roadmap/OPEN_DECISIONS.md#od-24-how-employees-plan-and-delegate).

A mission is a task with *Plan with the team*:

1. The task runs, and the model suggests parts with an employee, a title and a description, or asks questions.
2. `missions/planning.ts` reads the answer. It must be exactly one JSON object of the expected form. Unknown employees, further fields, too many parts, the same part twice, circles between parts, hidden characters or something that looks like a secret make the whole plan invalid. The task has then failed, and nothing was created.
3. A valid plan is saved encrypted, and the task waits for the CEO. Only questions also wait: the CEO completes the description and lets it be planned again.
4. The CEO leaves out parts, accepts or rejects. Accepted parts become queued tasks, all in one transaction.
5. The task waits for its parts. When all are completed, the employee who made the plan writes the [final report](#final-reports), and the mission is completed. If a part has stopped, the CEO decides.

- **Permissions decide, not the plan:** every part goes through the [gateway](#security-gateway) as `task.create`, for the employee who plans and for everyone above in the same mission. So a part never reaches further than the task it comes from. It is checked when the model is asked, when it answers and when the CEO accepts.
- **Who may:** the permissions of today let Sophie give parts to everyone, and the others to their own department and Research. Paul could only ask himself, so he can't plan with the team.
- **Limits:** see [Initial limits](#initial-limits). A part can be divided again, if the CEO chooses that for it. The number of parts counts for the whole mission and its whole life, also cancelled ones.
- **Once:** unique indexes allow one open plan and one accepted plan for each task, and one task for each part of a plan. Accepting again changes nothing, and another choice for the same plan is refused.
- **After a change** of the title, description or employee, or a new start, an open plan can no longer be accepted.
- **After acceptance** the task can't be edited or planned again. Its parts can be changed and started again until the final report is written. Cancelling the task cancels everything below it.
- **The parts are texts of a model.** Each one records which employee suggested it, and is never a source for suggested memories.
- **Memories:** see [Use in an answer](#use-in-an-answer). A mission uses only what everyone in it may use.
- **Parts can need each other**, see [Dependencies](#dependencies). Otherwise they don't know of each other.
- **Any provider:** `ai.generate` accepts an optional JSON schema. The adapter for Ollama passes it on, and another one may ignore it, because the backend checks the answer in any case.
- **Prepared for later:** the code names no employee and no department. `missions/rules.ts` holds every limit of a mission and how independent an employee may be. The request, the form of the answer and all checks take the numbers from there, also how much one part can need and be given, so they can be adjusted for a more capable provider. A longer plan can also need a higher limit for the length of an answer, which belongs to the [AI models](#ai-models). The only level is `review`, which needs the CEO's acceptance. New employees and departments (P22) need only permissions.

### Dependencies

Built in P16 B. A part of a plan can need the results of other parts of the same plan. The CEO sees this in the plan and accepts it together with the parts. It can't be changed afterwards.

- **Only what can be done:** `missions/dependencies.ts` refuses a plan with a circle, an unknown part, a part that needs itself or the same one twice. This is checked when the model answers and again when the CEO accepts. A part can't be accepted without the ones it needs.
- **Waiting costs nothing:** a waiting part is only a state in the database. It holds neither the model nor its employee.
- **Started by completion only:** when everything it needs is completed, a part goes into the queue in the same transaction. The query for the next task and the start check it once more.
- **When a needed part stops**, because it failed, was cancelled or waits for the CEO, all parts after it wait for the CEO with that reason. If the CEO starts it again, they wait for it again and go on by themselves. A part never runs without what it needs.
- **The emergency pause** also holds parts that wait. Afterwards the CEO starts each of them. One that needs another started part waits for that.
- **Divided again** only if it needs nothing itself. A part that others wait for can be planned with the team since P17 B: they get its final report, and never its plan. A part that needs others can't, so the text of a colleague never leads to a new plan.

### Final reports

Built in P17 B. When a divided task has its results, the employee who divided it combines them into one text. This is an ordinary request in the normal [queue](#queue), and `missions/report.ts` writes the question. The choices are recorded in [OD-25](../roadmap/OPEN_DECISIONS.md#od-25-how-meetings-and-mission-results-work).

| How the parts stand | What happens |
|---|---|
| All are completed | The report is written by itself |
| Some are completed, and none goes on | The task waits. The CEO starts a part again, or agrees to a report with gaps |
| None is completed | There is nothing to combine. The CEO starts a part again or cancels |
| One waits in the queue, runs or waits for another one that does | Nothing. No report starts before that has ended |

- **The backend knows what is missing, not the model.** Each report records every part as it was at that moment: its author, its state, the attempt whose text was used, or why there is none. The interface shows this below the report. The model is told what is missing too, but nothing depends on whether it says so.
- **A report with gaps** begins with a note that names each missing part, its employee and whether it failed, was cancelled or wasn't finished. The backend writes the note into the saved text, so it stays there in a file and when the text is given to a colleague. The board and the task show the gap as well.
- **The approval** counts for exactly the version and the gaps that the CEO saw, and for one report. If another text can't be used when the report starts, the task waits again with the reason. A pause, a failure, an interruption or a part that is started again ends it. The database refuses a report with gaps that has no approval.
- **On more levels:** a divided part writes its own report, which then goes into the one above. If it had gaps, the report above has a gap too and needs an approval of its own.
- **Left out for safety:** a finished text is used under the same rules as [between employees](#what-employees-give-each-other): permission to work with its author and with everyone whose text went into it, memories that the writer may use, nothing that is only a secret, and not damaged. Otherwise the task waits with the reason, and the CEO can agree to a report without that text. All of this is checked again when the model starts.
- **Closed afterwards:** while a report waits, is written or is completed, no part below it can be started, changed or divided (`mission_closed`). Otherwise the record would no longer be true. When a report is completed, parts that were still open are cancelled. The CEO confirms this separately for exactly the parts that are listed, on all levels. A report that starts by itself never cancels anything.
- **Nothing by a detour:** the model learns of a finished part that is left out only its author and that it is missing, not its title. The CEO still sees the title in the record.
- **Numbers:** the model can calculate wrong totals. For later reports with numbers, [OD-25](../roadmap/OPEN_DECISIONS.md#od-25-how-meetings-and-mission-results-work) recommends that the backend calculates them from checked fields. This is not built.
- **Length:** 5,500 characters for the task, what is remembered and all results together. A short result leaves its room to longer ones. What is cut has a mark, and the exact texts that were given are on record.
- **Failed reports** can be asked for again. A second completed report for the same task is refused by the database.
- **Which attempt was what:** every attempt records whether it was a plan, a result or a final report. A plan is therefore never passed on as a result.
- **Any provider, any employee:** the code names nobody, uses no form of answer that a provider would have to support, and takes the limits from `missions/rules.ts`.

### What employees give each other

Employees don't chat. The only message between them is the result of a completed part, given to a part that needs it or to the employee who writes the [final report](#final-reports). `missions/messages.ts` prepares it.

| Rule | How |
|---|---|
| Only along accepted dependencies | There is no other way to send or to ask for something |
| Permissions of this moment | Everyone above in the mission must still be allowed to give work to both employees, and to everyone whose text went into the result. Otherwise the part waits for the CEO |
| No private data | A mission uses only memories that everyone in it may use. Every attempt records which ones went into it, also by way of others. If the receiver may no longer use one of them, or it was deleted, the result isn't given. A corrected text doesn't matter |
| No secrets | Lines that look like a password or a key are left out, with a mark at that place. If nothing remains, it isn't given |
| Only material | It stands before the task, every line marked with `>`, and never in the instructions. The receiver has no tool |
| Limited | 5,000 characters for all results of a part together. Longer ones are cut, with a mark at the end. The number is in `missions/rules.ts` |
| On record | The exact text that was given, encrypted, with both attempts, the author, the model and the time. The CEO sees it in the task |

If a part can't go on, the task, the list of parts and the board name the reason:

| Reason | Meaning |
|---|---|
| `dependency` | A needed part has failed, was cancelled or waits for the CEO |
| `not_allowed` | The permission to give this work is gone, for this employee or for the author of a needed result |
| `memory_revoked` | A memory behind it was deleted, or taken away from this employee |
| `not_shared` | A needed result looks like a secret as a whole |
| `unreadable` | A needed result is damaged |

Permissions and memories are checked when the request is prepared, and again at the moment when the model starts. The permission of the employee is checked in this way for every part, also for one that needs nothing. They are checked once more before a result is saved, and at once when [something is taken away](#when-something-is-taken-away). A result that was given stays on record with the task that used it, also if a permission changes later.

### Meetings

Built in P17 A, in `meetings` of the backend and of the interface. The choices are recorded in [OD-25](../roadmap/OPEN_DECISIONS.md#od-25-how-meetings-and-mission-results-work). A meeting is a discussion in writing. Since P17 C it can be seen in the [conference room](#the-conference-room), and the CEO can take part.

1. The CEO writes the topic, the purpose and the agenda, chooses the participants and who leads, and can name a task. Or an employee proposes all this when the CEO asks in a task. Both are drafts that the CEO can change.
2. The CEO starts it. No route, model or employee can do that instead.
3. Ordinary code decides who speaks: everyone in the same order, equally often. Each contribution is one request in the normal [queue](#queue). If an employee is busy, the meeting waits for its turn and holds nothing.
4. After the last contribution, or when the CEO ends it early, the leader writes the minutes. If the CEO attends, the meeting waits after the last contribution (`your_turn`) until the CEO asks for them. `meetings/readAnswer.ts` accepts them only in the expected form.
5. The CEO chooses action items. Each becomes a draft of a task.

| State | Meaning |
|---|---|
| `draft` | Prepared or proposed. The only state in which it can be changed |
| `running` | Somebody speaks or writes the minutes, or waits in the queue for it |
| `waiting` | Stopped, with the reason. Only the CEO lets it go on, ends it with minutes or cancels it |
| `completed` | It has minutes. There is no other way to get here |
| `cancelled` | Ended without minutes |

- **What a participant is given:** topic, purpose, agenda, who takes part, the title and description of the task, and what was said. Never the result or the files of the task. What others said is marked line by line as material, as in [What employees give each other](#what-employees-give-each-other), and lines that look like a secret are left out with a mark.
- **Which tasks:** only those that the CEO has written. The words of a part or of a task from another meeting come from a model.
- **Memories:** only those that every participant may use. Each contribution records them. Before each request the backend checks that the employee still works here and may still use everything that went into the discussion. Otherwise the meeting waits with `not_allowed` or `memory_revoked`.
- **Minutes:** every decision, question and action item names the contributions that it is based on. If one doesn't exist, if somebody who was not there gets work, if the same work is there twice or if anything else is wrong, all of it is refused. The discussion stays, and the CEO can ask for new minutes. Participants, order, times and state come from the database, never from the model.
- **Decisions** in the minutes are suggestions. They change nothing.
- **Action items** need the permission `task.create` of the person who gets the work, for their own department, at that moment. A task from a meeting keeps its origin: it is no source for suggested memories, can't lead to another meeting, and starts only while its employee may use every memory that went into the discussion. The same holds for the parts of such a task.
- **Proposals:** only the permissions decide whom an employee can name, as for [plans](#missions). There is at most one open proposal for a task.
- **Stopping:** the emergency pause, a restart, a restored backup and *Cancel all* let a running meeting wait. The unfinished contribution is dropped, finished ones stay, and the number of contributions doesn't start again. Signing out doesn't stop it, as for tasks.
- **Once:** the database refuses a second text with the same number, a second running request for a meeting and a second task for an action item.
- **Any provider, any employee:** the code names nobody. All limits are in `meetings/rules.ts`, and the page gets them from the backend. The number of contributions is fixed when a meeting starts, so a later change doesn't affect it.

#### The CEO in a meeting

Built in P17 C. The CEO observes unless *I take part* is chosen, before or during the meeting. An observed meeting works as before.

- **Remarks:** up to 300 characters, to everyone or to one participant. Whoever speaks at that moment finishes. A request that is still waiting for the model is made again, so that it holds the remark.
- **Answers** come before the next contribution. A question to everyone is answered by the leader, and the CEO can ask others as well. Without *Ask for an answer* the next speakers only read the remark.
- **Three separate limits:** contributions, remarks and answers. None uses up another. When no answers are left, a remark is still saved and read.
- **One row of numbers:** contributions, answers and remarks are counted together in the order of the discussion, so the minutes can refer to each of them. The database refuses a number that is taken.
- **A remark is material**, marked like the words of the employees. It allows nothing, and a question of the CEO is no decision.
- **If the model can't take it all in:** older texts of the employees are shortened for this request, the oldest first, each with a mark. The full texts stay saved, and the page says it. **Remarks of the CEO are never shortened or left out.** If the request is still too long, the meeting waits with `too_long`.
- **An answer that fails** lets the meeting wait. The CEO tries again or goes on without it.
- **Pauses:** in an ordinary pause of the meeting the CEO can still make remarks. In the emergency pause this is refused.

#### The conference room

Built in P17 C. **The backend never waits for the 3D office.** It holds a whole meeting without any page. The page only shows what `live/presence.ts` reports.

- **Who is there:** the state of each employee holds the meeting, the part in it and the position. The parts come only from the queue and the meeting: `thinking` while the model reads, `speaking` while it writes, `listening` while somebody else speaks, `minutes`, `waiting`, and `busy` for other work.
- **When they are there:** while a meeting runs, waits for the CEO or was paused by the CEO. After the emergency pause, a restart, a failure, a cancellation or the minutes they go back. This is kept in memory only, so the room is empty after a restart until the CEO goes on.
- **Other work in a pause** is done at the own desk. Who has other work while the meeting runs stays seated, and the sign shows the real work.
- **Chairs:** `meetingSeats.ts` takes the 12 chairs that are in the room. The participants get them from the middle outwards in their order, the CEO gets one from the other end. So nothing has to be stored, and two people can never get the same one.
- **Ways:** `people/trips.ts` finds a way from any chair or place to any other. At most one way is calculated for each picture.
- **Meeting each other:** nobody comes closer than 0.6 m. Whoever comes later in the team gives way: this person stops at 1 m and looks for a way around after 0.5 seconds, everyone else after 3.
- **Last resort:** somebody is placed at once only after 15 seconds without a step, after 180 seconds in all, with reduced motion, or when a page opens.
- **Lost connection:** they stay for 60 seconds, because the way is long.
- **The CEO** can take a free chair with *Take a seat*. A movement key, a click on the floor or *Stand up* ends it. Sitting is not needed to take part.
- **Without 3D** the same signs and words are in the directory, the profile and the meeting itself.

### Never twice

- The state of the task and the new attempt change in one transaction, and only from `queued`.
- Unique indexes in the database refuse a second running attempt for the same task or the same employee.
- Starting needs the version that the CEO has seen, so two windows or a double click start it once.
- The backend looks at unfinished tasks only once it listens on its port. A second backend started by mistake can't get that far, so it never repeats the tasks of the first. This holds because the port is fixed. If it could be chosen, the data would need a lock of its own.

### After a restart

| What was left | What happens |
|---|---|
| Queued | Stays in the queue and goes on |
| Running | The attempt counts as interrupted. Waits for the CEO, always |
| A plan that waits for the CEO | Still waits |
| A task with unfinished parts, or a part that needs others | Goes on waiting for them. Completed parts are not repeated |
| Anything, while the office is paused | Waits for the CEO |

An interrupted attempt is never counted as completed, and what it had written so far is dropped. A normal end of the backend is treated like a crash. A result that can't be saved also counts as interrupted.

The [emergency pause](#supervision) puts running and queued tasks, and those that wait for their parts, into `waiting_input`. No plan can be accepted meanwhile, but one can be rejected. Resuming starts none of them.

## Files

Built in P14 D, in `files` of the backend and of the interface.

- **Contents** are in the folder `files` of the private data folder, outside the source tree. Each is encrypted for its own ID, so two that were swapped are noticed. The ID is random and is the only name on the disk.
- **Names and folders are labels** in the database. They are never part of a real path, so no name can lead out of the folder. They still have to be plain relative paths, because the tool `file.read` asks for them.
- **Paths:** the [rules for folders](#folders-and-paths) are the same for files, the database and backups.
- **Opening** refuses links, files with a second name elsewhere, another size and changed content. If the folder itself is replaced while the office runs, nothing is read or written.
- **Kinds:** text, Markdown, CSV, JSON, PDF, Word, Excel, PowerPoint, PNG, JPEG, WebP and GIF. The content must match the ending. Programs, HTML, SVG and Office files with macros are refused.
- **Nothing is run or sent.** The interface shows text and pictures itself and saves everything else to the computer. There is no upload to other services.

### Who may read a file

Every file is in one area. The areas are the scopes of `file.read` in the [permissions](#security-gateway), so there is one set of rules and not two.

| Area | Who may read it, besides the CEO |
|---|---|
| Only me | Nobody. This is chosen first |
| Workspace of one employee | Only that employee |
| Finance, academic, language and research documents | Will, Julia, Charlotte, Paul |
| Project files | Alex and Daniel |
| Approved summaries | Sophie |
| Security logs | Alex, and Sophie with approval each time |

- **From the stored permissions:** if one is taken away, the interface and the checks follow at once.
- **Belonging:** a file can only be given to an employee who may read it, or to a task of such an employee. It can always be moved to a stricter area.
- **Permission is not enough:** an employee reads a file only when the CEO attaches it.

### Files that employees read

Built in P18 D, in `files/reading.ts` and `files/prompt.ts`. The choices are recorded in [OD-20](../roadmap/OPEN_DECISIONS.md#od-20-when-employees-may-read-files).

- **Only the CEO chooses.** A file is attached to a task or to a message, by its ID. No employee or model can list files, look for one or ask for one, and no path is accepted. A file that only *belongs* to a task is not read.
- **Kinds:** text, Markdown, CSV and JSON. PDF, Office files and pictures can't be attached.
- **Limits:** 3 files and 5,000 characters for all of them together. The local models have room for 4,096 tokens, and need more of it for digits, signs and other scripts. So these count three times, and a table with many numbers is cut earlier. Short files leave their room to the longer ones. With files, a task has less room for its description and for texts of colleagues, and a conversation for earlier messages.
- **Marks:** where a text was cut or a line left out, a mark in the text says so, and the interface says *not complete*.
- **Every read asks the gateway,** with the stored permissions of that moment, for each file. All permissions are checked before the first file is opened, and if one is missing, nothing is read. Areas that need an approval each time are open only to a task whose approval was used, see [Approvals in tasks](#approvals-in-tasks).
- **Checked again:** when it is attached, when it is this request's turn, at every change of permissions or files while the model works, and before the result is saved. A task then waits for the CEO with the reason, and a message is stopped.
- **Untrusted:** files are never part of the instructions. They come before the words of the CEO, with `>` in front of every line, so a file can't pretend to end and go on as the CEO. Nothing that a file says can use a tool.
- **Secrets:** lines that look like a password, key, token or card number are left out.
- **This computer only:** a request that holds words of a file, or earlier answers based on one, is refused with `local_only` if its provider isn't local. No other provider steps in.
- **What was read is recorded:** the version of every file, and whether it was complete, in `execution_files` for an attempt and as a part of the message. Names are shown as they are now. The words of a file are not copied there.
- **Colleagues:** a result based on a file carries this with it, through every part of a mission. It is given on only to somebody who may read all those files. The final report names them too, as *through a colleague*.
- **Kept results:** a result in the workspace of an employee can be attached only if this employee may also use the files and memories behind it. The CEO releases it for others by moving it to a shared area such as *Approved summaries*.
- **Deleted files:** it stays recorded that there was one, without its name. Nobody can be given a text that was based on it.
- **Not with a divided task:** a task with files can't be planned with the team. Files can be attached to its parts.
- **Upgrade to version 18:** two new tables and two columns. Nothing stored before is written again, and no file is attached by it.

### Results and later generated files

*Save result as a file* keeps the text of an attempt as Markdown, in the workspace of the employee who wrote it. Only the CEO can do that. The file points to its attempt, so the model, whether the text is complete and whether it was invented for a test stay known.

Later pictures, reports and other documents of an AI use the same way: origin `generated`, the attempt that made them, and the relation `output` to the task. They need no other table. The Reports page (P23) and generated images (P24 C) build on it.

**After its task was deleted,** a saved result belongs to the CEO alone (`ceo-private`) and points to no attempt. Nobody knows any more what it was based on. So an employee can't read it in an own workspace either, only after the CEO has moved it to a shared area.

### After a crash

An entry is `storing` until its content is complete, and `deleting` until it is gone. At the next start both are removed. Contents that the database doesn't know are reported and left alone, because they can belong to a newer database when an older copy was put back.

There is no bin. Files are not in the copies made before an upgrade, but they are in every [backup](#backups).

## Backups

Built in P15 B, in `backups` of the backend and of the interface. The CEO manages them in *Settings*, under *Backups*. The choices are recorded in [OD-22](../roadmap/OPEN_DECISIONS.md#od-22-where-backups-are-and-how-they-are-restored).

### What a backup is

A private folder such as `office-backup-20300101-120000-1a2b3c4d`, in `backups` of the private data folder:

| Part | Holds |
|---|---|
| `manifest.json` | When and how it was made, `office-keys.json`, and an encrypted list of all parts with their size and SHA-256 |
| `office.db.encrypted` | The whole database: employees, permissions, memories, conversations, tasks with their history, what is known about files, the settings of the interface, and the password as a hash |
| `settings.encrypted` | The AI settings and the backup settings |
| `files/` | The files, encrypted as they are in the office |

- **Later tables come along by themselves**, such as employees that the CEO adds and layouts of the office. A new folder or settings file beside the database must be added in `create.ts` and `restore.ts`.
- **No readable key and no readable text.** `office-keys.json` holds the key only in encrypted form. The Keychain key and the recovery key are never in a backup.
- **All or nothing:** it is written under another name, opened and checked as a whole, and only then gets its real name. A file that was already damaged doesn't prevent a backup. It is counted and shown.
- **Not included:** the emergency pause, the backup history, the address of the second folder, and AI models.

### When they are made and kept

- **Automatically** once a day by default, or twice a day or once a week. The backend checks a minute after its start and then every 10 minutes. It only works while the office runs, and what was missed is made up at the next start. After a failure it tries again an hour later and shows a notification.
- **Kept:** the newest automatic one of each of 7 days and of each of 4 weeks by default. Those that the CEO made, and those made before a restore, stay until the CEO deletes them or turns on a [rule](#deletion-by-age) for old backups.
- **Second folder:** the CEO can choose one, for example on an external disk. If the disk is missing, the backup on this Mac is made anyway and copied later. The [rules for folders](#folders-and-paths) hold for it too. The office's own folder, code repositories and folders that a known online service uploads are refused. Nothing is ever uploaded by the office.
- **Records:** `backup-settings.json`, `backup-destination.json` and `backup-history.json` are beside the database, so that a restore doesn't take back what happened since. They hold no private words. `retention.json` is there too, encrypted. It is in no backup, and every restore removes it.

### Restoring

1. The CEO chooses a backup, reads what it holds and gives the password again.
2. Everything is decrypted and checked in a folder of its own: every hash, the database, its version and each file. An older version is upgraded there. A damaged backup, one with another key or one from a newer version is refused, and nothing has changed. If one of two copies is damaged, the other is tried.
3. The office closes, and its present state becomes a backup of its own (*Before a restore*). If that fails, nothing is replaced.
   Then the present [audit log](#audit-log) goes into the prepared data, with an entry about the restore. The usual 90 days still count. If the backup has entries that the present log doesn't know, both are kept. With the key of another office, or if the present log can't be read, the one of the backup counts, and the entry says so.
4. `restore.json` records the exchange, and the folders are exchanged by renaming them. If the Mac stops in between, the next start completes it before anything is opened.
5. The office opens again in the same process. Everyone is signed out. The password is the one from the time of the backup. Tasks that were queued or running then wait for the CEO.

**On another Mac**, or when the office no longer starts, use `npm run restore-backup` in the terminal with the backend stopped. It asks for the recovery key if the Keychain has no matching key, and makes a new Keychain entry. It never removes an existing one. Data that can't be opened is moved unchanged into `replaced-…`. A backup made before there was a recovery key opens only with the original Keychain, and an older backup needs the recovery key of its time.

### Recovery checks

Built in P20 D. What to do in each case is in the [recovery guide](../RECOVERY.md), and in both languages in the Security Center.

- **Test restore:** `POST /api/backups/:id/test`, in the dialog of a backup. It uses the same code as a real restore, up to the exchange of the folders: every hash, the database with its key and links, a needed upgrade, every file, and then the number of employees, tasks, memories, files and conversations. All of that is in a folder `restore-test-…` in the private folder, which is deleted afterwards. What an interrupted test leaves is removed at the next start. If there are two copies, both are tested.
- **`npm run check-recovery-key`:** only reads `office-keys.json` and compares. It shows nothing that was typed, allows three attempts, and needs no password, because it gives nothing away. Then it restores the newest backup on this Mac for a test, with a store for keys that is only in memory. So the Keychain isn't used for that, just as on another Mac.
- **It works while the office runs,** and also if the database is damaged or the Keychain entry is missing. An older database is not opened, because that would upgrade it. The result is then not recorded.
- **Recorded** in the audit log: a right key, a wrong one after three attempts, and a successful test. A failed test is recorded like a damaged backup.
- **The Security Center** shows the last success of both, from the audit log, so of the last 90 days. A new recovery key counts as not checked. Using the key with `use-recovery-key` counts as a check.
- **Guided restore:** before the password, the dialog says when this backup was last tested, or that it never was.

### Settings of the interface

Language, theme, brand and the other [preferences](#application-interface) stay in the browser. A second after a change, the page also sends them to the backend, which keeps them encrypted. The browser takes this copy over only if it has no settings itself, for example on another Mac, or once after a restore. Each value is checked like a saved one.

### Limits

- A backup on the same disk doesn't help if the disk is lost. Only the second folder does.
- Synchronised folders are recognised by their usual places and names only.
- Each copy on another disk needs its full space. On this Mac, unchanged files share theirs.
- Someone who has the Mac and the CEO's account can delete backups.

## Restart and recovery

What each part does after a restart, a crash or a restore. `restart.test.ts` in the backend checks all of it together since P15 D.

| Part | After a restart or crash | After restoring a backup |
|---|---|---|
| Employees, permissions, memories, files | The same | As at the time of the backup |
| Conversations | The same. An unfinished answer keeps what was saved, is marked as *interrupted* and is never repeated | As then. An answer that was being written then is *interrupted* |
| Tasks | Waiting ones go on. A running one [waits for the CEO](#after-a-restart) | Finished ones and drafts as then. Everything queued or running waits for the CEO |
| Meetings | A running one waits for the CEO, with everything said until then | Ended ones and drafts as then. A running one waits for the CEO |
| Sign-in | Stays, for as long as the session lasts | Everyone is signed out |
| Emergency pause | Stays | Not part of a backup. The present one stays |
| Audit log | The same. After a crash, refusals that were only counted until then are missing | The present one goes on |
| Requests for approval | Waiting ones stay until they expire. Approved ones that were not used are withdrawn | All withdrawn |
| Suggested memories, activity feed | Gone. They are only in the backend's memory | Gone |

**Nothing twice:** the page chooses the ID of every task, file, memory, conversation and meeting. The same request again, also after a restart, adds nothing, and the same ID with other content is refused with 409. Changes need the version that was seen. A message names the one that it follows instead, see [Messages sent again](#messages-sent-again).

**How it is tested:** the tests start the office as a real process through `run.ts`, end it in order or kill it, and start it again on the same data. They compare everything that the CEO can find, and what a model was asked. The data is synthetic, in a temporary folder. `testKeys.ts` stands in for the Keychain, so the tests also run on Linux and never reach a real key. `runOffice` accepts another kind of key store only from code: no setting and no environment variable can replace the Keychain of macOS with it. The test process refuses every folder that is not temporary. What these tests share is in `testMac.ts`. `acceptance.test.ts` uses it since P19 F for the [security acceptance](../security/P19_ACCEPTANCE.md), and `regression.test.ts` since P20 F for the [other scenarios](../security/P20_ACCEPTANCE.md).

**Workers and time limits:** a password hash takes 128 MB and about 0.3 s on purpose. With one worker for each thread of the processor, hashes, databases and whole offices waited for each other, and tests with many hashes passed the usual limit of 5 s. `vitest.config.ts` therefore allows at most four workers, and since P20 F every test has a limit of 30 s, which only ends what hangs. Tests of speed measure processor time with `testTime.ts`, so other programs don't count. The hash itself is the same in tests as in the office.

## Memories

Built in P15 A, in `memories` of the backend and of the interface. The CEO manages them on the Files page, under *Memories*. The choices are recorded in [OD-21](../roadmap/OPEN_DECISIONS.md#od-21-who-saves-memories).

A memory is one short text of at most 600 characters. Its kind is preference, project, instruction or fact. There are at most 500.

### Who may use one

| For | Who may use it |
|---|---|
| One employee | Only this employee. This is private memory |
| Chosen people | The chosen employees, and everyone in the chosen departments |
| All employees | Everyone, also employees who come later |

- **Filtered first:** the database selects what an employee may use before any text is decrypted, compared or given to a model. A department counts as it is at that moment.
- **No tool:** a memory needs no permission of the [gateway](#security-gateway) and gives none.
- **Text only:** a memory can't point to a file. An answer is never a source of a suggestion, so no words of a file get into a memory that way.

### Suggestions

- **On request:** *Suggest memories* in a conversation or a task asks the employee. It isn't done after every answer, because it costs time on the local model. The request waits in the normal [queue](#queue), and can be paused and cancelled like every other.
- **From the CEO's words only:** answers of a model are never used as a source. At most three suggestions are taken from one request, and at least half of the topics of each must occur in what the CEO wrote. What is already known is left out.
- **Confirmed by the CEO:** a suggestion can be corrected, given to others or discarded. Until it is confirmed it is only in the backend's memory, nobody uses it, and signing out or a restart removes it.
- **Origin:** a saved memory keeps whether the CEO wrote it or who suggested it, with which model and from what, and whether the CEO changed the words. If the task behind it was deleted, the memory stays and says so, without an ID.

### Manual and automatic

`memory_settings` holds the mode. In *manual*, the only one available, every suggestion waits for the CEO. *Automatic* is prepared for later cloud models: what is suggested is then saved at once for that employee only, with the origin `automatic`, and can be corrected and deleted like the others. `automaticAvailable` in `memories.ts` decides whether it can be used, and says no. A changed database can't switch it on. Nothing asks for suggestions by itself yet.

### Use in an answer

- **Only what fits:** `relevance.ts` compares the words of the message with those of each memory, without a model. It takes at most 5 memories and 1,200 characters. General preferences and instructions may come along without a common word, at most 3.
- **Part of the message, not of the instructions:** the memories stand below the CEO's words, with a note that they allow nothing new. Personality and expertise stay in the unchanged instructions.
- **Not repeated** while the model can still read them further up in the conversation.
- **Up to date:** a memory that was changed, deleted or taken away is also removed from the earlier messages that the model reads. If it was deleted or taken away, the model no longer reads any [earlier message](#when-something-is-taken-away) of that conversation. The CEO still sees them until the conversation is deleted.
- **Tasks** use memories in the same way, chosen by title and description.
- **Missions** use only memories that everyone in the mission may use. While planning, that is also everyone who could get a part. Private memories therefore never reach a plan or a part, because others read those texts.
- **Any provider:** all of this happens before `ai.generate`. What may be sent to a cloud service is decided in P24.

### Secrets

`security/secrets.ts` refuses text that looks like a password, a key, a token or a card number. It is checked when the CEO saves and when a model suggests. It can't recognise everything, and sometimes refuses harmless text.

## Figures

Built in P14 E, in `figures` of the backend and of the interface.

- **Counted by the backend** in the database, never by the interface. `figures.measure` is around `ai.generate`, so it counts every provider in the same way, also later ones.
- **A request** counts when the model starts with it. One that only waited in the queue is not counted. It belongs to the period in which it began.
- **Saved for a request:** who, for a task, a conversation, suggested memories or a meeting, when it started and ended, how it ended, how many characters were written and whether it was invented for a test. These rows stay when a conversation is deleted, and hold no word of it.
- **A task** counts once, in the state it has now, on the day it ended. A failed task that is started again no longer counts as failed. A completed or failed one counts for the employee who worked on it, also if it was given to somebody else afterwards.
- **Unknown stays unknown:** if the backend was stopped by force, the time and length of that request are missing from the sums, and the interface says for how many. Earlier attempts were taken over when the database was upgraded, with the same rule. Conversations from before P15 C were never saved, so they are missing.
- **Characters, not tokens:** providers count tokens differently, characters are the same for all.
- **Counting never stops work.** If it fails, the answer still arrives, and the terminal shows a problem without any content.
- **Periods** start at midnight on this computer: today, 7 days, 30 days or everything. The page asks again when the day changes.
- **No scores, costs or budgets.** Movement and the animation demo in the 3D office are never counted.

## Supervision

The code is in `apps/backend/src/supervision`. Only the CEO's session with its CSRF token reaches it. No agent, model answer or tool can.

- **Emergency pause:** see [below](#emergency-stop). While paused, the API answers new messages with 423, and the queue refuses them too.
- **Approvals** are stored since P19 C, see [below](#approvals).
- **Test request:** the owner can create a labelled test request for an e-mail, which goes through the same steps and can never be used.

### Emergency stop

Built in P13 A and expanded in P20 E, in `control.ts`. The choices are in [OD-28](../roadmap/OPEN_DECISIONS.md#od-28-privacy-data-protection-and-security-recovery).

| Part | What the stop does | When it is not confirmed |
|---|---|---|
| Requests to the AI: answers, tasks, plans, meetings, suggested memories | The connection to the model is closed, the queue is emptied, and nothing new is taken | The model hasn't ended after three seconds. Its answer isn't used, but it may still be working |
| Automatic deletion | Ends before the next backup that it would delete. What is in the database goes completely or not at all | It ended with an error |
| Approvals | Open and unused ones are withdrawn | It couldn't be saved. Until then none can be used |
| Tasks | Running, queued and waiting ones wait for the CEO | It couldn't be saved. Nothing starts anyway |
| Meetings | A running one waits for the CEO | The same |
| Sessions, only with *Pause and sign out everywhere* | Every session ends at once | It couldn't be saved. Nobody is signed in anyway |
| The pause itself | Saved in the file `paused.json` | It couldn't be saved. A restart would end it |

- **Order:** first everything that runs is told to stop, then the pause is saved, and only then follows what needs the database. Each part is on its own, so one that fails never keeps the others from stopping.
- **Report:** how many of each part have stopped, are still ending, or are not confirmed. It holds only numbers. It comes with the live events, is saved with the pause, and is shown in the Security Center. If something is not confirmed, the pause button in the top bar has a warning sign and says so, as does the dialog for resuming.
- **A blocked database:** during the stop, writing gives up after a quarter of a second instead of five. What couldn't be saved is tried again every five seconds.
- **Backups go on,** also automatic ones, because they only add something. So does what the CEO deletes personally.
- **Stays paused:** `paused.json` in the private data folder keeps the pause across a restart, signing out and other windows. It is replaced as a whole. A file that can't be read also means paused. It works without the database.
- **After a restart** everything that wasn't saved as stopped is stopped before anything else can begin. What was still ending counts as not confirmed, because nobody saw the end. Sessions that should have ended are ended.
- **Resume:** only the CEO, in the office. It names the pause that it ends, so an old window can't end a newer one. It is refused while tasks, meetings or approvals aren't saved as stopped, because they would go on by themselves. Nothing that was stopped starts again.
- **Signing out everywhere** needs the session and its CSRF token, but no password, because it only makes everything safer.

**`npm run pause-office`** pauses from a terminal, without the page, the password, the database or the Keychain. It only writes `paused.json`. The running office looks for it every second and does the same as above. The command waits up to 15 seconds for the report and shows it. It ends with an error if the office doesn't answer or something isn't confirmed. If the office isn't running, it will be paused when it starts. It can't resume.

### Approvals

Built in P19 C, in `approvals.ts` and `approvalStore.ts`. The choices are in [OD-27](../roadmap/OPEN_DECISIONS.md#od-27-approvals-audit-and-security-center). Since P19 D [tasks use them](#approvals-in-tasks) to read protected files, and nothing else does.

| State | Meaning | Next |
|---|---|---|
| `pending` | Waits for the CEO | `approved`, `denied`, `expired`, `withdrawn` |
| `approved` | May be used once | `consumed`, `expired`, `withdrawn` |
| `consumed` | Was used. Later also whether the work succeeded, failed or ended in an unknown way | – |
| `denied`, `expired`, `withdrawn` | Over. A withdrawn one has a reason | – |

- **For one exact operation:** a digest covers the employee, the task with its words, files and model, the tool with every parameter, the area, and the ID, version and checksum of the file. Approving adds the session of the CEO.
- **60 minutes from the request.** Approving doesn't make it longer.
- **Never more than a permission:** the [gateway](#security-gateway) must say that an approval is needed, before the request, before the decision and again before the use. What it denies, or what is missing for another reason, can't be approved.
- **Used once:** the check, the use, its audit entry and the start of the work are one transaction. If one of them fails, none has happened.
- **Withdrawn at once** when the permission, the file, the task or whoever works on it changes, when the task ends, when the CEO signs out, and by the emergency pause or a restore. A task that only makes progress keeps it. Every step checks all of this again first, so nothing depends on a timer. While something is open, it is also checked every minute.
- **After a restart** requests that wait stay, with the time at which they end. Approved ones that were not used are withdrawn.
- **Clock:** the latest time that was seen is stored. If the clock is more than five seconds behind it, everything open is withdrawn. A smaller correction makes nothing last longer. An impossible time is refused.
- **Protected:** each request is sealed together with its state and its times. An encrypted marker knows which ones are open and how often each has changed. Whatever doesn't fit is deleted and recorded as damage. Agent, tool, area, IDs, state and times are readable in the database, the details are not.
- **Afterwards** the details are erased. The rest is deleted 90 days after it ended, at the start and once a day.
- **If nothing can be saved,** nothing is asked, approved or used. A pause and signing out still work, and until they are saved no approval counts.
- **Upgrade to version 20:** two new tables. Nothing stored before is written again.

### Approvals in tasks

Built in P19 D, without a change of the database. The CEO attaches a file to a task, and the permission of the employee for its area is *Ask me each time*. At the start that is only Sophie for security logs.

1. **Asking:** before it is the turn of a queued task, it asks for each such file, also while the model works for somebody else. It is then `awaiting_approval`, and other tasks go on. It doesn't ask if something else is missing too, such as a permission in its mission or another file.
2. **Deciding:** the request stands under the bell, with the task, the area and the name of the file. When all of them are approved, the task is `queued` again at its old place. After a refusal, 60 minutes or signing out, it waits for the CEO with the reason, and asks again only when the CEO starts it.
3. **Starting:** when the model is free, `begin` in `tasks.ts` checks the mission, the permissions, the memories and the files again. Then the use of all approvals, their audit entries and the new attempt are one transaction. Only after that the model gets the words. The backend has opened the file shortly before, and a version other than the approved one is refused.
4. **While it runs,** and again before its result is saved, every file is compared with exactly the version and checksum that were approved. After any change the attempt ends and nothing of it is kept.
5. **Afterwards** the history and the audit log say whether the attempt succeeded, failed or ended in an unknown way.

- **One attempt:** every new one needs new approvals. This also counts for the one that is repeated by itself after a restart.
- **If a task or a file changes** before the start, its approval ends and the task asks again, if it still may.
- **Signing out** doesn't stop an attempt that already runs, like for every other task.
- **Only for who reads it:** a colleague or a final report that would get the text of such a file with a result needs an own permission for its area. Otherwise that result is left out with the known reason. An approval is never passed on.
- **Only in tasks:** conversations, meetings and plans refuse such a file as before.
- **Missions:** a part that waits for an approval counts as going on, so the others keep waiting for it.
- **If nothing can be saved,** the task stays in the queue and doesn't start.

## Audit log

Built in P19 A, in `audit` of the backend. The choices are in [OD-27](../roadmap/OPEN_DECISIONS.md#od-27-approvals-audit-and-security-center). Since P19 B it records what happens in the office, see [below](#what-is-recorded). The CEO reads it in the [Security Center](#security-center), since P19 E.

- **What an entry can hold:** `events.ts` lists every kind of entry with its fields. A field is an ID, a small whole number or a word from a fixed list. There is no field for a text, name, path, address or password, so none has to be found and removed. Anything unknown, missing or extra is refused, and the error doesn't repeat it. Entries are checked again when they are read.
- **Protected:** each entry is encrypted and bound to its number and time. Only these two are readable. All entries get a multiple of 128 characters, so their length says little about them.
- **Complete:** entries have consecutive numbers, which are never used again. An encrypted marker knows the first and the last one. So a changed, moved, exchanged, invented or missing entry is noticed, also at the beginning and the end, and so is a lost or older marker.
- **Damage** is recorded once, as an entry of its own with four numbers. Changed entries stay as they are, and the log goes on. The terminal shows the number of damaged entries at each check.
- **90 days:** an entry is deleted when it is exactly that old. This happens at the start, and then once a day while the office runs. Damage is looked for first, so deleting can't hide it. Entries are only deleted from the beginning, together with the change of the marker.
- **Wrong clock:** only times with an unbroken seal count. An entry from the future goes with the ones after it. One that seems too old waits for the younger ones before it.
- **All or nothing:** inside a transaction, an entry is saved together with what it belongs to, or neither is.
- **The office works without it:** if the log can't be checked at the start, the terminal says so and the office opens.
- **Upgrade to version 19:** two new tables. Nothing stored before is written again.

### What is recorded

Built in P19 B. Each part of the office gets a small `Recorder` and uses it where something is really decided. The gateway itself records nothing, because the interface also asks it harmless questions, such as who could get a part of a task.

| Area | Entries |
|---|---|
| Sign-in | Password set, changed or reset, signed in and out, wrong passwords and codes, too many attempts |
| Requests | Refused because of another origin, a missing session or a missing CSRF token, for the API and the WebSocket |
| Employees | Permissions changed (how many were added and removed), refused, or changed from outside. Profile changed or brought back. Choice of AI models changed |
| Work | A file was read, with its version and area. A file or a part of a plan was refused, and why. Work had to stop because something was taken away |
| Approvals | Requested, approved, denied, expired, withdrawn with the reason, used and how that ended, by ID with the task and the file. Damaged requests, and a clock that was set back |
| Office | Emergency pause, in the office or in the terminal, its end, and once for each pause that not everything could be confirmed |
| Privacy | A kind of data was exported, since P20 A, or deleted for good, since P20 B, and how many entries. For a deletion also the ID of the task, meeting or employee, or that it went by age. Automatic deletion was turned on or off, and older upgrade copies were deleted, since P20 C. Never a name or a text |
| Backups | Made, failed, deleted (since P20 C also those that the office deletes by itself), damaged, restored. In the terminal also a restored copy, a new recovery key and a new Keychain entry. Since P20 D also test restores, and right and wrong recovery keys in a check |

- **Related entries** have the same task, conversation or meeting. A part of a task also names its mission. To find everything about a mission, look for its ID in `taskId` and `missionId`.
- **Reviewed alerts** are an entry too, since P19 E, with the first and the last number that the CEO has seen.
- **Repeated refusals:** the first one is an entry at once. The same one again is only counted, and after ten minutes an entry says how often. This also happens before a successful sign-in and at the end. With more than 200 different ones at the same time, further ones are counted without their details. So nobody can fill the log.
- **If nothing can be saved,** there are two rules:
  - `demand` is for changes of permissions, for exports, for permanent deletion of tasks, meetings and profile versions, for turning on deletion by age and what it deletes from the database, and for asking for, giving and using an approval. Without an entry they are refused, and nothing changes. Denying always works.
  - `record` is for everything else, such as the pause, signing in and out, passwords, tasks and restoring. It never fails. Up to 500 entries wait in memory and keep their time. It is tried again every minute, so a blocked database delays only the first one. The terminal says so, and later an entry says how many were lost.
- **The pause comes first:** everything was told to stop before its entry is written. Signing in and out is answered before.
- **Restoring** keeps the present log, see [Restoring](#restoring). `carry.ts` is the only code that brings entries from one database to another.

## Security Center

Built in P19 E, without a change of the database. Its own entry in the sidebar opens it. The backend part is `securityCenter`, and the routes are below `/api/security`. Like everything else they need the session of the CEO, and the one that changes something also needs the CSRF token. No employee and no tool can reach them.

| Part | What it shows | Where it comes from |
|---|---|---|
| Overview | Audit log, permissions, pause, the report of the [emergency stop](#emergency-stop), open requests, running code, recovery key and when it was last checked, last backup, last test restore, the latest eight entries, and the [recovery guide](../RECOVERY.md) | Each is checked when the page asks for it |
| Approvals | Open requests with the same controls as under the bell, and how each earlier one went on | Requests of the last 90 days, without their erased details |
| Audit log | Entries with filters for employee, category, outcome and days | The audit log, 25 on a page |
| Alerts | What is wrong now, and entries that the CEO should look at | The checks of the overview, and fixed rules in `classify.ts` |
| Privacy | What is stored, how to correct and delete it, and an export | See [Privacy](#privacy) |

- **No score:** the page says what was checked and what was found. What can't be checked is "could not be checked", and never "in order".
- **Looking changes nothing:** damage is counted without repairing or recording it. That happens in the daily check of the audit log.
- **Two kinds of alerts:** something that is wrong now stays until it is solved, such as a missing recovery key, and can't be marked. An entry, such as a wrong password, stays until the CEO has reviewed it.
- **Severity** is fixed for each kind of entry. Critical is damage of the audit log, permissions or requests. A warning is a failed backup, too many attempts, a request from another page, or an action that no employee may ever do. A notice is a wrong password, something done in the terminal, or since P20 D a restored backup. A usual refusal is no alert, because the control has worked.
- **The review** is saved as a sealed entry with the numbers that were shown. It is refused for a number that doesn't exist yet. If that entry goes missing, the alert comes back. So it does after a restore that joins two logs, because entries then have new numbers.
- **Limits:** the 50 latest alerts to review and the 20 latest reviewed ones are shown, with the number of all.
- **Only some fields:** the page gets the fields in `SECURITY_DETAILS`. Titles of tasks come from the tasks that the page already has.
- **Live:** one second after a new entry, open pages get the message `security`, without any details, and ask again. Older pages of a list stay as they are.
- **Running code** is read from the list of enabled tools. The page has no switch for it.
- **Measured** with 20,000 entries: a check of everything takes about 0.26 s, and a page of the log without filters less than 1 ms.

## Privacy

Built in P20 A. It is the fifth part of the Security Center, and Settings has a link to it. The choices are in [OD-28](../roadmap/OPEN_DECISIONS.md#od-28-privacy-data-protection-and-security-recovery). The backend part is `privacy`.

| Route | What it does |
|---|---|
| `GET /api/privacy` | For each of ten kinds of data, how many entries there are and when the oldest was made. No text |
| `POST /api/privacy/export` | The chosen kinds as one JSON file, with the password again |
| `POST /api/privacy/deletion/preview` | Everything that would be deleted together, and a `digest` of it. Changes nothing |
| `POST /api/privacy/deletion` | Delete it, with that `digest`, the password again, and whether saved results go too. Refused with 409 and `outdated` if anything has changed, or `work_running` |
| `GET /api/privacy/retention` | The rules for [deletion by age](#deletion-by-age), or `null` while it is off |
| `POST /api/privacy/retention/preview` | What these rules would delete now, and a `digest` of it. Changes nothing |
| `POST /api/privacy/retention` | Turn these rules on, with that `digest` and the password again. Deletes at once what was shown. Refused with 409 and `outdated`, or `backup_busy` |
| `DELETE /api/privacy/retention` | Turn it off. Needs no password, because then everything stays |
| `POST /api/privacy/copies/preview` | Which [copies from before upgrades](#old-upgrade-copies) would go and which stay |
| `POST /api/privacy/copies` | Delete these, with that `digest` and the password again |

- **One list:** `tables.ts` says for every table to which kind it belongs, how its encrypted texts are opened, and what is left out. Other tables are listed with the reason why they are neither shown nor exported. A test compares the list with the real database, so a new table or an encrypted column can't be forgotten.
- **The export** holds all rows of a kind, also those that no page lists, such as earlier attempts and profiles. The columns keep their names, and times are written as dates. The contents of files are not in it, only their list.
- **Never in it:** the password, sessions, keys, sign-in data for other services, and the details of requests for approval, which name a session while a request is open.
- **Damaged texts** are empty and named in the file under `damaged`. The page says how many there are. A missing row can't be noticed this way.
- **Nothing stays behind:** the office makes the file in memory and saves no copy. If the audit log can't record the export, there is none.
- **Correcting** happens where the data is used. The page only leads there. Sent messages and finished results can't be changed.
- **Older finished tasks:** the Task Manager gets the next 500 with a button below the board. The search still covers only the tasks that are listed first.
- **Measured** with 50,000 messages of 1,000 characters: about 2 s for 75 MB. The office waits during this time.

### Permanent deletion

Built in P20 B, in `privacy/deletion.ts`. The CEO deletes a task, a mission, a meeting or earlier versions of a profile where it is shown. No employee, model or timer can do it. What becomes old can also go by itself, see [Deletion by age](#deletion-by-age).

| Deleted | What goes with it | What stays |
|---|---|---|
| A task or a mission | All parts, plans, attempts, results, messages between employees, reports and closed approvals. Meetings about it, and the tasks made from those meetings | Memories. Saved results, unless the CEO deletes them too |
| A meeting | Contributions, remarks and minutes, and the tasks made from it | The task it was about |
| An earlier version of a profile, or all of them | Only these versions | The present version |

- **Always whole:** the group is followed until nothing new belongs to it, for example a meeting about a task that came from another meeting. One part of a mission can't be deleted alone. If only a task from a meeting is deleted, the meeting stays, and its action item can become a task again.
- **Preview first:** the page lists everything by name and says how many memories stay. The `digest` covers every ID, version and state. In the same transaction that deletes, the group is found again and compared, so nothing is deleted that was not shown.
- **Running work first:** while a task is queued, runs or waits, a meeting runs or an approval is open, nothing is deleted. The CEO cancels it first. A late answer of cancelled work is not saved.
- **Never more access:** saved results become `ceo-private` in the same transaction, also if they were shared before. Who may use a memory doesn't change.
- **Files:** in the transaction they are marked `deleting`, and their contents are removed after it. If that is interrupted, the next start finishes it.
- **All or nothing:** the entry in the audit log is part of the transaction. If it can't be written, nothing is deleted.
- **What remains elsewhere:** earlier backups and upgrade copies still hold the data, encrypted, and restoring one brings it back. Exports and files saved outside stay too. The dialog says so. The records in `ai_requests` and the audit log stay, without words.
- **On the disk:** deleted content is overwritten in the database (`secure_delete`), and the write-ahead file is emptied afterwards. An SSD can still keep old blocks, which are encrypted.
- **Older ended meetings:** the Meetings page gets the next 200 with a button, so every meeting can be reached.
- **Upgrade to version 21:** `memories` and the two tables that refer to it are made again, because SQLite can't change their rules in place, and `files` gets three columns. Every encrypted text is copied byte for byte.

### Deletion by age

Built in P20 C, in `privacy/retention.ts`, without a change of the database. It is **off** until the CEO turns it on.

| Rule | What goes | What always stays |
|---|---|---|
| Conversations | Those without a new message for so long | One that is being answered |
| Finished tasks, missions and meetings | Whole groups, as in [Permanent deletion](#permanent-deletion), in which everything has ended for so long | Every group with a draft, something open or a saved result. All memories and files |
| Records of requests to the AI | Those in `ai_requests` that began so long ago | One that runs |
| Backups | Complete ones of every kind, on this Mac and in the second folder | The newest three complete ones in each place. Damaged ones and those of another key |

- **Times:** 30, 90, 180, 365 or 730 days for each rule, or never. Days begin at midnight on this Mac.
- **Turning it on** needs a preview, the password and a `digest` that is still true. What was shown is deleted at once, in one transaction with the entries in the audit log. If these can't be written, nothing is deleted and it stays off.
- **Then** the backend checks two minutes after its start and every hour. While a backup, a check or a restore goes on, it waits. During the emergency pause it deletes nothing and can't be turned on, and a deletion that runs ends before the next backup.
- **Nobody loses access and nobody gets more:** a group with a saved result is left alone, so no file changes. Memories keep their audience and only lose the link to their task.
- **Backups:** before older ones go, the newest one is read and checked completely. If it can't be used, all stay, and the Security Center shows it.
- **Off again by itself** after every restore, also in the terminal, and if more than 30 days have passed since the last check. Then either the office wasn't used or the clock is wrong, and nobody can say which. The audit log says so.
- **The rules** are in `retention.json`, encrypted with the key of the office. A file that was changed, made by another program or belongs to another office counts as off.
- **The dashboard** counts only what is stored. So deleted work and records are missing there, also under *All time*.
- **Measured** with 10,000 old tasks: 0.2 s to find them and 0.1 s to delete them.

### Old upgrade copies

Built in P20 C, in `privacy/upgradeCopies.ts`. Only the CEO can delete copies from before upgrades, all older ones together, with a preview and the password. No timer does it.

- **At least two stay:** the two with the highest version and the two that were written last. Usually these are the same.
- **Each copy is opened first.** One that can't be opened doesn't count as one of the newest, and is left alone.
- **Not touched:** databases and folders that were put aside by restoring in the terminal (`office-replaced-…`, `replaced-…`), because they can hold the latest work.

## Security gateway

The code is in `apps/backend/src/security`. The gateway answers one question: may this agent do exactly this? It doesn't run anything.

1. The backend says who is asking and for which task. The text of the model cannot.
2. The text must be one JSON object with exactly `tool` and `parameters`. Text around it, or claims such as `approved`, make it invalid.
3. The tool must be in `tools.ts`, and every parameter must pass its check. Hiring, changing permissions, deciding approvals, reading secrets and shell commands are always refused.
4. The [stored permissions](#permissions-of-employees) must grant the tool to this agent for this scope, such as `finance-documents`, and the limits in `grants.ts` must allow it. The stricter one counts. Whatever is missing or can't be trusted is denied.
5. The tool must be enabled. `task.create` is, since P16 A, for the parts of a [plan](#missions). It creates nothing by itself: the CEO accepts first. `file.read` is, since P18 D, for [files that the CEO attaches](#files-that-employees-read).
6. Sensitive operations need the CEO's approval of the exact details, identified by a digest.

The first permissions, in `policy.ts`, follow section 9.2 of the specification, with these differences:

- Only Paul may use public research ([OD-03](../roadmap/OPEN_DECISIONS.md#od-03-which-agents-may-use-public-research)). Everyone may create tasks for Research as well as for their own department.
- Alex only reviews ([OD-07](../roadmap/OPEN_DECISIONS.md#od-07-whether-alex-may-edit-code)), so Alex may neither edit nor publish code.

## 3D view

- The 3D code loads separately, and only if WebGL 2 is available. If it is missing, or the graphics context is lost, the page shows a fallback with a retry button and everything else keeps working.
- Frames are drawn only when something changes, which leaves the processor free for local AI. Idle movement is drawn at about 30 frames per second, and can be turned off.
- Pan, tilt and zoom are limited. Reduced-motion settings turn off eased camera movement.
- **Following an employee:** the profile's *Locate employee* brings the camera closer and keeps the employee in the middle, also while walking. Rotation and tilt stay. It ends with Escape, the button in the view, any other camera control, or choosing somebody else. With reduced movement the camera is there at once. Without the 3D view, a text says in which room the desk is.
- Camera keys are Shift + arrows, Q, E, plus, minus and Home. Plain arrows and WASD are reserved for the CEO avatar (P07).
- Drei is part of the approved stack but is not installed yet, because the camera controls included with Three.js are enough so far.

## Office layout

The owner approved the floor plan on 29 December 2026: a single 39 × 31 m floor with 15 rooms. `packages/shared/src/office/layout.ts` holds it as data, and automated tests compare it with the approved measurements. Rooms, entrances and routes must not change without the owner's approval.

| Rows, north to south | Depth | Rooms, west to east (width) |
|---|---|---|
| North | 7 m | Meetings (10), CEO office (9), Finance (7), Cybersecurity (7), AI Core (6) |
| Corridor | 2 m | |
| Middle | 6.5 m | Languages (8), Operations (6), central passage (4), Development (10.5), Research (10.5) |
| Middle | 6.5 m | Education (14), central passage (4), Lounge Games (14), Innovation lab (7) |
| Corridor | 2 m | |
| South | 7 m | Café (10), Reception (15), Collaboration (14) |

- Sizes are measured between wall centres. Room doors are 2 m wide and the main entrance is 2.8 m.
- **Room labels** follow the theme and mark each room with its own colour. They keep the same size at every zoom level, and disappear when the office is too small for them.
- Walls, posts, floors, entrances and labels are generated from the data, so changing a room needs no new geometry. Rooms that touch share one wall.
- Only the front wall with the entrance is glass, with sliding glass doors that leave a 1.6 m gap. Side and rear walls are solid, in each room's own colours and finish.
- **Windows** exist only in the outer walls, never between rooms. Behind them is a flat street picture that the browser draws once. Operations, Development and Lounge Games do not touch the outer wall, so they have none. Cybersecurity and AI Core have none on purpose.
- **Camera-aware walls:** a solid wall drops to 0.5 m when a room lies behind it from the current angle, and stays at 2.5 m otherwise. Outer walls drop when seen from outside. Pictures, screens and tall furniture on a wall appear only when the camera sees the room side of that wall. This changes only what is drawn. Footprints and routes stay the same.
- Every part of the building is a coloured box, apart from the street picture. Boxes with the same material are drawn together.
- Wall footprints are available for collision checks. Research and Development each reserve four workstation areas.
- The orange navigation guides are hidden until "Navigation guides" is chosen in the 3D toolbar. The routes themselves stay in the layout data.
- There is no separate garden. Greenery is inside the Collaboration lounge ([OD-11](../roadmap/OPEN_DECISIONS.md#od-11-no-space-for-the-planned-garden)).
- The Team page lists the same rooms as text and works without WebGL.

## Placement rules

`packages/shared/src/office/rules.ts` decides whether a layout of the office is allowed. It was built in P21 A ([OD-29](../roadmap/OPEN_DECISIONS.md#od-29-build-mode)) for [Build Mode](#build-mode). Changed layouts can't be saved so far.

- **One place:** floor plan, walls, furniture sizes, the approved arrangement, workstations and route search are in `packages/shared/src/office`, without Three.js. The browser and the backend can therefore check the same things. The shapes and colours stay in the frontend, and the compiler checks that both list the same assets.
- **Import:** `@office/shared/office/<file>.ts`, so that a page loads only the parts it uses.
- **Rules:** each item is inside one room and overlaps neither walls nor other items. 1.2 m behind every entrance and 1.4 m along the marked routes stay free. Every seat, workstation and meeting point can be reached from the main entrance with a body of 0.30 m radius. Overlapping rugs are only a warning, because the approved office has one such pair.
- **Without people:** employees come and go, so the check ignores where they stand.
- **Fixed furniture:** 96 of the 315 items can't be changed, and `fixedReason` says why. Workstations are recognised by their seat and keyboard, not by a list of furniture, so a workstation configured in P22 is protected too.
- **Data from outside:** `isLayout` accepts only known fields, available assets, whole centimetres, quarter turns and at most 450 items. The rules are checked after it.
- **Larger offices:** the rules take the plan as a parameter. A test adds a room with a workstation outside today's building and checks it with the same rules.
- **Cost:** about 15 ms for the whole office in Node.js on the target Mac. One pass from the entrance finds everything that can be reached.

## Build Mode

The code is in `apps/frontend/src/office/buildMode`. Built in P21 B ([OD-29](../roadmap/OPEN_DECISIONS.md#od-29-build-mode)): select, move, rotate, undo, redo and discard. Adding, removing and saving come in P21 C and D.

- **The draft** is in `buildStore.ts`, only in the browser's memory, and the panel says so. It stays when the page changes, and ends with a reload or signing out. The browser asks before a reload. Discarding returns the earlier layout itself, not a copy.
- **Saved and draft are separate:** Office View always draws the saved office. In both pages, people and their ways use the saved office, so someone can walk through a moved item in Build Mode.
- **Checks while moving:** `checkItem` tests everything except whether places can be reached, and runs at each step. The complete check of [Placement rules](#placement-rules) follows after a pause of 120 ms, and always before an item is placed.
- **Preview:** the held item is see-through, with a green frame, or a red one with a cross. The panel gives the reason in words. Room labels are hidden meanwhile.
- **Clicking:** furniture is drawn as a few joined pieces, so `pick.ts` looks for the clicked item among the shapes of the single assets. Clicks go through people and walls.
- **Keyboard:** the panel lists the furniture of each room. Arrow keys, R, Enter and G work only while the 3D view has the focus. Undo, redo and Escape work on the whole page, except in text fields and dialogs.
- **Fixed furniture** can be selected, and the panel says why it stays.
- **Meanwhile,** the CEO doesn't walk, and nobody can be selected. Employee states and the emergency pause stay visible.
- **Cost, measured on 2 January 2027** on the target Mac (Intel UHD 630, 1280 × 900, Chrome without a window, default quality): a moving preview stays at 60 frames per second. Picking up or placing an item builds the furniture again, and one frame takes about 60 to 80 ms. Graphics memory is the same after 45 changes. Full measurements come in P21 E.

## Team

`packages/shared/src/initialTeam.ts` holds the approved team, so the frontend and backend can use the same data.

- **CEO:** a separate type from employees. Code that hands out work takes employees, so the CEO cannot be included by mistake.
- **IDs** never change and do not contain names. Employees use the specification's numbers, so A02 is `agent-02`, whatever the display name. `agent-06` belonged to Mia and stays unused.
- **Links:** an employee refers to a department and a workstation. A room refers to its department, so the floor plan contains no names.
- **Workstations** are in `packages/shared/src/office/workstations.ts`, with a seat that matches the furniture and a free place to stand. There are 14: four each in Research and Development, and one in each of the other departments and the CEO office. Six are free, three in each of the two larger rooms.
- **Growth:** IDs are plain text rather than a fixed list, so employees and departments can be added as data. `findTeamProblems` reports repeated IDs, shared workstations, unknown departments and incomplete profiles. Hiring itself comes in P22, and needs three things first: a free workstation, a character of its own, and permissions, which the CEO can give to anyone since P18 A. A new employee starts with none.
- **No permissions:** profiles only describe people. Instructions, models, tools and access are added later (S04-05, S05-02) and enforced by the backend.

## Characters

The code is in `apps/frontend/src/office/people`. The models are made in Blender, outside this repository.

- **Own files:** each person has a standard binary glTF file with a detailed and a simple body, and two pictures, for colour and fine relief. The simple body is used at Low quality and whenever the view is zoomed out. The relief is loaded only when a detailed body is first needed.
- **Fallback:** the earlier, simpler models of all eight are in one shared file, made by the scripts in `scripts/characters`. It is loaded only if someone's own file can't be, and only that person falls back.
- **Joints:** everyone has the same 24 joints with the same names, so later animations can be shared. They include a jaw, fingers, thumbs and toes. The detailed faces can blink, smile and raise their eyebrows. The animations use the joints, but not yet the faces. The fallback models have only the 17 main joints and use the same animations. The approved stance is only a set of joint rotations.
- **Animation states:** `idle`, `walking`, `sitting`, `typing`, `talking` and `speaking`, in `people/animation/states.ts`. They describe a body, not work. They are separate from the agent states below. `people/staff.ts` connects the two. Whoever moves is `walking`. `speaking` is for real meetings only, so the preview doesn't offer it.
- **Movements:** `clips.ts` describes each movement in code, and `rig.ts` turns it into joint rotations using each person's own measurements, so feet reach the floor and hands the keyboard. Each loop is calculated once, when it is first needed.
- **Playback:** `animator.ts` changes between states in 0.22 seconds. The walk follows the distance covered, not the time, so planted feet stay in place at any speed.
- **Idle movement:** everyone breathes, shifts a little and looks around, out of step with each other. "Idle movement" under View options turns it off. It starts off if the system asks for reduced motion. Walking is always animated.
- **Animation demo:** a labelled preview that shows one state on all seven employees, on their own chairs if seated. It never affects the CEO, and doesn't mean that anyone is working. Whoever has a real request leaves the demo, and an emergency pause ends it.
- **CEO:** `controlledByOwner` is true only for the CEO, who is not in the list of employees. The owner moves the CEO by keyboard or by clicking the floor. Nothing else moves the CEO.
- **Employees at work:** `people/staff.ts` turns each state into a place and one movement, without React or Three.js.
  - *Thinking* brings someone to the own chair, *working* makes them type, and *available* brings them back to the usual place. All other states leave them where they are, without typing.
  - Everyone has one fixed way of about 1.2 m, found once with the pathfinder. A position on this way is the only thing that changes, so a new state in the middle of a walk just turns the person round. Two movements can't run at once.
  - A page that opens shows everyone in place at once. After a lost connection people stay for 5 seconds and then go back, and the next snapshot corrects them.
  - With reduced motion in the system, people change places without walking.
  - A [meeting](#the-conference-room) comes before the desk. The way back always ends at the usual place.
- **Shadows:** each character has a soft shadow lying on the floor. All eight are drawn together and can move without redrawing the office's own shadows.
- **Selection:** by clicking a person or in the employee directory, which also works by keyboard. Screen readers are told who is selected. A thin purple ring with a light edge marks the place. An invisible cylinder around each person receives the clicks. Selecting only shows information.
- **Names:** the selected person's name and title float above them. The toolbar can show everyone's name.
- **Keyboard movement:** WASD and the arrow keys, only while the 3D view has the keyboard focus, so typing elsewhere never moves anyone. Shift + arrows, Q, E, plus, minus and Home stay with the camera. `movementKeys.ts` tracks the held keys and `movement.ts` does the calculation.
- **Speed and direction:** 3 m/s at any frame rate, also diagonally, relative to the current camera view. The CEO turns smoothly towards the direction of travel. A pause of over 0.25 seconds between frames counts as 0.25 seconds.
- **Stopping:** all held keys are forgotten when the view or window loses focus, or when Command, Control or Option is used.
- **Click-to-move:** a click that hits nobody is projected onto the floor in 3D (`floorPick.ts`). It is ignored if furniture or a wall is in front of that spot, but glass, rugs and hidden walls don't count. A press that moved more than 4 pixels is a camera drag, even if it ends where it began.
- **Destinations:** a ring marks the destination until arrival. A new valid click replaces it, and movement keys cancel it. Losing focus does not. A click on furniture, a wall or unreachable floor is marked with a small cross and a short notice, which screen readers announce too. A walk under way goes on. Clicks outside the building do nothing.
- **Limits:** the position is kept only while the 3D view is open. The camera does not follow.
- **Failure:** if neither someone's own file nor the fallback can be loaded, everyone else is still shown. If nobody can be loaded, the page says so and the office keeps working.

## Furniture

The code is in `apps/frontend/src/office/furniture`.

- **Catalogue:** each asset lists its visual parts and, separately, the floor area it blocks. Rugs block nothing.
- **Arrangements:** each room lists its items by position, quarter turn and optional colour. Positions are relative to the room.
- **Drawing:** furniture is joined into one mesh per finish. An asset with many triangles and many copies is stored once and drawn as instances, which saves memory. Parts marked as accent take the room's colour. Light effects are painted shapes, not extra lights.
- **Checks:** automated tests keep items inside their rooms, apart from each other, and clear of walls, entrances and marked routes. They also check that a person can walk from the main entrance to every seat.
- **Unknown assets** are shown as a plain crate, so an old saved layout cannot break the view.
- **No live data:** screens and boards show fixed example content, and every dashboard with figures or statuses is labelled as demo data. Rack markings are not status lights, and the AI Core column and circuit lines are decorative. The exception is the five world clocks in Languages, which show the real time and redraw once a minute.
- **Languages layout:** the owner's sketch has its door on the south side. The approved entrance is on the north, so the sketch was turned to put the shelves, map and clocks on the west wall. Charlotte has a separate desk.
- **Room to grow:** Development has a shared table with four equipped places and two spare middle places. Research has four single desks and a shared table.
- Every asset is original. See [asset origins and licences](../ASSETS.md).

## Navigation

The code is in `packages/shared/src/office`, and `apps/frontend/src/office/walkable.ts` applies it to the office in the browser. It needs neither Three.js nor any new dependency.

- **Obstacles:** the rectangles under all walls, glass fronts, windows and blocking furniture, taken from the same plan that is drawn, and a circle for each person. Glass blocks the way like any other wall. Nothing depends on the camera, so walls hidden or lowered in the view still block.
- **Body size:** a circle of 0.30 m radius. Standing, 97% of every body is within 0.26 m of its middle, and elbows reach 0.33 m. Two people stay 0.60 m apart. Everyone also stays 0.45 m inside the edges of the floor.
- **Doors:** the openings of the approved floor plan. There are no door leaves that open or close.
- **Collisions:** `space.ts` checks a movement at least every 5 cm, so a slow frame can't carry anyone through a wall. Whoever walks into something at an angle slides along it and looks in that direction. Whoever is stopped stands still, without walking on the spot.
- **Routes:** `pathfinder.ts` uses A* on a 10 cm grid that is made once. It prefers to keep 0.55 m from obstacles, and squeezes past only where that is much shorter. The route is then straightened and its corners rounded. Every piece is checked against the exact obstacles, not only the grid.
- **When routes are calculated:** once per click. During a walk, a new route is calculated only if someone has moved into the way.
- **People:** the seven employees keep their standing places reserved, also while they sit at their desks. While walking they are obstacles themselves. They wait for the CEO instead of walking through. On the way to the desk, after 3 seconds without room they change places at once, so nobody is stuck at a desk.
- **Targets for later:** `targets.ts` lists every workstation, and places to stand in the CEO office, meeting room, café, collaboration lounge, games lounge, reception and innovation lab. All shared rooms have at least seven, one per employee. So far the employees walk to their own desk and to a [meeting](#the-conference-room).
- **Closed off:** about 1.2 m² behind the developer table in Development. The chairs there are about 0.57 m from the bookshelves, and a body needs 0.60 m. A few gaps of up to 0.25 m² behind furniture are too narrow for a body. Every room and every workstation can be reached, apart from the spots where employees already stand.

## 3D performance

The numbers are in the [hardware benchmark](HARDWARE_BENCHMARK.md#office-rendering).

- **Draws only when needed:** a frame is drawn when the camera, the CEO, a setting or a visible clock changes, and about 30 times per second for idle movement. With idle movement off, an idle office draws nothing.
- **Still shadows:** the office's shadows are drawn once, and again only when walls appear or disappear. Characters have simple shadows of their own.
- **Only visible triangles:** undersides are left out because the camera is always above the floor. If the camera ever goes lower, `LOWEST_VIEW` in `furniture/geometry.ts` follows its tilt limit.
- **Shared resources:** the office uses a few shared materials. All screens and signs are on two pictures instead of one each.
- **Quality levels** are defined in `quality.ts`. Every level shows the same rooms, furniture and decoration.

| Level | Screen pixels per point | Shadow picture | Shapes |
|---|---|---|---|
| Low | 1 | 1024 px | Simpler curves and edges |
| Medium (default) | Up to 1.5 | 2048 px | Approved look |
| High | Up to 2 | 4096 px | Approved look, sharper signs |

The chosen level is saved in the browser's local storage. It is one of the saved preferences described above.

## Trust boundaries

| Boundary | Trusted side | Untrusted side | Rule |
|---|---|---|---|
| Browser to backend | Backend | Every request | Authenticate, check origin and validate the schema |
| Backend to model | Backend | All model output | Output is text or a proposal, never permission |
| Gateway to tools | Gateway decision | Tool arguments and results | Check caller, schema, resource scope and risk each time |
| Backend to workspace | Canonical, granted paths | Filenames and document contents | Reject traversal and link escapes; contents are data, not instructions |
| Backend to internet | Approved destinations | Remote content and redirects | Disabled until configured; destinations are validated |
| Source tree to runtime data | Private runtime directory | Public repository | Private data never enters the source tree |

The browser never calls the model or tools directly. The application and model endpoints bind to loopback by default.

## Request lifecycle

1. A request becomes a persisted task.
2. The orchestrator validates any plan suggested by the model, then checks dependencies and the assignee's scope.
3. The task takes the single generation slot. Tasks waiting on something else release it.
4. The model returns text or a typed tool proposal.
5. The gateway allows or denies the proposal, or holds it for owner approval.
6. The outcome is recorded, dependent work resumes and results are consolidated.

An approval covers one exact operation, can be used once and expires after 60 minutes. It never overrides an absolute deny. After a restart, interrupted work is reconciled and never automatically marked completed.

**Task states:** `draft`, `queued`, `running`, `waiting_dependency`, `waiting_input`, `awaiting_approval`, `completed`, `failed`, `cancelled`.

### Agent states

Built in P13 B, in `live/presence.ts` of the backend. They replace the planned agent presence, and are separate from the task states.

| State | When |
|---|---|
| `available` | Free for a request. It doesn't mean that the AI service was tested |
| `queued` | A request waits for the model, or a saved task waits for its turn |
| `thinking` | The model reads the request |
| `working` | The model writes the answer |
| `completed`, `cancelled` | For 5 seconds after the end |
| `error` | For 15 seconds after a failure, with its reason |
| `paused` | The emergency pause is on, for everyone |

A pause comes first, then the queue, then the last result. Resuming forgets the last results, so everyone is available at once. What the pause stopped stays in the conversation and the activity. It never starts again by itself, only with *Try again*. States come only from the queue, the waiting tasks, the pause and the recorded results, whichever AI provider answers, so later providers need no change here.

Every message holds all seven employees and a growing revision. The interface ignores repeated or older revisions, and replaces everything with the snapshot after reconnecting.

## Initial limits

These are proposed values, to be validated by tests.

| Limit | Value |
|---|---|
| Concurrent local model generations | 1 |
| Waiting requests | 10, and one for each employee |
| Delegation depth | 3 |
| Children per mission | 12, and 6 in one plan |
| Questions in one plan | 5 |
| Parts that one part can need | 3 |
| Results given to one part | 5,000 characters together |
| Task, memories and results for a final report | 5,500 characters together |
| Description of a part | 1,000 characters |
| Model or tool steps per execution | 12 |
| Retries, for transient and idempotent failures only | At most 1 is approved. Today none happens by itself |
| Open tasks | 200 |
| One file, all files together | 25 MB, 2 GB |
| Number of files | 1,000 |
| Title and description of a task | 120 and 4,000 characters |
| One memory, number of memories | 600 characters, 500 |
| Memories with one message | 5, together 1,200 characters |
| Suggestions from one request, waiting in all | 3, 50 |
| Participants of a meeting | 2 to 6 |
| Contributions to a meeting | 6 together, in equal rounds: 6 for two or three participants, 4 for four, 5 for five and 6 for six. The minutes come on top |
| Agenda | 5 points of 200 characters |
| One contribution, as given to the others | 1,000 characters |
| Remarks of the CEO in a meeting | 10 of 300 characters |
| Answers to the CEO in a meeting | 6 of 600 characters |
| One request for a meeting | 8,000 characters, before older texts of the employees are shortened |
| Minutes | 6 decisions, 5 questions, 6 action items |
| Meetings that run, that are open | 1, 50 |

## Not yet decided

The final model, isolation mechanism and performance targets depend on tests in later prompts. First measurements are in the [hardware benchmark](HARDWARE_BENCHMARK.md). The Architecture Decision Records listed in the roadmap have not been written yet.
