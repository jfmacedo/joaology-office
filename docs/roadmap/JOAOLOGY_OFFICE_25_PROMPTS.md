# Joaology Office — Compact Claude Code Prompts (25)

**Version 2.1 — compact implementation workflow, revised on 30 December 2026.** This replaces the separate prompt messages, not the approved technical specification or underlying roadmap. All 97 original work items and the 13 added since version 2.1 are mapped below. The owner's decisions behind the changes are OD-02, OD-15, OD-16, OD-19 and OD-20 in OPEN_DECISIONS.md. No code has been implemented. Optional features remain conditional.

## Use this file

1. Start with the revised Master Prompt and CLAUDE.md in the compact kit.
2. Copy one numbered prompt (P01–P25). Claude may implement **only the next checkpoint** within it. Each checkpoint is a coherent planned manual commit.
3. After each checkpoint, review changed files, run the listed checks and relevant defined scripts, inspect `git status`, `git diff` and untracked files. Stage only reviewed paths, inspect `git diff --cached`, and commit manually with the proposed message if the work is actually complete.
4. In the SAME Claude conversation, say `Checkpoint approved and committed. Continue Pxx checkpoint B only.` (replace the ID and letter); do not paste a new independent full prompt. For subsequent checkpoints use the next letter. If starting a new session, state both prompt and checkpoint and ask Claude to inspect current Git state.
5. After the last checkpoint, push the branch, review the PR, merge and start the next prompt. For P01 checkpoint A, initialise and commit main first, then create the branch for checkpoint B. If a checkpoint contains multiple unrelated changes, split into smaller real commits if needed. No artificial/empty commits. Conditional unavailable features may be deferred with reasons; do not pretend they work.
6. No paid services, secret access, large downloads, arbitrary shell, destructive actions or publication without the owner's permission. Follow all SRS and CLAUDE.md rules. Use synthetic data. Missing prerequisites block dependent work. The app must stay usable with free local AI alone. The Claude and OpenAI integrations of P24 are part of version 1.0, but nothing billed separately is activated without the owner's explicit approval.

**Checks:** use only scripts that exist (commonly `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` after foundation). Actual hardware/inference checks on the target Mac; report observed results or blockers, never invent them. Documentation-only checkpoints use manual review. Preserve all security gates and milestones from the approved roadmap.

## Progress map

| Prompt | Scope | Original work items | Planned commits |
|---|---|---|---:|
| P01 | Project foundation | S00-01–S00-04 | 2 |
| P02 | Toolchain and feasibility | S00-05–S00-08 | 3 |
| P03 | 3D scene and camera | S01-01–S01-02 | 1 |
| P04 | Office floor and departments | S01-03–S01-04 | 1 |
| P05 | Furniture and shared spaces | S01-05–S01-07 | 2 |
| P06 | Employees and CEO | S02-01–S02-03 | 2 |
| P07 | Character movement | S02-04–S02-05 | 2 |
| P08 | Animations and collisions | S02-06–S02-07 | 2 |
| P09 | Application interface | S03-01–S03-04 | 2 |
| P10 | Localisation and settings | S03-05–S03-07 | 2 |
| P11 | Secure local AI foundation | S04-01–S04-04 | 2 |
| P12 | Agent chat and queue | S04-05–S04-07 | 2 |
| P13 | Live agent states and supervision | S04-08–S04-09 | 2 |
| P14 | Persistence, encryption and task engine | S05-01–S05-05, S05-08, S05-11–S05-13 | 5 |
| P15 | Memory, backups and conversations | S05-06, S05-07, S05-09, S05-10, S05-14, S05-15 | 4 |
| P16 | Agent orchestration and communication | S06-01–S06-04 | 2 |
| P17 | Meetings and mission results | S06-05–S06-10 | 3 |
| P18 | Resource permissions, isolation and employee settings | S07-01–S07-04, S07-11–S07-13 | 4 |
| P19 | Approvals, audit and Security Center | S07-05–S07-07 | 6 |
| P20 | Privacy, data protection and security recovery | S07-08–S07-10 | 6 |
| P21 | Office customisation | S08-01–S08-04 | 5 |
| P22 | Recruitment and office expansion | S08-05–S08-10 | 5 |
| P23 | Automation and learning | S09-01–S09-07 | 3 |
| P24 | AI providers, atmosphere and optional integrations | S09-08–S09-18 | 6 |
| P25 | Release preparation | S10-01–S10-08 | 3 |
| **Total** | **25 prompts** | **112 work items** | **77** |

## P01 — Project foundation

**Branch:** `main for A; docs/p01-project-foundation for B`  
**Roadmap coverage:** S00-01–S00-04  
**Dependency:** owner-designated project folder and approved planning files.

Copy this block into Claude Code:

```text
Implement P01: Project foundation for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — chore: initialize Joaology Office repository
- S00-01: initialize Joaology Office repository. Checks: Inspect README, MIT licence, CLAUDE instructions and safe ignore rules; no app scaffold. Verify initial file list and git status.
- Proposed owner commit: chore: initialize Joaology Office repository
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — docs: establish project requirements and repository boundaries
- S00-02: add project vision and requirements. Checks: Add approved baseline docs without inventing features; compare requirement IDs and eight profiles.
- S00-03: document architecture and threat model. Checks: Create architecture/threat-model docs from approved SRS; verify diagram and control mapping.
- S00-04: establish clean public repository boundaries. Checks: Configure private runtime location and synthetic fixtures, ignore DB/secrets; use dummy git check-ignore checks.
- Proposed owner commit: docs: establish project requirements and repository boundaries
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P02 — Toolchain and feasibility

**Branch:** `chore/p02-toolchain-and-feasibility`  
**Roadmap coverage:** S00-05–S00-08  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P02: Toolchain and feasibility for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — chore: configure TypeScript workspace and code quality
- S00-05: configure TypeScript monorepo. Checks: Create compatible typed workspace frontend/backend/shared, lockfile and initial scripts; clean install/typecheck/build if approved.
- S00-06: configure linting and formatting. Checks: Configure lint and formatter; run checks, temporarily introduce invalid fixture and verify failure.
- Proposed owner commit: chore: configure TypeScript workspace and code quality
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — test: benchmark Intel macOS compatibility
- S00-07: benchmark Intel macOS compatibility. Checks: Measure actual Intel Mac OS/GPU/RAM, compatible browser, small local model latency and FPS with inference; no large download without approval; document blockers.
- Proposed owner commit: test: benchmark Intel macOS compatibility
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — ci: add automated build and test workflow
- S00-08: add automated build and test workflow. Checks: Add CI using available scripts, mock-only checks and free runner; validate YAML and local checks; CI not claimed before push.
- Proposed owner commit: ci: add automated build and test workflow
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P03 — 3D scene and camera

**Branch:** `feat/p03-3d-scene-and-camera`  
**Roadmap coverage:** S01-01–S01-02  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P03: 3D scene and camera for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: initialize 3D office and camera controls
- S01-01: initialize Three.js scene. Checks: Render minimal R3F canvas, lights, browser error fallback; manual smoke including unavailable WebGL.
- S01-02: implement isometric camera controls. Checks: Orthographic pan/zoom/rotation bounds and keyboard controls; test resize and reduced motion.
- Proposed owner commit: feat: initialize 3D office and camera controls
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P04 — Office floor and departments

**Branch:** `feat/p04-office-floor-and-departments`  
**Roadmap coverage:** S01-03–S01-04  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P04: Office floor and departments for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: create office floor and eight department layouts
- S01-03: create modular office floor and walls. Checks: Original modular floor and low/glass wall geometry; inspect scale, clipping and collision footprints.
- S01-04: implement eight department layouts. Checks: Eight departments and CEO room with stable IDs; verify mapping and accessible corridors.
- Proposed owner commit: feat: create office floor and eight department layouts
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P05 — Furniture and shared spaces

**Branch:** `feat/p05-furniture-and-shared-spaces`  
**Roadmap coverage:** S01-05–S01-07  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P05: Furniture and shared spaces for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: furnish office and common areas
- S01-05: add initial furniture catalogue assets. Checks: Reusable original lightweight furniture, scale and asset licence manifest; missing asset fallback.
- S01-06: add reception and common areas. Checks: Reception, meeting, cafeteria, game room, AI Core; verify available routes, no fictional live metrics.
- Proposed owner commit: feat: furnish office and common areas
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — perf: optimize initial 3D rendering
- S01-07: optimize initial 3D rendering. Checks: Measure baseline and optimise geometry/material reuse and quality settings; compare actual FPS/RAM under same conditions.
- Proposed owner commit: perf: optimize initial 3D rendering
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P06 — Employees and CEO

**Branch:** `feat/p06-employees-and-ceo`  
**Roadmap coverage:** S02-01–S02-03  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P06: Employees and CEO for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: create employee and department profiles
- S02-01: create employee and department data models. Checks: Typed profiles and synthetic seeds for Sophie, Martin, Julia, Alex, Paul, Mia, Daniel, Charlotte; test unique IDs and department mapping.
- Proposed owner commit: feat: create employee and department profiles
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: add human avatars and CEO character
- S02-02: add eight original human employee avatars. Checks: Eight human avatars, original and lightweight; verify selection and correct asset mapping, not robots.
- S02-03: implement controllable CEO character. Checks: Separate controllable CEO avatar; verify CEO excluded from agent queue.
- Proposed owner commit: feat: add human avatars and CEO character
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P07 — Character movement

**Branch:** `feat/p07-character-movement`  
**Roadmap coverage:** S02-04–S02-05  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P07: Character movement for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: implement keyboard navigation
- S02-04: implement keyboard navigation. Checks: WASD/arrows, delta-time movement and form focus; test keyboard and frame variation.
- Proposed owner commit: feat: implement keyboard navigation
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: implement click-to-move navigation
- S02-05: implement click-to-move navigation. Checks: Click-to-move on walkable paths; test unreachable destination and path replacement.
- Proposed owner commit: feat: implement click-to-move navigation
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P08 — Animations and collisions

**Branch:** `feat/p08-animations-and-collisions`  
**Roadmap coverage:** S02-06–S02-07  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P08: Animations and collisions for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: add avatar animations and state mapping
- S02-06: add avatar animations and state mapping. Checks: State-to-animation mapping and labelled demo states; test transitions and fallback.
- Proposed owner commit: feat: add avatar animations and state mapping
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — test: validate collision and pathfinding
- S02-07: validate collision and pathfinding. Checks: Test collision/pathfinding for desk, wall, corner, door and unreachable destination; walk through all rooms.
- Proposed owner commit: test: validate collision and pathfinding
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P09 — Application interface

**Branch:** `feat/p09-application-interface`  
**Roadmap coverage:** S03-01–S03-04  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P09: Application interface for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: implement application navigation and employee profiles
- S03-01: create application navigation and fallback views. Checks: Accessible navigation and non-3D fallback; keyboard focus and routes work without WebGL.
- S03-02: implement employee selection and profile panel. Checks: Avatar selection plus accessible list and profile details; select all eight and close panel.
- Proposed owner commit: feat: implement application navigation and employee profiles
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: add demo task board and notification center
- S03-03: add task board interface with demo data. Checks: Kanban with synthetic fixtures and demo labels; verify columns, empty state and no fake results.
- S03-04: add notification center. Checks: In-app notification list, unread/read state and deduplication.
- Proposed owner commit: feat: add demo task board and notification center
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P10 — Localisation and settings

**Branch:** `feat/p10-localisation-and-settings`  
**Roadmap coverage:** S03-05–S03-07  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P10: Localisation and settings for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: implement English and Portuguese localization
- S03-05: implement English and Portuguese localization. Checks: en/pt-BR translations and persisted preference; missing keys and date formatting.
- Proposed owner commit: feat: implement English and Portuguese localization
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: add accessibility settings and configurable branding
- S03-06: add graphics audio and accessibility settings. Checks: Low/Medium/High, reduction of motion and audio prefs; verify actual renderer and persistence; disable unimplemented controls.
- S03-07: implement configurable brand identity. Checks: Configurable name/logo/palette/slogan; rename and restore without altering IDs.
- Proposed owner commit: feat: add accessibility settings and configurable branding
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P11 — Secure local AI foundation

**Branch:** `feat/p11-secure-local-ai-foundation`  
**Roadmap coverage:** S04-01–S04-04  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P11: Secure local AI foundation for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: implement CEO authentication and permission gateway
- S04-01: implement CEO authentication and protected local API. Checks: CEO password hash/setup, protected loopback REST, session, origin/CSRF checks and WS handshake; negative auth tests, no plaintext password.
- S04-02: add deny-by-default tool policy and resource boundaries. Checks: Typed backend gateway, default deny and scope validation; test attempted privilege escalation and untrusted model text.
- Proposed owner commit: feat: implement CEO authentication and permission gateway
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: integrate and verify local model provider
- S04-03: configure local model provider adapter. Checks: Local provider interface; validate loopback URL, explicit unavailable/disabled errors, mock labelled; deny cloud fallback.
- S04-04: validate real local inference smoke test. Checks: Owner-approved small-model real local inference; record actual version, latency and resource usage, separate mock test.
- Proposed owner commit: feat: integrate and verify local model provider
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P12 — Agent chat and queue

**Branch:** `feat/p12-agent-chat-and-queue`  
**Roadmap coverage:** S04-05–S04-07  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P12: Agent chat and queue for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: implement eight agent profiles and streaming chat
- S04-05: implement eight agent instruction profiles. Checks: Eight instruction profiles, Charlotte four languages; verify assigned profile and no permissions granted by prompt.
- S04-06: implement individual agent chat and streaming. Checks: Authenticated agent chat, provider stream, cancellation and errors; test actual local response separately.
- Proposed owner commit: feat: implement eight agent profiles and streaming chat
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: implement bounded single-worker execution queue
- S04-07: implement bounded single-worker execution queue. Checks: Single-worker queue and bounds; concurrent requests show maximum one generation; cancellation releases slot.
- Proposed owner commit: feat: implement bounded single-worker execution queue
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P13 — Live agent states and supervision

**Branch:** `feat/p13-live-agent-states-and-supervision`  
**Roadmap coverage:** S04-08–S04-09  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P13: Live agent states and supervision for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: add basic approval and emergency pause controls
- S04-08: add basic approval and emergency pause controls. Checks: Basic approvals and pause controls; external writes disabled until full approval mechanism; test new jobs blocked.
- Proposed owner commit: feat: add basic approval and emergency pause controls
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: synchronize runtime states with 3D interface
- S04-09: synchronize runtime states with 3D interface. Checks: Safe live events plus reconnect/snapshot; test start/fail/end, duplicate events and scene/backend correspondence.
- Proposed owner commit: feat: synchronize runtime states with 3D interface
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P14 — Persistence, encryption and task engine

**Branch:** `feat/p14-persistence-and-task-engine`  
**Roadmap coverage:** S05-01–S05-05, S05-08, S05-11–S05-13  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P14: Persistence, encryption and task engine for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: initialize SQLite and persist agent profiles
- S05-01: initialize SQLite and versioned migrations. Checks: Private SQLite with compatible driver, migrations and transactions; test fresh/repeat migration and temp DB.
- S05-02: persist agent profiles and resource grants. Checks: Persist profiles and resource grants; restart verifies integrity; reject invalid or forbidden changes.
- Proposed owner commit: feat: initialize SQLite and persist agent profiles
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: protect sensitive stored data and credentials
- S05-08: protect sensitive stored data and credentials. Checks: Authenticated encryption of sensitive fields, with the key outside the database (OD-17 is decided first); encrypt existing employee texts in one all-or-nothing migration; protect the copy made before a migration, and replace older unprotected copies only with the owner's approval; storage for provider credentials, empty until P24; test tampering, wrong or missing key, an interrupted migration, restart, and that no protected text can be found in the raw database, WAL, copy or logs
- Proposed owner commit: feat: protect sensitive stored data and credentials
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — feat: implement tasks and execution recovery
- S05-03: implement task creation assignment and deadlines. Checks: Create/assign/list/cancel tasks, priorities and deadlines; valid/invalid transitions and board refresh.
- S05-04: persist execution history and queue recovery. Checks: Persistent execution attempts and queue recovery; interrupted task never marked successful; no unsafe retry. Task text, results and errors are stored encrypted from the first version.
- Built, see [Tasks](../architecture/ARCHITECTURE.md#tasks). Choosing a model for one task has its place in the interface since P18 C. Still to come then were tasks that wait for other tasks in P16, and carrying out approved operations in P19 D.
- Proposed owner commit: feat: implement tasks and execution recovery
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint D — feat: implement scoped workspace import and output export
- S05-05: implement scoped workspace import and output export. Checks: Scoped workspace imports and exports, path validation; traversal, symlink, size and grant negative cases. Stored content is protected with the encryption of checkpoint B.
- Built, see [Files](../architecture/ARCHITECTURE.md#files). Employees read files since P18 D (OD-20).
- Proposed owner commit: feat: implement scoped workspace import and output export
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint E — feat: add CEO dashboard and employee performance
- S05-11: add CEO Dashboard with real figures. Checks: Dashboard mode and page from stored tasks and executions, in the approved design; the AI usage indicator counts requests and generated text; figures match the database, unknown values stay unknown; no costs, budgets or spending limits
- S05-12: add employee performance. Checks: Completed, failed and cancelled tasks and working times per employee, by period; no invented scores; decorative activity never counted
- S05-13: locate and follow an employee. Checks: Locate from the profile, follow with the camera, end with Escape or any camera control; keyboard, reduced movement and missing 3D view
- Built, see [Figures](../architecture/ARCHITECTURE.md#figures) and [3D view](../architecture/ARCHITECTURE.md#3d-view).
- Proposed owner commit: feat: add CEO dashboard and employee performance
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P15 — Memory, backups and conversations

**Branch:** `feat/p15-memory-and-backups`  
**Roadmap coverage:** S05-06, S05-07, S05-09, S05-10, S05-14, S05-15  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P15: Memory, backups and conversations for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: implement private and shared agent memory
- S05-06: implement private agent memory with provenance. Checks: Private relevant summary memory with provenance; owner review/delete; other agent access denied.
- S05-07: implement permission-filtered shared knowledge. Checks: Shared grants filter before context; revoke and cross-agent negative tests.
- Built with the CEO's confirmation for every suggestion, see [Memories](../architecture/ARCHITECTURE.md#memories) and [OD-21](OPEN_DECISIONS.md#od-21-who-saves-memories).
- Proposed owner commit: feat: implement private and shared agent memory
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: add protected local backup and restore
- S05-09: add protected local backup and restore. Checks: Encrypted local backup/export and verified restore into temporary location, also with a recovery key on a system without the original key; corrupt backup rejected, no silent overwrite
- Built with automatic backups, a second folder and a terminal command for another Mac, see [Backups](../architecture/ARCHITECTURE.md#backups) and [OD-22](OPEN_DECISIONS.md#od-22-where-backups-are-and-how-they-are-restored).
- Proposed owner commit: feat: add protected local backup and restore
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — feat: save conversations and add search
- S05-14: save conversations and add the Conversations page. Checks: Messages stored encrypted; continue after a restart, delete one or all; every employee's conversations stay separate; keep the approved conversation panel
- S05-15: implement search in the top bar. Checks: Search people, tasks, conversations and files on the backend; only signed in; protected content is not copied into an unprotected index; keyboard use and empty results
- Built with several conversations for each employee, a project for each and an archive, and every message in a row of its own, see [Conversations](../architecture/ARCHITECTURE.md#conversations), [Search](../architecture/ARCHITECTURE.md#search) and [OD-23](OPEN_DECISIONS.md#od-23-how-conversations-are-saved-and-searched).
- Proposed owner commit: feat: save conversations and add search
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint D — test: validate restart and persistence workflows
- S05-10: validate restart and persistence workflows. Checks: Restart/reconnect tests covering task/profile/memory/conversation state, duplicate IDs and restore fixtures.
- Built with the whole office as a real process that is stopped, killed and restored, see [Restart and recovery](../architecture/ARCHITECTURE.md#restart-and-recovery).
- Proposed owner commit: test: validate restart and persistence workflows
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P16 — Agent orchestration and communication

**Branch:** `feat/p16-agent-orchestration-and-communication`  
**Roadmap coverage:** S06-01–S06-04  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P16: Agent orchestration and communication for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: implement agent orchestration and bounded delegation
- S06-01: implement agent orchestrator. Checks: Validate model-proposed plan with deterministic task orchestrator; invalid plan and missing data tests.
- S06-02: implement bounded task delegation. Checks: Bound parent-child delegation, max depth/children and scope intersection; test denied scope and limit.
- Built with the CEO's review of every plan, see [Missions](../architecture/ARCHITECTURE.md#missions) and [OD-24](OPEN_DECISIONS.md#od-24-how-employees-plan-and-delegate).
- Proposed owner commit: feat: implement agent orchestration and bounded delegation
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: validate task dependencies and scoped communication
- S06-03: implement task dependency validation. Checks: Reject dependency cycles and unknown IDs; wait releases generation slot; test failure propagation.
- S06-04: implement scoped inter-agent communication. Checks: Scoped agent messages with provenance; raw private data denied, injected message cannot alter authority.
- Built with the results of finished parts as the only messages, see [Dependencies](../architecture/ARCHITECTURE.md#dependencies) and [What employees give each other](../architecture/ARCHITECTURE.md#what-employees-give-each-other).
- Proposed owner commit: feat: validate task dependencies and scoped communication
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P17 — Meetings and mission results

**Branch:** `feat/p17-meetings-and-mission-results`  
**Roadmap coverage:** S06-05–S06-10  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P17: Meetings and mission results for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: implement meetings and action items
- S06-05: implement manual and agent-proposed meetings. Checks: Manual and agent-proposed meetings, agenda, permitted participants and turn bound; test valid/invalid setup.
- S06-06: generate meeting minutes and action items. Checks: Minutes trace to actual messages; action items persisted and duplicate creation prevented.
- Built, see [Meetings](../architecture/ARCHITECTURE.md#meetings) and [OD-25](OPEN_DECISIONS.md#od-25-how-meetings-and-mission-results-work).
- Proposed owner commit: feat: implement meetings and action items
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: consolidate and test multi-agent workflows
- S06-07: consolidate results and handle partial failures. Checks: Consolidate child outputs and partial failures; cancellation and unknown information correctly shown.
- Review of a temporary restriction ([OD-24](OPEN_DECISIONS.md#od-24-how-employees-plan-and-delegate)): since P16 B, a part that is linked with another one can't be divided again. The owner has decided ([OD-25](OPEN_DECISIONS.md#od-25-how-meetings-and-mission-results-work)): it is lifted for parts that need nothing themselves.
- S06-08: validate multi-agent workflows and limits. Checks: Integrated synthetic workflows, then optional real-local mission with at least two agents; record actual outcomes and limits.
- Built, see [Final reports](../architecture/ARCHITECTURE.md#final-reports) and the [measurements](../architecture/HARDWARE_BENCHMARK.md#final-reports-of-missions).
- Proposed owner commit: feat: consolidate and test multi-agent workflows
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — feat: hold meetings in the conference room (added by the owner on 31 December 2026, see [OD-25](OPEN_DECISIONS.md#checkpoint-c-the-conference-room))
- Built, see [The CEO in a meeting](../architecture/ARCHITECTURE.md#the-ceo-in-a-meeting) and [The conference room](../architecture/ARCHITECTURE.md#the-conference-room).
- Approved requirements, limits and states: see [OD-25](OPEN_DECISIONS.md#checkpoint-c-the-conference-room).
- S06-09: show meetings in the existing conference room. Checks: Seats without collisions, walks there and back, speaking, thinking, listening, waiting and walking clearly different and only from real states; a whole meeting with minutes while the browser is closed; cancellation, emergency pause, lost connection, reduced motion and the page without 3D; measured on the Intel Mac.
- S06-10: let the CEO take part in a meeting. Checks: Attending or observing, at most 10 saved remarks to all or one employee, given to the speakers as material and counted apart from the contributions; at most 6 additional answers; both limits configurable and separate from the contributions; pause, resume, end and minutes; permissions, duplicates and restart.
- Without a redesign of the office, new assets or new dependencies.
- Proposed owner commit: feat: hold meetings in the conference room
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P18 — Resource permissions, isolation and employee settings

**Branch:** `feat/p18-agent-capabilities-and-permissions`  
**Roadmap coverage:** S07-01–S07-04, S07-11–S07-13  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P18: Resource permissions, isolation and employee settings for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: harden resource permissions and workspace validation
- S07-01: expand resource-scoped permission management. Checks: Owner-only resource grant/revoke with role matrix; deny self-escalation and revoked access. Allow owner grants to employees who are not in the initial matrix, within limits that no grant can exceed.
- S07-02: harden workspace path validation. Checks: Canonical scoped paths and link escape checks for files and exports; negative tests and residual race risk.
- Built, see [Permissions of employees](../architecture/ARCHITECTURE.md#permissions-of-employees), [Folders and paths](../architecture/ARCHITECTURE.md#folders-and-paths) and [OD-26](OPEN_DECISIONS.md#od-26-permissions-isolation-and-employee-settings).
- Proposed owner commit: feat: harden resource permissions and workspace validation
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: add and verify isolated execution capability
- S07-03: add isolated runner capability behind disabled default. Checks: Disabled-by-default typed isolation interface for Alex/Daniel; fail closed if no compatible containment; no arbitrary shell.
- S07-04: validate execution containment and fail-closed behavior. Checks: Harmless private fixture, resource limits and unexpected network tests in verified isolated environment; keep disabled if it fails.
- Built as an experiment that stays off, see [Isolated code runner](../architecture/ARCHITECTURE.md#isolated-code-runner) and [OD-26](OPEN_DECISIONS.md#od-26-permissions-isolation-and-employee-settings).
- Proposed owner commit: feat: add and verify isolated execution capability
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — feat: manage employee profiles and AI models
- S07-11: add the employee editor. Checks: Edit personality, responsibilities, language and permissions; the interface reads employees from the database, with English and Portuguese texts; outdated and invalid changes refused; earlier versions kept
- S07-12: add AI model settings. Checks: Choose provider and model per employee and task type, and replace a model with a newer one, without editing a file; unavailable models refused; no credentials shown; no automatic change of provider
- Built, see [Stored employees](../architecture/ARCHITECTURE.md#stored-employees), [Choosing models](../architecture/ARCHITECTURE.md#choosing-models) and [OD-26](OPEN_DECISIONS.md#od-26-permissions-isolation-and-employee-settings).
- Proposed owner commit: feat: manage employee profiles and AI models
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint D — feat: let employees read permitted files
- S07-13: let employees read permitted files. Checks: Only after checkpoint A (OD-20); every read through the gateway with the permissions of that moment, for tasks and conversations; other areas, withdrawn permissions and damaged files refused; areas that need approval stay closed until P19 D; instructions inside a file give no permission; limits for size and kinds; the CEO sees which files were read; local models only until the privacy decision of P24; the emergency pause stops it
- Built, see [Files that employees read](../architecture/ARCHITECTURE.md#files-that-employees-read) and [OD-20](OPEN_DECISIONS.md#od-20-when-employees-may-read-files).
- Proposed owner commit: feat: let employees read permitted files
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P19 — Approvals and Security Center

**Branch:** `feat/p19-approvals-audit-and-security`  
**Roadmap coverage:** S07-05–S07-07  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P19: Approvals and Security Center for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: add sealed audit log with 90-day retention
- S07-06, first part: store encrypted audit entries. Checks: changed, missing and cut-off entries noticed; 90 days with exact limits; no private information; deleting hides no damage; upgrade and restore with synthetic data
- Built, see [Audit log](../architecture/ARCHITECTURE.md#audit-log) and [OD-27](OPEN_DECISIONS.md#od-27-approvals-audit-and-security-center).
- Proposed owner commit: feat: add sealed audit log with 90-day retention
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: record permission and security events
- S07-06, second part: record what happens. Checks: sign-in, permissions, real refusals, files that were read, pause, backups and terminal commands; entries linked by task; many refusals combined; the pause never waits for the log; the present log survives a restore
- Built, see [What is recorded](../architecture/ARCHITECTURE.md#what-is-recorded).
- Proposed owner commit: feat: record permission and security events
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — feat: store scoped and expiring approvals
- S07-05, first part: store approvals and their states. Checks: exact digest, 60 minutes, bound to task, session and version of the file; no second decision; restart, restore and a clock that was set back
- Built, see [Approvals](../architecture/ARCHITECTURE.md#approvals). Using them in tasks follows in checkpoint D.
- Proposed owner commit: feat: store scoped and expiring approvals
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint D — feat: use one-time approvals for protected files
- S07-05, second part: a task waits for an approval and uses it once. Checks: permission checked again and approval used up in one transaction; replay, two uses at once, exchanged file, withdrawn permission and forced stops
- Built, see [Approvals in tasks](../architecture/ARCHITECTURE.md#approvals-in-tasks). Without a change of the database.
- Proposed owner commit: feat: use one-time approvals for protected files
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint E — feat: add Security Center
- S07-07: implement security center and alerting. Checks: Security Center from actual audit and approval events; owner-only visibility and blocked alerts; both languages, keyboard, narrow windows; no change of the 3D office
- Built, see [Security Center](../architecture/ARCHITECTURE.md#security-center). Without a change of the database.
- Proposed owner commit: feat: add Security Center
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint F — test: verify approval and audit security
- S07-05–S07-07: test the whole. Checks: SEC02, SEC04, SEC08, SEC09 and SEC11 with a real process, forced stops, threat model
- Checked, see [Security acceptance of P19](../security/P19_ACCEPTANCE.md). No change of the office itself, only of its tests.
- Proposed owner commit: test: verify approval and audit security
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P20 — Privacy, data protection and security recovery

**Branch:** `feat/p20-privacy-and-data-protection`  
**Roadmap coverage:** S07-08–S07-10  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P20: Privacy, data protection and security recovery for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

The owner approved six checkpoints, see OD-28 in OPEN_DECISIONS.md.

Checkpoint A — feat: add privacy overview and data export
- S07-08, first part: see, correct and export. Checks: every table is shown or left out with a reason; the export matches what is stored and names damaged entries; refused without the password, session, CSRF token or right origin; older finished tasks can be reached
- Built, see [Privacy](../architecture/ARCHITECTURE.md#privacy). Without a change of the database.
- Proposed owner commit: feat: add privacy overview and data export
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: add permanent deletion of tasks and meetings
- S07-08, second part: delete tasks, missions, meetings and earlier profile versions, and reach all ended meetings. Checks: whole groups, a preview that is still true, explicit confirmation, no wider access to saved results and memories, referential integrity, upgrade to database version 21
- Before it starts: check that a recovery key is available. The owner confirmed it on 2 January 2027.
- Built, see [Permanent deletion](../architecture/ARCHITECTURE.md#permanent-deletion), with database version 21.
- Proposed owner commit: feat: add permanent deletion of tasks and meetings
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — feat: add data retention and backup cleanup
- S07-08, third part: retention, old backups and upgrade copies. Checks: off until the CEO turns it on, a preview before the first run, the newest two upgrade copies stay, off after every restore
- Built, see [Deletion by age](../architecture/ARCHITECTURE.md#deletion-by-age). Without a change of the database.
- Proposed owner commit: feat: add data retention and backup cleanup
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint D — feat: add recovery checks and guided restore
- S07-09, first part: check the recovery key and a backup without changing anything. Checks: the key is never shown or saved, a test restore, an alert after a restore, a recovery guide
- Built, see [Recovery checks](../architecture/ARCHITECTURE.md#recovery-checks) and the [recovery guide](../RECOVERY.md). Without a change of the database.
- Proposed owner commit: feat: add recovery checks and guided restore
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint E — feat: expand emergency stop and recovery
- S07-09, second part: expand emergency stop and cancellation recovery. Checks: one list of what stops, a report, everywhere signed out, a stop from the terminal, uncertain results after a restart
- Built, see [Emergency stop](../architecture/ARCHITECTURE.md#emergency-stop). Without a change of the database. Interrupted tasks no longer repeat by themselves.
- Proposed owner commit: feat: expand emergency stop and recovery
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint F — test: validate security regression suite
- S07-10: validate security regression suite. Checks: SEC01–SEC14, with SEC10 as a command and SEC13 as partial; report real failures and disable unsafe functions; no certification claims
- Checked, see [Security acceptance of P20](../security/P20_ACCEPTANCE.md). No change of the office itself.
- Proposed owner commit: test: validate security regression suite
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P21 — Office customisation

**Branch:** `feat/p21-build-mode`  
**Roadmap coverage:** S08-01–S08-04  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P21: Office customisation for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

The owner approved five checkpoints, see OD-29 in OPEN_DECISIONS.md.

Checkpoint A — refactor: share office plan and placement rules
- S08-03, first part: one set of rules for browser and backend. Checks: the approved office passes and is drawn the same; blocked doorway, closed-off workstation, unknown or duplicate items, invalid numbers; a plan with a new room
- Built, see [Placement rules](../architecture/ARCHITECTURE.md#placement-rules). No visible change, and without a change of the database.
- Proposed owner commit: refactor: share office plan and placement rules
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: add build mode with placement preview
- S08-02: select, move and rotate, with grid, preview, undo, redo and discard. Checks: preview and saved state are told apart; discarding returns exactly the earlier layout; fixed items say why; keyboard
- Built, see [Build Mode](../architecture/ARCHITECTURE.md#build-mode). Changes can't be saved before checkpoint D.
- Proposed owner commit: feat: add build mode with placement preview
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — feat: add free furniture catalogue
- S08-01, and the rest of S08-02: catalogue, add, duplicate, remove, and a list for use without 3D. Checks: asset ID, footprint, licence and both languages for every asset; duplicates and missing assets; no prices, currencies or locks
- Proposed owner commit: feat: add free furniture catalogue
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint D — feat: persist office layouts
- S08-04, and the rest of S08-03: save and restore, checked by the backend, with database version 22. Checks: reload, restart, backup, outdated save, interrupted save, damaged data, employees who walk or meet while the office changes
- Proposed owner commit: feat: persist office layouts
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint E — test: validate build mode
- S08-01–S08-04 together: the whole workflow in both languages, and performance measured on the target Mac. 60 FPS is a target, not a promise
- Proposed owner commit: test: validate build mode
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P22 — Recruitment and office expansion

**Branch:** `feat/p22-recruitment-and-office-expansion`  
**Roadmap coverage:** S08-05–S08-10  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P22: Recruitment and office expansion for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: add original characters for new employees
- S08-09: add original characters and portraits for candidates. Checks: Original 3D characters in the approved style from combinable parts, each combination unique; portrait rendered from the same character, so both always match; the eight existing characters unchanged; measured frame rate and asset licences
- Proposed owner commit: feat: add original characters for new employees
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: generate fictional recruitment candidates
- S08-05: generate fictional candidates and CVs. Checks: The configured AI writes profile and CV as validated data for a role the owner describes, in English or Portuguese; clearly labelled fictional; no real people, employers or contact details; invalid output refused, cancelling and AI unavailable; a candidate has no tools, permissions or memory
- Proposed owner commit: feat: generate fictional recruitment candidates
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — feat: add interviews and competency tests
- S08-10: implement interviews and role-specific competency tests. Checks: Interview through the existing queue; tests per role with visible criteria; assessment marked as an AI opinion and based only on the answers, never on name, look or background; candidates compared side by side; results saved; a score never hires or rejects anyone
- Proposed owner commit: feat: add interviews and competency tests
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint D — feat: expand departments and shared spaces
- S08-07: implement department and office expansion. Checks: Add department/office geometry with bounds and routes; reject overlaps and preserve existing staff. New rooms add workstations for hiring.
- S08-08: refine cafeteria reception and game room. Checks: Refine coffee, reception and game room using original props; decorative activity never counted as work.
- Proposed owner commit: feat: expand departments and shared spaces
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint E — feat: implement hiring and custom employees
- S08-06: implement hiring and custom employee creation. Checks: Hire a candidate or create an employee from scratch; the CEO confirms the exact name, role, department, workstation, responsibilities, permissions and AI model; all saved together or not at all; agents can't hire; no permissions by default; duplicate, invalid role and occupied workstation refused; without a free workstation, offer the office expansion and keep the candidate; the new employee appears in the directory and 3D office, and is still there after a restart
- Proposed owner commit: feat: implement hiring and custom employees
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P23 — Automation and learning

**Branch:** `feat/p23-automation-and-learning`  
**Roadmap coverage:** S09-01–S09-07  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P23: Automation and learning for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — feat: implement recurring jobs and missed-job review
- S09-01: implement timezone-aware recurrence scheduler. Checks: Persist daily/weekly/monthly timezone-aware recurrence; fake-clock and DST tests.
- S09-02: add missed-job review and deduplication. Checks: Missed occurrences review, unique job+time key; restart and duplicate tests, no catch-up without owner decision.
- Proposed owner commit: feat: implement recurring jobs and missed-job review
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: add administrative and language learning reports
- S09-03: implement daily and weekly administrative reports. Checks: Sophie reports from stored activity, check actual fixture counts, partial data and permissions.
- S09-04: implement language lesson and vocabulary review workflows. Checks: Charlotte lessons and vocabulary reviews in four languages; level selection, due dates and private scope.
- S09-05: implement language progress and weekly report. Checks: Track actual practice events, weekly Charlotte report with no invented scores; missing data test.
- Proposed owner commit: feat: add administrative and language learning reports
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — feat: visualize live AI Core and agent activity
- S09-06: implement AI Core metrics visualization. Checks: AI Core visualises actual queue/provider health; unknown if disconnected, compare to backend.
- S09-07: add live employee activity bubbles and smart screens. Checks: Activity bubbles and screens from safe metadata; redact private content and test reconnect.
- Proposed owner commit: feat: visualize live AI Core and agent activity
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P24 — AI providers, atmosphere and optional integrations

**Branch:** `feat/p24-ai-providers-and-integrations`  
**Roadmap coverage:** S09-08–S09-18  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P24: AI providers, atmosphere and optional integrations for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

For every external provider, the owner requires (OD-23, "Requirements for external providers"):
- Explicit consent before local conversation history, projects or memories are transferred, also for conversations that began with a local model.
- Detection of sensitive information in everything that is sent, before the request.
- Provider and model saved before the execution starts, also for requests that stop or fail.
- Context and output limits for each model.
- Parallel execution that can be configured later. One at a time stays the default for local models.
- No automatic switch to another provider or model.

Checkpoint A — feat: add Claude as an AI provider
- S09-16: integrate Claude. Checks: Common base for remote providers and the Claude adapter; check the official authentication and billing pages again first; fixed official address, credentials only in protected storage; off until the owner switches it on; show what leaves this computer; provider and model per employee and task; streaming, cancelling, limits, declined answers and revoked sign-in tested against a local imitation; no switch between providers without the owner; every requirement for external providers above, each with a negative test; one real request only with the owner's explicit approval
- Proposed owner commit: feat: add Claude as an AI provider
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — feat: add OpenAI as an AI provider
- S09-17: integrate OpenAI. Checks: The same checks as Claude, with OpenAI's own official sign-in methods; both providers and Ollama usable side by side by different employees; one real request only with the owner's explicit approval
- Proposed owner commit: feat: add OpenAI as an AI provider
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — feat: add image generation with OpenAI
- S09-18: implement image generation. Checks: Uses decided in OD-18 first; chosen as a separate model; the CEO confirms each request; type and size of the result checked, stored privately with its origin and labelled as AI-generated; approved characters and portraits never replaced; refusals and cancelling; tested against a local imitation, one real image only with the owner's explicit approval
- Proposed owner commit: feat: add image generation with OpenAI
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint D — feat: add lighting sound seasonal events and notifications
- S09-08: implement real-time day and night lighting. Checks: Local day/night lighting and override; fake-clock timezone boundaries and quality.
- S09-09: add original ambient sound controls. Checks: Original/licensed ambient effects; mute/volume persistence, permission and no autoplay.
- S09-10: add seasonal decorations and outdoor environment. Checks: Christmas/Halloween/New Year/St Patrick events and garden; override and fake-date/path tests.
- S09-11: add optional desktop notifications. Checks: Opt-in desktop notifications with permission and fallback; denied permission and deduplication tests.
- Proposed owner commit: feat: add lighting sound seasonal events and notifications
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint E — feat: add restricted public research adapter
- S09-12: add restricted public research adapter. Checks: Restricted public web adapter, allowlist, SSRF redirect/private-target blocks, size/rate limits and provenance; keep disabled if free authorised access unavailable.
- Proposed owner commit: feat: add restricted public research adapter
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint F — feat: add optional authorised external connectors
- S09-13: add optional GitHub connector. Checks: Optional GitHub official scoped read-only integration first, exact approvals for writes; mock revoked tokens/denial; no live publication; verify zero cost.
- S09-14: add optional calendar connector. Checks: Optional calendar official access, scoped read and approved mutations; mock permission/idempotency and revocation tests.
- S09-15: add optional Gmail connector. Checks: Optional Gmail official scoped read, drafts preferred, exact approval for send/delete; mock tests only, no real send; disable if unavailable.
- Proposed owner commit: feat: add optional authorised external connectors
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## P25 — Release preparation

**Branch:** `release/p25-release-preparation`  
**Roadmap coverage:** S10-01–S10-08  
**Dependency:** previous prompt reviewed and relevant prerequisites met.

Copy this block into Claude Code:

```text
Implement P25: Release preparation for Joaology Office. Read CLAUDE.md and the relevant approved SRS/roadmap. Inspect Git state and existing files. Start only checkpoint A (or the next specifically approved checkpoint). For each checkpoint: confirm required files, implement the listed scope, run the stated checks plus relevant existing scripts, then report actual results, skipped checks, changed files, manual verification, explicit staging paths and the proposed English commit. Never stage, commit, push or start another checkpoint automatically. Preserve prior work and all security/cost/privacy constraints.

Checkpoint A — test: validate and optimize release candidate
- S10-01: expand integration and end-to-end coverage. Checks: Expand integration/E2E regression coverage, run actual offline suite and separately optional real-local smoke; record skipped cases.
- S10-02: optimize measured application resource usage. Checks: Profile office while local model runs, optimize measured bottlenecks and compare identical conditions.
- S10-03: resolve release validation issues. Checks: Fix evidenced release-blocking issues, split unrelated fixes; reproduce and regression-test.
- Proposed owner commit: test: validate and optimize release candidate
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint B — docs: prepare installation architecture security and credits
- S10-04: add installation and configuration guide. Checks: Write final verified clean-clone install guide with actual versions; dry run in temp checkout.
- S10-05: add architecture diagrams and sanitized screenshots. Checks: Add diagrams and actual redacted screenshots, labelled concept/mock where appropriate; verify against implementation.
- S10-06: document security limitations and known issues. Checks: Document actual security checks, residual risks, disabled tools and failures.
- S10-07: prepare credits and release changelog. Checks: Add real credits, dependency/asset licences and changelog, compare actual commits.
- Proposed owner commit: docs: prepare installation architecture security and credits
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

Checkpoint C — release: prepare Joaology Office v1.0.0
- S10-08: prepare Joaology Office v1.0.0. Checks: Prepare v1.0 checklist/metadata; verify clean build, real smoke, Claude, OpenAI and image generation as described in the final release gate, critical tests and all known limitations; owner publishes manually.
- Proposed owner commit: release: prepare Joaology Office v1.0.0
- STOP for review and manual commit. Do not start the next checkpoint until I explicitly confirm.

After the last checkpoint, summarise the prompt's completion and remaining limitations. Wait for my manual review and next prompt. No automatic publication.
```

## Final release gate
All critical security and real-local inference checks must pass or affected features remain disabled. Confirm clean installation, asset licences, synthetic demos, privacy review and actual evidence before owner manually tags and publishes.

The Claude, OpenAI and image generation integrations are required for version 1.0. Each needs one successful real request, made with the owner's explicit approval. Without it the integration is labelled as not verified, and the owner decides whether to release. A clean installation must still work with free local AI alone.
