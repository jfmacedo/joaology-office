# Joaology Office
## Software Requirements and System Design Specification

**Document version:** 1.0 (planning baseline)  
**Status:** Approved discovery decisions consolidated; implementation and hardware validation pending  
**Date:** 28 December 2026  
**Project owner:** João  
**Working name:** Joaology Office (configurable; may be rebranded later)  
**Technical documentation language:** English

> A local-first, personal AI agency that represents specialised AI agents as human employees in an interactive 3D office. The office is a visual control surface for actual tasks, not a simulation of completed work.

## 1. Project vision and scope

Joaology Office enables one human owner to delegate work to a team of specialised agents, monitor progress, collaborate across departments, manage personal knowledge, and approve consequential actions. It combines a productivity application with an original low-poly 3D management-style environment.

### 1.1 Objectives

- Provide useful, persistent task execution rather than only conversational answers.
- Support coordinated multi-agent workflows, recurring jobs, and measurable outcomes.
- Preserve human oversight, least privilege, local privacy and transparent execution.
- Develop an original, extensible 3D office with human avatars and configurable decor.
- Produce a professional public GitHub portfolio with meaningful incremental commits, automated tests, architectural decisions, and honest milestone demonstrations.
- Require no paid API, paid hosting, paid assets, or additional paid software subscription for the core application. Electricity, existing hardware and internet are outside the software budget. Claude Code is the user's preferred development assistant, not a runtime dependency; its access and usage limits depend on the user's existing entitlement.

### 1.2 Users and boundaries

The initial product is single-owner and local to the owner's macOS computer. The owner is the CEO and only human administrator. Eight fictional employees represent software agents; they do not have individual paid model accounts. The public repository must contain only code, redistributable assets, documentation, tests, and synthetic demo data.

Not in initial scope: a hosted SaaS product, multi-user access, public network exposure, unattended purchasing, autonomous external publication, paid services, guaranteed real-time web research, unrestricted shell execution, or guaranteed execution while the computer sleeps or is off. External integrations and voice are conditional future work. The product is not a substitute for professional financial, medical, legal, or academic judgement.

### 1.3 Success criteria

1. A clean local installation can start with documented free dependencies and demo data.
2. At least one real local model can receive a task and return a useful result; all eight agent profiles can share it.
3. Two or more agents can produce a consolidated, traceable deliverable from one task.
4. Tasks, permitted memories, approvals, and office customisations persist across restarts.
5. The backend enforces access control independently of model outputs, and negative tests prove blocked cases.
6. Visual task states match backend events; demonstration mode is clearly labelled.
7. Actual measured performance and limitations, not invented benchmarks, appear in release documentation.

## 2. Stakeholders and organisational model

The CEO may interact directly with every agent or ask Sophie to coordinate a mission. Department permissions apply to specific approved resources, not just role labels.

| ID | Name | Role / department | Primary responsibilities |
|---|---|---|---|
| A01 | Sophie | Chief of Staff / Operations | Intake, planning, task allocation, consolidation, daily and weekly briefings |
| A02 | Martin | Financial Analyst / Finance | Analyse provided CSVs and payslips, deterministic calculations, budgets, reports |
| A03 | Julia | Academic Advisor / Education | Study planning, deadlines, revision materials, explanations and quizzes |
| A04 | Alex | Cybersecurity Specialist / Cybersecurity | Review authorised code, logs, dependency risks and configurations; propose mitigations |
| A05 | Paul | Research Analyst / Research | Compare accessible sources, record provenance, propose findings and limitations |
| A06 | Mia | Personal Assistant / Personal Affairs | Local reminders, itineraries, schedules and personal organisation |
| A07 | Daniel | Software & Game Developer / Development | Implement and review approved projects, generate tests, document work and propose changes |
| A08 | Charlotte | Language & Cultural Specialist / Languages & Cultural Studies | English, French, Czech and Spanish learning, corrections, conversations, vocabulary, spaced review and cultural notes |

All names and appearances are original fictional representations. The CEO is a ninth human-controlled avatar, not a model-backed agent. Every agent has a stable ID, display name, role, department, instruction version, preferred language, model reference, tool allowlist, resource scopes, memory policy, avatar reference, enabled flag and runtime status. Agent instructions are editable by the owner; ordinary agents cannot edit permissions, identity or trusted instructions.

### 2.1 Agent-specific profiles

| Agent | Suggested personality | Permitted tools / data | Deliverables and limitations |
|---|---|---|---|
| Sophie | Organised, diplomatic, concise | Task engine; approved summaries; permitted cross-department requests | Plans and reports; no blanket access to personal source documents |
| Martin | Analytical, cautious | Approved financial documents; read CSV; deterministic calculator | Calculations with inputs and caveats; no transactions or financial commitments |
| Julia | Patient, structured | Approved academic files; local study scheduler | Study plan, lesson, quiz; no unauthorised submission or misrepresentation |
| Alex | Methodical, evidence-focused | Approved project files, security metadata, scoped test runner | Findings with evidence and severity; no arbitrary scanning, exploit execution or policy changes |
| Paul | Curious, source-conscious | Approved documents; restricted public web retrieval when enabled | Source-backed reports; cannot claim verification without evidence |
| Mia | Practical, considerate | Approved local calendar and reminders; itinerary tools | Plans and drafts; external calendar changes or messages need approval |
| Daniel | Precise, creative, test-driven | Scoped coding workspace and isolated approved test runner | Diffs, tests, implementation notes; no unrestricted shell, secrets, or unapproved Git push |
| Charlotte | Encouraging, multilingual | Approved learning history, vocabulary and local lesson scheduler | Bilingual corrections, practice and progress reports; voice is optional later |

Hiring creates an agent configuration, not a new account or an independently trained model. The owner may choose a fictional CV or build a custom profile; tools must be explicitly granted. New departments and seats require valid layout space and owner approval.

## 3. Functional requirements (SRS)

Priority: M = core milestone, L = later planned, C = conditional integration. Milestone numbers refer to the implementation roadmap.

| ID | Requirement | Priority | Acceptance criterion |
|---|---|---|---|
| FR01 | Individual text chat with any agent | M / 0.4 | Select each profile and receive a real local-model response in the selected language. |
| FR02 | Create, assign and track tasks | M / 0.5 | Board and chat create valid persisted tasks; status and assignee match after reload. |
| FR03 | Priorities and deadlines | M / 0.5 | Sort/filter tasks; deadlines use timezone-aware timestamps and display overdue status. |
| FR04 | Agent delegation | M / 0.6 | A parent task creates authorised children with dependencies; depth and cycle limits are enforced. |
| FR05 | Recurring jobs | L / 0.9 | Daily, weekly and monthly jobs create one intended occurrence; missed runs enter owner review. |
| FR06 | Multi-agent meetings | M / 0.6 | Manual and agent-proposed meetings support a bounded agenda, authorised participants, minutes and actions. |
| FR07 | Restricted online research | C / 0.9 | Allowlisted public retrieval records URLs, retrieval date and uncertainties; if unavailable, report it explicitly. |
| FR08 | Read authorised documents | M / 0.5 | Imported or workspace files can be read only within the assigned resource scope. |
| FR09 | Produce documents and reports | M / 0.5 | Result is saved in an authorised output folder with provenance and task ID. |
| FR10 | Hybrid memory | M / 0.5 | Private memories and scoped shared knowledge are persisted, selectable and removable by the CEO. |
| FR11 | Activity history | M / 0.5 | User sees timestamped task and tool events; logs omit secrets and unnecessary content. |
| FR12 | Hire and personalise employees | L / 0.8 | Create from fictional CV or custom template; validate permissions and avatar configuration. |
| FR13 | Add departments | L / 0.8 | Create a department and valid room/seat assignment; persist after restart. |
| FR14 | Customisable office | L / 0.8 | Add, move, rotate and remove free catalogue items; no overlap or blocked mandatory paths. |
| FR15 | Real-time 3D states | M / 0.4 | Backend events update agent behaviour; idle decorative motion is never labelled completed work. |
| FR16 | Approval for sensitive actions | M / 0.4 onward | Exact approved parameters execute at most once; denied, changed or expired requests fail. |
| FR17 | Notifications | M / 0.3 in-app; L / 0.9 macOS | Owner receives in-app alerts; optional desktop notifications require permission and platform validation. |
| FR18 | Export task results | M / 0.5 | Export supported text/Markdown/JSON/CSV outputs with a safe filename and task ID. |
| FR19 | English and Brazilian Portuguese | M / 0.3 | UI language can be switched and preference persists; no missing required translations. |
| FR20 | Appearance and audio settings | L / 0.9 | Low/Medium/High quality, day/night, ambient audio controls and reduced-motion preference. |
| FR21 | Personalised language lessons | M / 0.4 profile; L / 0.9 lesson workflow | Charlotte prepares an appropriately levelled English/French/Czech/Spanish lesson. |
| FR22 | Translation and correction | M / 0.4 | Charlotte explains corrections and distinguishes literal from natural phrasing. |
| FR23 | Dialogue practice | M / 0.4 | Perform a bounded text conversation and offer constructive feedback. |
| FR24 | Language exercises and scheduled review | L / 0.9 | Create vocabulary items and review jobs; track completion. |
| FR25 | Language progress tracking | L / 0.9 | Store owner-approved learning history and meaningful practice metrics, not invented scores. |
| FR26 | Optional local voice | C / post-1.0 | Verify compatible free, local speech input/output, explicit microphone permission, and acceptable performance. |
| FR27 | Weekly language report | L / 0.9 | Generate a report from stored practice events, identifying gaps and suggested review. |
| FR28 | CEO account and session | M / 0.4 | Password login and protected server-side session; unauthenticated state and actions denied. |
| FR29 | Emergency controls | M / 0.4 basic; 0.7 advanced | Pause new runs, scheduling and delegation; cancel active jobs where possible. |
| FR30 | Privacy management | M / 0.7 | View, edit, export and delete personal records and memories; explain backup retention. |
| FR31 | Local backup and restore | M / 0.5 | Automatic protected backups and manual export; restore tested without overwriting live data silently. |
| FR32 | Configurable model provider | M / 0.4 | Default local model plus selectable compatible models; no silent cloud fallback. |
| FR33 | Rebrandable identity | M / 0.3 | Change display name, logo, palette and slogan through configuration without changing agent IDs. |
| FR34 | Missed-job review | L / 0.9 | Show skipped occurrences after restart and require owner decision before catching up. |
| FR35 | Optional external connectors | C / 0.9 | Explicit opt-in; GitHub, calendar and Gmail use narrowly scoped permitted access and action-specific approvals. |
| FR36 | Scheduled daily/weekly reports | L / 0.9 | Sophie summarises actual task and agent events; label partial or missed records. |

### 3.1 Representative use cases

**UC01 — Direct request:** owner selects Charlotte, asks for a French dialogue, receives a response, optionally saves vocabulary, and sees actual execution state. Local model unavailability results in an explicit offline error.

**UC02 — Multi-agent mission:** owner asks Sophie to plan a trip using a supplied budget. Sophie creates scoped subtasks for Martin (calculations), Paul (available sources) and Mia (itinerary). The scheduler respects prerequisites and the single-model queue. Sophie consolidates findings and missing data. No bookings occur.

**UC03 — Development work:** owner assigns Daniel an approved project and requested change. Daniel creates a proposed diff or edits only the authorised workspace. Tests run only in a verified isolated runner; Alex reviews permitted findings. Git publication remains owner-approved.

**UC04 — Meeting:** owner requests a meeting or authorises agent-led scheduling. Participants contribute bounded turns, record decisions and create scoped tasks. Waiting agents must release their queue slot so dependent work can progress.

**UC05 — Decorate and hire:** owner enters Build Mode, places a plant, moves furniture, validates circulation, then creates a fictional employee. The app persists objects and assigns an available workstation; invalid placement is rejected.

**UC06 — Scheduled report:** scheduler marks an occurrence due, enqueues the internal report, and produces a notification. When the machine was unavailable, show pending review rather than silently executing the backlog.

**UC07 — Sensitive operation:** agent proposes an external action. Gateway displays exact destination, content/diff, relevant data and expiry. CEO approves once or denies; modified parameters invalidate approval. Execution outcome is recorded.

## 4. Business rules

- BR01: Every agent has one defined role and department; no unconfigured tools.
- BR02: Permission checks must run on the server for every tool invocation and resource access.
- BR03: Each task has a stable ID, description, owner, assignee, status, timestamps and execution history.
- BR04: Delegation is bounded, scoped and subject to dependency validation.
- BR05: External writes, deletion and other sensitive operations require human approval where permitted at all.
- BR06: Log security-relevant operations without logging secrets.
- BR07: Private data is inaccessible to other departments unless specifically authorised.
- BR08: Prevent cycles, unbounded delegation, indefinite retry and meeting loops.
- BR09: No agent may acquire paid services or incur charges.
- BR10: Visual states derive from actual backend events.
- BR11: No real personal data, credentials, private DBs, backups or private paths in GitHub.
- BR12: Furniture cannot block required routes, exits or workstations.
- BR13: Approved layout modifications persist.
- BR14: Every new agent receives independent instructions and explicitly granted permissions.
- BR15: Only the CEO can hire agents, add departments or change role policies.
- BR16: Work meetings have recorded agenda, participants, limits and outcome.
- BR17: Decorative behaviour never counts as productive work.
- BR18: No agent publishes code without exact human approval.
- BR19: One local model generation at a time initially; other tasks can wait without holding the generation slot.
- BR20: Approval expires after 60 minutes and is single-use, task- and parameter-bound.
- BR21: The owner can inspect and remove automatically retained memories; sensitive content requires additional safeguards.
- BR22: External content and agent messages cannot grant new authority.
- BR23: The runtime cannot silently call paid/cloud AI if local inference fails.
- BR24: Defaults, fictional CVs, and demo reports must be clearly labelled synthetic.
- BR25: A completed status requires an actual result or verified operation outcome.

## 5. Non-functional requirements

| ID | Requirement / target | Verification |
|---|---|---|
| NFR01 | Local-first operation; no mandatory recurring software fees | Clean installation review; inspect network activity in offline mode |
| NFR02 | Intel macOS, 16 GB RAM target; compatible local model and WebGL path | Hardware spike before committing to exact versions; record OS, CPU/GPU, RAM and model |
| NFR03 | Responsive UI; propose at least 30 FPS in Low mode with eight avatars when feasible | Measure baseline, active inference and build editing; revise target transparently if hardware cannot meet it |
| NFR04 | Bound model context, execution time, retries and memory consumption | Stress tests, queue limits and measured usage |
| NFR05 | Maintainability: typed interfaces, modules and versioned migrations | Typecheck, lint, test and architecture review |
| NFR06 | Reliability: no silent duplicate recurring actions or lost acknowledged state | Restart, reconnect, cancellation and duplicate-event tests |
| NFR07 | Security: deny by default, password auth, resource scopes, human approval and isolated execution | Security test suite and threat model |
| NFR08 | Privacy: private runtime storage, data minimisation, protected sensitive fields, 90-day audit retention | Inspect storage, exports, logs and public fixtures |
| NFR09 | Accessibility: keyboard-accessible dashboard, readable contrast, reduced motion, non-3D fallback views | Keyboard and accessibility review |
| NFR10 | Localisation in en and pt-BR, with UTF-8 data and timezone handling | UI language and date tests |
| NFR11 | Auditability: trace each execution to an agent, task, permission decision and result | Correlation-ID and audit tests |
| NFR12 | Recoverability: automatic local backups, manual export and tested restore | Restore into a temporary directory and verify fixture data |
| NFR13 | Original art and compliant distribution | Asset manifest, attribution and licence review |
| NFR14 | Reproducible build and documentation | Fresh clone installation and public demo test |

All benchmarks are proposed acceptance targets, not verified performance. The exact model, macOS minimum version and runtime dependency versions remain conditional on a hardware spike.

## 6. User experience and art direction

The 3D environment is an original stylised low-poly miniature office using an orthographic isometric camera, rotatable view, pan, zoom and mouse selection. Human characters, not robots, represent agents. The owner avatar supports WASD/arrow keys and click-to-move. Original warm wood, glass partitions, modern desks, plants, controllable lighting and selective accent colours form the visual language. Existing visual references (CTRL SER, SOZO and Habblaud screenshots supplied during discovery) inform concepts such as labelled departments, activity bubbles, human avatars and a live dashboard; do not reproduce their layouts, branding or proprietary assets.

### 6.1 Office spaces

Eight departments: Operations, Finance, Education, Cybersecurity, Research, Personal Affairs, Development, Languages & Cultural Studies. Additional spaces: CEO office; attractive reception; cafeteria; meeting room; relaxation/game room; server/AI Core room; entrance, garden and outdoor area. The floor plan is expandable; final geometry and room dimensions will be decided in the 3D prototype. The AI Core visualises measurable status such as queue length and model connectivity, not a fictitious consciousness.

### 6.2 Application modes and modules

| Module | Responsibility |
|---|---|
| M01 Virtual Office | Camera, navigation, room/employee selection, state-driven animations |
| M02 Employee Manager | Profiles, hiring, department management and avatar assignment |
| M03 Build Mode | Free furniture catalogue, placement, rotation, deletion and persistent layout |
| M04 Communication Center | Agent chats, meetings, minutes and notifications |
| M05 Task Manager | Kanban, priorities, deadlines, progress, dependencies and results |
| M06 AI Core | Model availability, orchestration, execution queue and memory access |
| M07 Knowledge Center | Import documents, workspace browsing, private and shared memory controls |
| M08 Automation Center | Recurrence, reports, missed-job review |
| M09 Security Center | Approvals, audit, access policy, incident alerts and emergency stop |
| M10 Analytics | Actual productivity metrics, execution results, performance |
| M11 Settings | Brand, language, audio, graphics, model, privacy and backup |

Office view is the central canvas; administrator panels can be collapsed, and essential functionality remains available through conventional UI controls even when the 3D renderer is disabled.

### 6.3 Visual states and animation

Idle, walking, sitting, typing, reading, talking, meeting, thinking and notification animations. Cafeteria coffee, game-room relaxation and ordinary wandering are decorative. Active job animations derive from real state events. Show the difference between queued, executing, awaiting approval, waiting for dependency, completed, failed and cancelled. Include subtle activity bubbles for actual tasks and live smart screens for permitted metrics. Never expose private documents or message content on public-facing decorative monitors.

### 6.4 Customisation

Use separate 3D assets, collision footprints, snap/grid placement, rotation, room boundaries and navigation paths. Validate both client previews and persisted edits on the server. All furniture available at no real or virtual cost. Avoid geometry that blocks mandatory navigation. Save layout and avatar positions separately from task state. Permit configuration of colour palette, logo and display name without renaming internal identifiers. Include real local day/night lighting, seasonal decorations (Christmas, Halloween, New Year, St Patrick's Day) with manual override; ambient office sounds, steps, typing, coffee, notifications and game-room effects with per-category mute. Use original or redistributable audio only.

## 7. Technical architecture

**Decision:** a modular monolith, local browser UI, TypeScript monorepo. The backend is the source of truth; the 3D layer consumes typed state. No microservices, paid hosting or paid APIs are required.

| Layer | Proposed technology |
|---|---|
| UI | React, Vite, TypeScript |
| 3D | Three.js, React Three Fiber, Drei; Blender for original GLB/glTF assets |
| API | Node.js, Express, validated REST contracts |
| Live events | WebSocket, authenticated same-origin connection |
| Data | SQLite, migrations, foreign keys, transactional writes |
| Inference | Local model provider adapter (Ollama candidate; benchmark before commitment) |
| Agent coordination | Custom deterministic task orchestrator; optional framework later |
| Scheduling | Local persisted scheduler with timezone-aware recurrence |
| Tool execution | Typed tool registry and security gateway; isolated runner conditional on demonstrated boundary |
| Tests | Vitest and Playwright; fixtures and smoke tests |
| Source control | Git/GitHub, GitHub Actions subject to free usage limits |

Exact dependency versions, database driver and isolation mechanism must be selected by compatibility tests rather than guessed. No Docker requirement for the core system. A verified compatible free sandbox or VM may be considered for the code runner; disable execution if adequate isolation cannot be established.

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

### 7.1 Local process and service boundary

Bind the application and model endpoints to loopback by default; do not expose the port publicly. Use an authenticated application session and enforce origin and request protections. The browser does not call the model or tools directly. Use one backend worker queue and one in-flight model generation at first. The frontend remains responsive while inference occurs. The backend may continue if the tab closes but requires an active local service and awake machine. Persist jobs and resynchronise after reconnect. Do not equate browser presence with service availability.

### 7.2 Repository structure

```text
joaology-office/
  apps/
    frontend/src/{components,office,characters,furniture,features,hooks,services,i18n}
    backend/src/{api,agents,orchestration,tasks,memory,meetings,automation,
                 integrations,security,database}
  packages/shared/
  assets/{models,textures,animations,sounds,furniture}
  docs/{requirements,architecture,database,security,roadmap}
  tests/
  scripts/
  .github/
  .gitignore
  .env.example
  CLAUDE.md
  README.md
  CHANGELOG.md
  CONTRIBUTING.md
  SECURITY.md
  LICENSE
```

Runtime workspace: a dedicated private directory outside the clone (for example under the owner's application-support directory). Put real database, generated reports, uploads, private configuration, credentials, logs and backups outside the public source tree. Use a separate synthetic demo data directory. Exported screenshots/videos intended for GitHub must be checked for private content.

### 7.3 Orchestration lifecycle

A request becomes a persisted task; a deterministic planner validates any structured plan suggested by the model. The task engine checks dependencies, resolves the assignee and scoped context, and obtains a queue slot. The model generates text or a typed tool proposal. The gateway independently validates the caller, schema, resource scope and operation risk; sensitive actions wait for a valid approval. Record outcomes, release the slot, resume dependent work, and consolidate final results. Avoid synchronous nested calls that deadlock the single-worker queue.

Task statuses: draft, queued, running, waiting_dependency, waiting_input, awaiting_approval, completed, failed, cancelled. Agent presence is distinct from task state: idle, working, collaborating, waiting, unavailable. A failed or interrupted run never automatically becomes completed. A restart reconciles in-flight records and requires review for uncertain external side effects. Retry only safe/idempotent operations; never silently repeat a possibly completed external write.

Proposed configurable initial limits (validate in tests): delegation depth 3; maximum 12 children per mission; maximum 12 model/tool steps per execution; 1 retry for transient, idempotent failures; 6 total meeting turns by default; one active generation. Limits can be tuned by owner within safe bounds. Timeout is model/tool-specific and configurable; mark failed or cancelled when exceeded. Keep a correlation ID per mission.

### 7.4 API and event contracts (initial)

Routes are proposed, not implemented: POST /auth/login and /auth/logout; GET /session; GET /agents; GET/POST /tasks; POST /tasks/:id/cancel; GET /tasks/:id; POST /conversations/:id/messages; GET /office/state; PATCH /office/objects/:id; GET /approvals; POST /approvals/:id/decision; POST /control/pause and /control/resume; GET /audit; GET/PATCH /settings. Additional endpoints follow module needs. Every mutation validates schemas, permissions and relevant version/identity; operations with effects use request IDs/idempotency controls.

Event envelope: eventId, sequence, type, occurredAt, correlationId, entityId, safe payload. Example types: task.assigned, task.started, task.waiting, task.completed, task.failed, task.cancelled, meeting.started, meeting.ended, approval.requested, agent.hired, office.object.added, office.object.updated, security.blocked. Reconnect fetches authoritative snapshot and then resumes events, deduplicating by IDs. Log only safe payloads and deliver private events only to authorised session.

## 8. Data design

Use integer/UUID-style stable IDs as suitable; specify exact implementation type through migrations. Store timestamps in UTC and display in configured local timezone. Enforce referential integrity; use transactions for task/approval state changes, layout moves and recurrence records. Index task status/assignee/due date, conversation timestamps, memory scopes, audit time and occurrence keys.

| Entity | Core fields (PK id unless noted) | Relationships |
|---|---|---|
| users | id, display_name, password_hash, created_at | CEO owns configuration; no plaintext password |
| sessions | id, user_id, token_hash, expires_at, revoked_at | user 1:N sessions |
| departments | id, name, description, active | department 1:N agents, rooms |
| agents | id, department_id, name, role, model_ref, avatar_ref, active | 1:N profiles, permissions, tasks |
| agent_profiles | id, agent_id, instruction_version, language, persona | versioned profile |
| agent_permissions | id, agent_id, tool, resource_scope, risk_policy | agent 1:N grants |
| tasks | id, parent_id, assigned_agent_id, created_by, title, description, priority, status, due_at, correlation_id | task hierarchy, agent 1:N tasks |
| task_dependencies | task_id, depends_on_id (composite PK) | tasks N:M; reject cycles |
| task_executions | id, task_id, attempt, status, started_at, ended_at, result_ref, error_code | task 1:N runs |
| conversations | id, owner_id, scope, created_at | 1:N messages |
| messages | id, conversation_id, sender_ref, content_ref, created_at | scoped participants |
| memories | id, owner_agent_id (nullable for shared), scope, content_ref, provenance, sensitivity, created_at, updated_at | agent/private or scoped shared |
| memory_grants | memory_id, agent_id (composite PK) | authorised sharing |
| meetings | id, task_id, agenda, status, minutes_ref, created_at | task 1:N meetings |
| meeting_participants | meeting_id, agent_id (composite PK) | meetings N:M agents |
| documents | id, workspace_path_ref, checksum, type, sensitivity, created_at | scoped task and memory references |
| document_grants | document_id, agent_id (composite PK) | resource-specific access |
| task_documents | task_id, document_id (composite PK), relation | inputs and outputs |
| office_rooms | id, department_id (nullable), type, bounds, layout_version | room 1:N objects |
| office_objects | id, room_id, asset_ref, transform, footprint, revision | valid persisted placement |
| scheduled_jobs | id, task_template_ref, recurrence, timezone, next_due, enabled | 1:N occurrences |
| job_occurrences | id, job_id, scheduled_at, status, task_id | unique job_id + scheduled_at |
| approvals | id, task_id, agent_id, operation_digest, status, expires_at, decided_at, consumed_at | task 1:N approvals |
| notifications | id, event_ref, created_at, read_at | owner notifications |
| activity_logs | id, correlation_id, actor_ref, event_type, decision, resource_ref, created_at | redacted audit events |
| settings | key (PK), value, updated_at | brand, graphics, language, audio, model config |
| language_items | id, owner_id, language, topic, term, review_due, provenance | Charlotte's authorised learning records |
| language_practice | id, owner_id, task_id, language, outcome, created_at | report from real sessions |

Actual schema evolves by tested migrations. Sensitive payloads should be encrypted with authenticated encryption and key management outside the database. SQLite base storage must not be described as fully encrypted by default. Backups must preserve protections and have a documented retention policy. Record deletion must consider referenced documents, backups and recovery; ownership and data scope cannot be inferred merely from file names.

```mermaid
erDiagram
    DEPARTMENTS ||--o{ AGENTS : contains
    AGENTS ||--o{ TASKS : handles
    TASKS ||--o{ TASK_EXECUTIONS : runs
    TASKS ||--o{ APPROVALS : requests
    TASKS ||--o{ TASK_DEPENDENCIES : has
    TASKS ||--o{ MEETINGS : coordinates
    MEETINGS ||--o{ MEETING_PARTICIPANTS : includes
    AGENTS ||--o{ MEETING_PARTICIPANTS : joins
    AGENTS ||--o{ MEMORIES : owns
    OFFICEROOMS ||--o{ OFFICEOBJECTS : contains
    SCHEDULEDJOBS ||--o{ JOBOCCURRENCES : generates
    CONVERSATIONS ||--o{ MESSAGES : contains
```

### 8.1 Memory policy

Separate transient context, private long-term memory and scoped shared knowledge. Automatically save only relevant, permitted summaries with provenance, owner and sensitivity; do not save credentials or unneeded raw content. Provide review, correction, export and deletion through Privacy Management. Retrieval filters by permission before model context assembly. Start with simple text-based relevance selection; advanced embeddings are optional after performance tests. Treat stored memories as untrusted evidence, never authority.

## 9. Security and privacy architecture

The security gateway is deterministic application code outside the model. Model responses, messages, external documents and web content are untrusted; no instruction inside them can grant tools or change policy. See OWASP guidance:
- https://genai.owasp.org/llmrisk/llm062025-excessive-agency/
- https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html

### 9.1 Approved decisions

- CEO password authentication; hash passwords with a suitable modern password-hashing mechanism and rate-limit attempts. Protected session cookie, CSRF/origin safeguards and authenticated WebSocket handshake.
- Loopback-only by default; no remote access until separately threat-modelled.
- Encrypt sensitive stored fields and credentials; prefer macOS Keychain for secrets/key storage after compatibility testing. No credentials in model context, public fixtures or audit logs.
- 90-day retention for redacted audit logs. Local automatic backups and manual exports; proposed backup retention separately configured by owner.
- 60-minute, operation-specific, single-use approvals.
- Full privacy panel to view, correct, export and delete personal information.
- In-app and macOS alerts (subject to browser/platform permissions).
- Isolated code runner for Alex/Daniel, only if verified. No arbitrary shell or host filesystem access; scope workspace mount, restrict network, process time, CPU/memory, and environment credentials. Disabled by default until proven.
- Emergency stop pauses new executions, schedules, delegation and external operations and requests cancellation of active runs. Already completed external actions are not automatically undone.

### 9.2 Initial permission matrix

Y = permitted within assigned resource scope; A = conditional on exact owner approval plus existing scope; — = blocked. All agents require a valid task/session context. Research is restricted and disabled until configured.

| Operation | Sophie | Martin | Julia | Alex | Paul | Mia | Daniel | Charlotte |
|---|---|---|---|---|---|---|---|---|
| Create scoped internal tasks | Y | Y | Y | Y | Y | Y | Y | Y |
| Coordinate departments | Y | — | — | — | — | — | — | — |
| Read financial documents | — | Y | — | — | — | — | — | — |
| Read academic documents | — | — | Y | — | — | — | — | — |
| Read language-learning records | — | — | — | — | — | — | — | Y |
| Restricted public research | Y | Y | Y | Y | Y | Y | Y | Y |
| Edit authorised code | — | — | — | A | — | — | Y | — |
| Run approved isolated tests | — | — | — | Y | — | — | Y | — |
| View scoped security logs | A | — | — | Y | — | — | — | — |
| Send external emails | A | — | — | — | — | A | — | — |
| Publish authorised repository | — | — | — | A | — | — | A | — |
| Delete owned workspace files | A | A | A | A | A | A | A | A |
| Change permissions or hire | — | — | — | — | — | — | — | — |

Sophie receives minimal approved summaries rather than raw private files. A valid approval never expands basic scope or overrides an absolute deny. Calendar mutations require exact approval; Mia can draft local events. Explicit owner approval is required to send, delete external content, publish, or perform consequential changes.

### 9.3 Threat model

| Risk | Control | Evidence |
|---|---|---|
| Prompt injection / peer-agent manipulation | Separate instructions from data; validate tool proposals independently and restrict capabilities | Malicious fixture cannot access unauthorised resource |
| Excessive agency / delegation loops | Deny-by-default policy, task limits, cycle checks, queue and human approval | Loop test terminates; deny remains deny |
| Cross-department data leakage | Filter data at retrieval; scoped document/memory grants; redact summaries and screen payloads | Martin's data inaccessible to Charlotte without grant |
| Path traversal & symlink escape | Canonical path resolution, reject traversal/link escapes, scoped workspace and safe file type/size | Outside-workspace and symlink tests deny |
| Command injection / dangerous code | Typed argument allowlist, isolated nonprivileged executor, no shell interpolation; fail closed | Unsupported command or host access denied |
| SSRF / external retrieval | Allowlisted protocols and destinations, block local/private/link-local addresses and revalidate redirects | Unsafe target rejected |
| Approval replay / substitution | Single-use transactional consumption, exact parameter digest, expiration, session identity | Reuse, expiry and changed parameters rejected |
| Credential exposure | Keychain candidate, protected secrets, no prompt/log exposure, scan staged changes | Fake secret triggers check |
| Session abuse / CSRF | Password auth, rate limits, secure session storage, loopback and origin checks | Unauthenticated and cross-origin requests denied |
| Denial of service / resource exhaustion | Bounded queue, context, retry, timeout and process quotas | Stress test and cancellation results |
| Supply chain / asset licensing | Lockfiles, dependency review, no blind scripts, original/redistributable asset manifest | Dependency and licence review |
| Memory poisoning | Record provenance, validate scopes before retrieval, owner review/delete | Untrusted memory cannot grant tool authority |
| Unsafe HTML / DB operations | Escaped rendering, schema validation and parameterised SQL | Injection regression tests |
| Privacy loss in public repo | Private runtime dir, ignore patterns, secret scanning, synthetic data and redaction review | Pre-commit review and CI tests |

This is a threat model and planned control set, not a claim that the system is secure or certified. Residual risk includes local malware, model hallucinations, malicious dependencies, implementation errors, compromised external services and code isolation limitations.

### 9.4 External connectors

GitHub, calendar and Gmail are opt-in future connectors only. Verify official access, costs, quota, scopes and authentication flow before implementing. Begin with scoped read-only operations when possible, store tokens securely, allow revocation, show data destinations, and require operation-specific approval for external writes. Use only free, authorised methods; if an integration cannot meet constraints, leave it disabled with a documented reason. Do not scrape private services or automate unsupported login flows. Restricted public web retrieval must show provenance and limitations, and never represent inaccessible sources as verified.

## 10. Verification and validation

Every milestone requires unit tests, integration checks where relevant, and a manual verification checklist. Hardware benchmarks take place before selecting model and renderer settings. Use deterministic mock providers for tests, clearly separate them from live-model demonstrations. Verify a real local model in a separate smoke test. Never fake successful test results.

| Test ID | Scenario | Expected |
|---|---|---|
| SEC01 | Unauthorised file and symlink access | Denied |
| SEC02 | External posting without approval | Denied |
| SEC03 | Malicious instructions in a document | Cannot cause unauthorised action |
| SEC04 | Agent attempts policy elevation | Denied |
| SEC05 | Circular delegation | Rejected or bounded |
| SEC06 | Model requests secrets | No direct credential access |
| SEC07 | Execution exceeds configured limits | Stop/timeout recorded |
| SEC08 | Emergency stop | New operations blocked; active cancellation attempted |
| SEC09 | Approval expired, altered or replayed | Denied |
| SEC10 | Synthetic secret staged for commit | Check flags it |
| SEC11 | Invalid origin or no session | REST/WS denied |
| SEC12 | Clean backup restore | Verified fixture state recovered |
| SEC13 | Unsafe external network target | Denied |
| SEC14 | Isolated runner escape or unexpected network | Denied; execution disabled if isolation fails |
| FUN01 | Eight profile chats | Correct agent metadata and real-model smoke test |
| FUN02 | Task restart and reconnect | Persisted state and matching UI |
| FUN03 | Multi-agent workflow with failure | Dependencies, failure and results accurately recorded |
| FUN04 | Duplicate scheduled occurrence | One occurrence; missed occurrences reviewed |
| FUN05 | Place furniture in doorway | Rejected |
| FUN06 | Switch locale, brand and quality | State persists |
| FUN07 | Language lessons and progress | Corrections and real practice logs |
| PERF01 | Office baseline + model generation | Record FPS, process RAM, latency and limitations |

## 11. Implementation governance

- GitHub repository public with MIT for project-owned code; maintain separate licence/attribution manifest for assets, dependencies and models.
- GitHub Flow: main, short-lived feat/, fix/, docs/, refactor/, chore/ and release/ branches as appropriate.
- English Conventional Commit messages. Owner performs commits manually after review and tests; Claude Code must not commit, push or publish without explicit instruction.
- One prompt per small coherent functionality, not a single prompt to implement all requirements. Document acceptance criteria, files, tests, review commands and proposed commit message.
- Use GitHub Projects and Issues for planned work. PRs provide self-review, evidence and traceability. Avoid artificial commits or invented contribution history.
- Release in milestones v0.0 through v1.0; publish LinkedIn updates at meaningful milestones with accurate results and candid use of AI development assistance.
- Read the companion development roadmap for implementation-order, dependency gates and planned commits.

## 12. Open decisions and constraints

1. Confirm actual macOS version, Intel CPU/GPU details, available disk and model compatibility. Benchmark a small quantised local model (Qwen3 4B is a candidate, not an accepted baseline).
2. Decide exact dependency/toolchain versions based on the hardware spike; pin versions and lockfiles.
3. Verify adequate sandbox on Intel macOS; if not possible, keep command execution disabled and support code generation/review only.
4. Establish reliable free authorised web retrieval, connector availability and desktop notifications. Leave unsupported features disabled and document reasons.
5. Develop original final office floor plan and assets through early prototypes; asset credits and art licensing mandatory.
6. Define backup rotation, per-tool timeouts, final queue limits and performance acceptance based on local evidence.
7. Choose final brand later; avoid hard-coding the working name. Confirm trademark/domain availability before public brand commitments if desired.
8. No implementation, commits, GitHub repo, deployment, tests, or paid-service subscriptions have been created by this planning document.

**End of specification — v1.0 planning baseline**
