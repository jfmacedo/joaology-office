# Joaology Office — Development Roadmap and Portfolio Guide

**Version:** 1.1, planning baseline with the owner's decisions of 30 December 2026  
**Companion:** JOAOLOGY_OFFICE_PROJECT_SPECIFICATION.md  
**Date:** 28 December 2026  
**Status:** Approved approach; proposed work items, not implementation history.

## Changes in version 1.1

The owner approved these on 30 December 2026. The reasons are in OPEN_DECISIONS.md, and the order of work is in JOAOLOGY_OFFICE_25_PROMPTS.md. IDs name work items and don't show the order.

- **Encryption first (OD-02):** S05-08 comes before S05-03, so tasks, files, memories and conversations are protected from the start.
- **Interface parts without a work item (OD-15):** S05-11 to S05-15, S07-11 and S07-12 are new.
- **Employees read files (OD-20):** S07-13 is new, after the improved permissions of S07-01 and S07-02.
- **Recruitment (OD-19):** S08-09 and S08-10 are new. S08-05 and S08-06 cover more.
- **Meetings in the conference room (OD-25):** S06-09 and S06-10 are new.
- **AI providers (OD-16):** S09-16 to S09-18 are new and required for version 1.0. Ollama stays as an optional local provider.

No work item was removed.

## Compact workflow note (v2.1)

The 97 original IDs below are retained for traceability, and 15 were added. Use JOAOLOGY_OFFICE_25_PROMPTS.md for the active 25-prompt / 70 planned-checkpoint workflow. The compact grouping changes delivery granularity only; all requirements, dependencies, security gates and milestones still apply. The owner performs manual commits after each checkpoint. The following original workflow remains historical reference wherever it says one prompt per work item.

## 1. Workflow

The owner develops the application with Claude Code, one small coherent work item per prompt. Before implementation, create or select a GitHub Issue, identify dependencies and acceptance tests, and branch from the latest main. Ask Claude to modify only the required files, run relevant checks and describe changes, risks, and proposed commit message. Review all diffs and tests manually. Commit and push yourself, then open a PR and merge after review. Do not invent dates, squash away necessary history for the sole purpose of aesthetics, or create artificial empty commits.

The roadmap below includes 112 suggested atomic work items. They are a planning inventory, not a required commit quota. Split or combine only when technically justified. A failing test or incomplete dependency blocks the next dependent work item.

## 2. Branch and commit policy

- main: stable, reviewed increments.
- feat/: functional improvements; fix/: bug repairs; docs/: documentation; refactor/: internal improvement; chore/: project configuration; release/: release preparation.
- Use English Conventional Commits: feat, fix, docs, test, refactor, perf, chore, ci, style. Prefer imperative, specific messages; add scope when helpful.
- Create a PR for a meaningful coherent feature/sprint or smaller unit. Keep actual reviewed commits where preserving them is appropriate; no artificial contributions.
- Never commit runtime data, personal workspace, account tokens, personal screenshots or real financial/academic documents.
- Public repository uses MIT for project-owned code, separate notices for third-party content.
- Do not give Claude permission to commit or push by default. Joaology Office runtime agents must also never publish without explicit action-bound approval.

Example manual workflow (replace placeholder path and branch with actual names):

```bash
git switch main
git pull --ff-only
git switch -c feat/office-camera
# Implement the scoped work item; run relevant tests.
git status
git diff
git add path/to/reviewed-file
git diff --cached
git commit -m "feat: implement isometric camera controls"
git push -u origin feat/office-camera
```

The example requires an existing initialised repository and remote. No remote or code has been created yet. Inspect staged diff for secrets and unrelated changes, and use the exact files rather than blindly adding all.

## 3. Sprint 0 — Foundation and feasibility (v0.0)

**Goal:** establish technical baseline before committing to expensive 3D or model implementation.

| ID | Proposed commit |
|---|---|
| S00-01 | chore: initialize Joaology Office repository |
| S00-02 | docs: add project vision and requirements |
| S00-03 | docs: document architecture and threat model |
| S00-04 | chore: establish clean public repository boundaries |
| S00-05 | chore: configure TypeScript monorepo |
| S00-06 | chore: configure linting and formatting |
| S00-07 | test: benchmark Intel macOS compatibility |
| S00-08 | ci: add automated build and test workflow |

Branch examples: chore/project-foundation, test/hardware-spike.

**Gate:** confirm macOS and hardware versions, compatible Node and rendering path, local model candidate, RAM/latency measurements and privacy-safe layout. Test initial scene while model runs. Record actual measured results; if unsuitable, select smaller local model/graphics settings, or document limitation. No mandatory paid fallback. Use synthetic data.

## 4. Sprint 1 — 3D environment (v0.1)

| ID | Proposed commit |
|---|---|
| S01-01 | feat: initialize Three.js scene |
| S01-02 | feat: implement isometric camera controls |
| S01-03 | feat: create modular office floor and walls |
| S01-04 | feat: implement eight department layouts |
| S01-05 | feat: add initial furniture catalogue assets |
| S01-06 | feat: add reception and common areas |
| S01-07 | perf: optimize initial 3D rendering |

Branch: feat/office-environment or smaller feature branches.

**Gate:** render an original low-poly office; stable zoom, rotation and pan; label rooms; verify graphics quality and asset licence provenance. All spaces planned, but initially use simple modular geometry. Measure FPS on target machine.

## 5. Sprint 2 — Employee system (v0.2)

| ID | Proposed commit |
|---|---|
| S02-01 | feat: create employee and department data models |
| S02-02 | feat: add eight original human employee avatars |
| S02-03 | feat: implement controllable CEO character |
| S02-04 | feat: implement keyboard navigation |
| S02-05 | feat: implement click-to-move navigation |
| S02-06 | feat: add avatar animations and state mapping |
| S02-07 | test: validate collision and pathfinding |

**Gate:** Sophie, Martin, Julia, Alex, Paul, Mia, Daniel, Charlotte plus CEO visible. No robots. Movement cannot cross obstacles. If task backend is absent, mark animated activity as demo/idle, not live inference.

## 6. Sprint 3 — User experience (v0.3)

| ID | Proposed commit |
|---|---|
| S03-01 | feat: create application navigation and fallback views |
| S03-02 | feat: implement employee selection and profile panel |
| S03-03 | feat: add task board interface with demo data |
| S03-04 | feat: add notification center |
| S03-05 | feat: implement English and Portuguese localization |
| S03-06 | feat: add graphics audio and accessibility settings |
| S03-07 | feat: implement configurable brand identity |

**Gate:** owner can navigate by keyboard or mouse, select agents, switch language and brand; demo-only states clearly labelled. Provide administration without requiring 3D render.

## 7. Sprint 4 — Secure local AI integration (v0.4)

This security foundation starts before real tools or private data. Advanced Security Center remains Sprint 7.

| ID | Proposed commit |
|---|---|
| S04-01 | feat: implement CEO authentication and protected local API |
| S04-02 | feat: add deny-by-default tool policy and resource boundaries |
| S04-03 | feat: configure local model provider adapter |
| S04-04 | test: validate real local inference smoke test |
| S04-05 | feat: implement eight agent instruction profiles |
| S04-06 | feat: implement individual agent chat and streaming |
| S04-07 | feat: implement bounded single-worker execution queue |
| S04-08 | feat: add basic approval and emergency pause controls |
| S04-09 | feat: synchronize runtime states with 3D interface |

**Gate:** authenticated local API and WebSocket; model generates actual output; profiles use scoped instructions; cloud fallback disabled. No external connector or arbitrary tool execution. Charlotte supports text dialogue and corrections. Queue waits/cancels safely; prototype model limitations documented.

## 8. Sprint 5 — Persistent tasks and memory (v0.5)

| ID | Proposed commit |
|---|---|
| S05-01 | feat: initialize SQLite and versioned migrations |
| S05-02 | feat: persist agent profiles and resource grants |
| S05-03 | feat: implement task creation assignment and deadlines |
| S05-04 | feat: persist execution history and queue recovery |
| S05-05 | feat: implement scoped workspace import and output export |
| S05-06 | feat: implement private agent memory with provenance |
| S05-07 | feat: implement permission-filtered shared knowledge |
| S05-08 | feat: protect sensitive stored data and credentials |
| S05-09 | feat: add protected local backup and restore |
| S05-10 | test: validate restart and persistence workflows |
| S05-11 | feat: add CEO dashboard with real figures |
| S05-12 | feat: add employee performance |
| S05-13 | feat: locate and follow employees in the office |
| S05-14 | feat: save conversations and add conversations page |
| S05-15 | feat: implement search across the office |

**Order:** S05-08 follows S05-02, before anything else is stored.

**Gate:** data survives restart; encrypted sensitive fields validated before tasks, files, memories or conversations are stored, including existing data, migration copies and backups; unauthorised resource access fails. Confirm backup recovery using fixtures. Do not describe SQLite as fully encrypted by default.

## 9. Sprint 6 — Multi-agent collaboration (v0.6)

| ID | Proposed commit |
|---|---|
| S06-01 | feat: implement agent orchestrator |
| S06-02 | feat: implement bounded task delegation |
| S06-03 | feat: implement task dependency validation |
| S06-04 | feat: implement scoped inter-agent communication |
| S06-05 | feat: implement manual and agent-proposed meetings |
| S06-06 | feat: generate meeting minutes and action items |
| S06-07 | feat: consolidate results and handle partial failures |
| S06-08 | test: validate multi-agent workflows and limits |
| S06-09 | feat: show meetings in the conference room |
| S06-10 | feat: let the CEO take part in meetings |

**Gate:** one real mission uses two or more agents, persistent child tasks and a consolidated result. No cycles or nested-generation deadlock; failure handling and permissions verified. Agent-generated demos must be differentiated from scripted mocks.

## 10. Sprint 7 — Advanced security and privacy (v0.7)

| ID | Proposed commit |
|---|---|
| S07-01 | feat: expand resource-scoped permission management |
| S07-02 | feat: harden workspace path validation |
| S07-03 | feat: add isolated runner capability behind disabled default |
| S07-04 | test: validate execution containment and fail-closed behavior |
| S07-05 | feat: implement one-time expiring action approvals |
| S07-06 | feat: implement redacted audit logs and retention |
| S07-07 | feat: implement security center and alerting |
| S07-08 | feat: implement privacy export correction and deletion |
| S07-09 | feat: expand emergency stop and cancellation recovery |
| S07-10 | test: validate security regression suite |
| S07-11 | feat: add employee editor |
| S07-12 | feat: add AI model settings per employee and task |
| S07-13 | feat: let employees read permitted files |

**Gate:** pass security scenarios in SRS or document unresolved failure and disable affected capability. Verify isolation before enabling code execution and network controls before web retrieval. The CEO is the only permission administrator. Confirm 90-day log retention and 60-minute approval expiration, with exact action binding.

## 11. Sprint 8 — Office customisation (v0.8)

| ID | Proposed commit |
|---|---|
| S08-01 | feat: implement free furniture catalogue |
| S08-02 | feat: implement build mode placement and rotation |
| S08-03 | feat: validate layout collisions and accessible routes |
| S08-04 | feat: persist office customizations |
| S08-05 | feat: generate fictional recruitment candidates |
| S08-06 | feat: implement hiring and custom employees |
| S08-07 | feat: implement department and office expansion |
| S08-08 | feat: refine cafeteria reception and game room |
| S08-09 | feat: add original characters for new employees |
| S08-10 | feat: add interviews and competency tests |

**Gate:** decoration survives reload; mandatory paths remain accessible; hiring needs the CEO's confirmation and a free workstation, and creates validated agent and scope configuration rather than paid model enrolment. Candidates are fictional, and test results never decide on their own. Existing agents remain stable.

## 12. Sprint 9 — Automation and refinement (v0.9)

| ID | Proposed commit |
|---|---|
| S09-01 | feat: implement timezone-aware recurrence scheduler |
| S09-02 | feat: add missed-job review and deduplication |
| S09-03 | feat: implement daily and weekly administrative reports |
| S09-04 | feat: implement language lesson and vocabulary review workflows |
| S09-05 | feat: implement language progress and weekly report |
| S09-06 | feat: implement AI Core metrics visualization |
| S09-07 | feat: add live employee activity bubbles and smart screens |
| S09-08 | feat: implement real-time day and night lighting |
| S09-09 | feat: add original ambient sound controls |
| S09-10 | feat: add seasonal decorations and outdoor environment |
| S09-11 | feat: add optional desktop notifications |
| S09-12 | feat: add restricted public research adapter |
| S09-13 | feat: add optional GitHub connector |
| S09-14 | feat: add optional calendar connector |
| S09-15 | feat: add optional Gmail connector |
| S09-16 | feat: add Claude as an AI provider |
| S09-17 | feat: add OpenAI as an AI provider |
| S09-18 | feat: add image generation with OpenAI |

**Gate:** scheduler has reliable occurrence IDs and missed execution review. Reports use real stored data. Test notification permissions; conditional integrations need official free authorised access and scoped credentials, otherwise keep disabled and document reasons. S09-16 to S09-18 are not conditional: they are built and tested for version 1.0, but stay switched off until the owner approves the sign-in method, any separate billing and what leaves the computer. They also meet the owner's [requirements for external providers](OPEN_DECISIONS.md#requirements-for-external-providers). Voice stays post-1.0 unless a separately approved free local solution is verified. Public research is not guaranteed, and inaccessible sources must be labelled.

## 13. Sprint 10 — Release (v1.0)

| ID | Proposed commit |
|---|---|
| S10-01 | test: expand integration and end-to-end coverage |
| S10-02 | perf: optimize measured application resource usage |
| S10-03 | fix: resolve release validation issues |
| S10-04 | docs: add installation and configuration guide |
| S10-05 | docs: add architecture diagrams and sanitized screenshots |
| S10-06 | docs: document security limitations and known issues |
| S10-07 | docs: prepare credits and release changelog |
| S10-08 | release: prepare Joaology Office v1.0.0 |

**Gate:** clean clone + documented free install, real local-model smoke test, Claude, OpenAI and image generation each verified by one real request approved by the owner, all critical security checks, synthetic demo, backup restore, English/Portuguese UI, reviewed asset licences and no leaked credentials. Publish only verified capabilities. Conditional features may be omitted or disabled with clear release notes. The AI providers are not conditional.

## 14. Definition of done for any work item

- Relevant requirement IDs and issue recorded.
- Scope is small and coherent; no unrelated changes.
- Unit/integration tests and relevant manual checks run; report actual pass/failure and skipped checks.
- No hardcoded secrets, private data, unlicensed assets or unnecessary dependencies.
- UI states honestly distinguish real execution from mock/demo.
- Security and migrations considered where relevant.
- Relevant documentation updated.
- Owner reviews diff, then manually commits. PR review and CI before merge where available.

Common checks will be defined in Sprint 0 package scripts (for example lint, typecheck, test and build). Do not assume a script exists until it has been added and verified. CI should use deterministic mocks; real inference tests are opt-in local runs to avoid dependence on paid or unavailable services.

## 15. Issue template

Title: concise deliverable.

- Background / requirement IDs
- Dependencies and relevant architectural decision
- In scope / out of scope
- Acceptance criteria (observable and testable)
- Security, privacy and asset considerations
- Verification commands and expected result
- Screenshot or benchmark evidence, if useful
- Proposed commit message

Use GitHub Projects board columns Backlog, Ready, In Progress, Review and Done. Labels: feature, bug, security, documentation, 3d-design, artificial-intelligence, performance, enhancement. Keep public issues free of real personal information.

## 16. Architecture Decision Records to create

| ADR | Decision |
|---|---|
| ADR-001 | Local-first, zero mandatory paid services |
| ADR-002 | TypeScript modular monolith and monorepo |
| ADR-003 | Three.js / R3F original low-poly office |
| ADR-004 | SQLite private persistence and migrations |
| ADR-005 | Local model adapter and single-generation queue |
| ADR-006 | Deterministic orchestration and scoped memory |
| ADR-007 | Human approval and backend policy enforcement |
| ADR-008 | Isolated runner feasibility and disabled-by-default fallback |
| ADR-009 | External connector opt-in, free authorised access |
| ADR-010 | Configurable brand, locale, accessibility and demo isolation |

Each ADR: context, decision, alternatives, consequences, status, date and test evidence. Do not treat pending compatibility outcomes as approved facts.

## 17. LinkedIn portfolio milestones

Publish in English after a meaningful milestone. These are editorial themes, not prewritten achievements.

| Post | When | Evidence to collect |
|---|---|---|
| 1 — Introducing Joaology Office | Planning completed | Project concept art clearly labelled as conceptual, problem statement, repo link once created |
| 2 — Designing a Local Multi-Agent Architecture | Sprint 0 | Architecture diagram, feasibility results, trade-offs |
| 3 — Bringing AI Agents to Life | Sprints 1–3 | Original 3D office demo, avatar interactions, measured FPS |
| 4 — Running AI Locally | Sprints 4–5 | Genuine local inference, resource use, persistent task |
| 5 — Building Agent Collaboration | Sprint 6 | Real mission and subtask dependency trace |
| 6 — Securing Agentic AI Systems | Sprint 7 | Threat model, tested blocked requests, limitations and mitigation evidence |
| 7 — Joaology Office v1.0 | Sprint 10 | Sanitised recording, release notes, README and verified installation steps |

Record screenshots, short videos, benchmark data, bugs solved, ADRs and tests while doing the work. Mention use of Claude Code honestly and describe the owner's decisions, verification and learning. Never imply that unbuilt features are operational, that tests prove invulnerability, or that a model has performed tasks that were scripted. Do not publish personal records or tokens in demos.

## 18. Next planning stage

Prepare the Master Prompt, CLAUDE.md and sequential work-item prompts from this approved baseline. Each prompt must include one scope, dependencies, exact outcome, files to inspect, privacy constraints, test and review instructions, stopping point and proposed commit message. Claude should ask or report a blocked dependency rather than silently implementing a different architecture. Do not instruct it to automatically implement future sprints.

**End of roadmap — v1.0 planning baseline**
