# Joaology Office

> A local-first, personal AI agency that represents specialised AI agents as human employees in an interactive 3D office.

**Status: early foundation.** There is an application frame with navigation, dark and light themes, an employee directory with profiles, a Focus Mode, a CEO Dashboard, a Task Manager, a Conversations page, a Meetings page, a Files page, notifications and an activity feed, in English and Brazilian Portuguese, a 3D preview of the furnished office with camera controls, and a backend with a password sign-in for the CEO and a connection to an optional local AI model. A permission gateway decides what agents may ask for. So far they can only suggest parts of a task. Navigation entries marked as planned do nothing yet. The CEO and the seven employees stand in the office as 3D characters that can be selected. The CEO can be moved with WASD, the arrow keys or a click on the floor, and finds the way around walls, furniture and people. The characters are animated. An employee who gets a request walks to the desk, works there while the AI does, and goes back afterwards. The participants of a meeting walk to the conference room and take their seats, and the CEO can sit down with them, say something and ask questions. The same live state is shown in the directory, the profile, the conversation and the indicators. Each of the seven employees can be talked to in the profile panel, with a local AI model whose answers can be wrong. They can only write: no employee can act. Conversations are saved encrypted, as many as wanted with each employee, and each can have a project of its own. They can be renamed, archived, searched and deleted, and go on after a restart. The search in the top bar finds people, tasks, conversations and files. Their profiles and permissions are kept in the private database, with the private texts encrypted. The CEO can change personality, responsibilities, language, permissions and AI models there, and bring earlier profiles back. Several can be asked in a row: a queue lets the local model answer one after another, and every request can be cancelled. The CEO can give an employee a task with a priority and a deadline. Tasks, every attempt and their results are saved encrypted, and unfinished ones are found again after a restart. The result of a task is a text too. An employee can suggest how to divide a task among the team. The CEO reviews the plan, and only accepted parts become tasks. A part can need the result of another one, and then waits for it. When all parts are completed, the employee combines them into a final report. If something is missing, that needs the CEO's approval, and the report says what is missing. Several employees can discuss something in a meeting with an agenda, in writing and with a fixed number of contributions. Only the CEO starts one, also if an employee has proposed it. It ends with minutes, and the CEO chooses which action items become drafts of tasks. The CEO can keep files, encrypted, sort them by area and folder, give them to employees and tasks, and save the result of a task as a file. Employees read a text, Markdown, CSV or JSON file only when the CEO attaches it to a task or message and their permissions allow it, and it is recorded which files were read. They can remember short texts, privately or shared with chosen employees, departments or everyone. An employee can suggest a memory, and it is saved only after the CEO confirms it. The dashboard and each employee's performance count tasks, working time and requests to the AI from what is stored, without scores or costs. Encrypted backups are made automatically and on request, can also go to a disk that the CEO chooses, and can be restored on this Mac or another one. The camera can follow an employee. An emergency pause stops all AI work at once, also across a restart, until the CEO resumes it. Requests for approval can be decided in the notifications, but so far only a labelled test creates one, and nothing is carried out. An animation demo previews sitting, typing and conversation. It does not show real activity, and gives way to it. The activity feed lists only real events, such as an answer, a completed task or losing the backend. Demo tasks and demo notifications are invented and labelled. The sections on vision, team, principles and technology describe intended design.

"Joaology Office" is a working name. Branding is planned to be configurable.

## Vision

One human owner, the CEO, delegates work to a team of specialised agents, follows its progress and approves consequential actions. The original low-poly 3D office is intended as a visual control surface for actual tasks, not a simulation of completed work.

## Planned team

| Name | Role | Department |
|---|---|---|
| Sophie | Chief of Staff | Operations, including reminders, scheduling and itineraries |
| Will | Financial Analyst | Finance |
| Julia | Academic Advisor | Education |
| Alex | IT & Cybersecurity Specialist | Cybersecurity |
| Paul | Research Analyst | Research |
| Daniel | Software & Game Developer | Development |
| Charlotte | Language & Cultural Specialist | Languages & Cultural Studies |

All seven are fictional AI employees. João Macedo, CEO & Founder, is the human owner and will control the CEO character directly.

## Design principles

- **Local-first:** local AI inference, with no mandatory paid services and no silent cloud fallback. Services billed separately need the owner's explicit approval.
- **Human oversight:** sensitive actions require explicit owner approval.
- **Deny by default:** permissions are enforced by the backend, never by trusting model output.
- **Honest status:** demo and mock behaviour is clearly labelled and never presented as real work.
- **Accessible:** essential functions remain available without the 3D view, with an interface in English and Brazilian Portuguese.

## Planned technology

TypeScript monorepo with React, Vite and React Three Fiber on the frontend, and Node.js, Express and SQLite on the backend. AI models are reached through configurable providers. The first one is Ollama, with `qwen3:4b-instruct` as the provisional local model. Each agent or task can use another model.

## Documentation

Start with the [documentation index](docs/README.md), which links to the requirements, architecture, threat model, roadmap and open decisions.

## Privacy

This repository is for source code, documentation, redistributable assets and synthetic demo data only. Real databases, documents, credentials, logs and backups must be stored outside the source tree. See [repository boundaries](docs/security/REPOSITORY_BOUNDARIES.md). The ignore rules are a safety net, not a substitute for reviewing changes before each commit.

## Development

Requires Node.js 22.18 or later and npm. Run from the repository root:

| Command | Purpose |
|---|---|
| `npm ci` | Install the locked dependencies |
| `npm run dev` | Start the backend and frontend, then open http://127.0.0.1:5173 |
| `npm run reset-password` | Remove the CEO's password and sign out everywhere, for a forgotten password. All data stays |
| `npm run pause-office` | Emergency pause from the terminal, for when the page doesn't answer |
| `npm run recovery-key` | Make or replace the recovery key for the encrypted data |
| `npm run check-recovery-key` | Check your recovery key and your newest backup without changing anything |
| `npm run use-recovery-key` | Open the data again if the Keychain entry is lost |
| `npm run restore-copy` | Go back to a copy from before an upgrade |
| `npm run restore-backup` | Restore a backup on another Mac, or when the office no longer starts |
| `npm run check` | Run every check below, up to `npm run build` |
| `npm run format:check` | Check formatting (`npm run format` fixes it) |
| `npm run lint` | Lint the code |
| `npm run typecheck` | Check types in every package |
| `npm test` | Run the automated tests |
| `npm run test:ai` | Ask the real local model, with Ollama running. Not part of the ordinary tests |
| `npm run verify-isolation` | Show whether code could be contained on this Mac, with invented tests only. Turns nothing on |
| `npm run check-secrets` | Look for secrets in what is staged for a commit. Needs [Gitleaks](docs/security/REPOSITORY_BOUNDARIES.md#secret-scanning) |
| `npm run build` | Build the frontend |
| `npm run build:characters` | Sculpt the 3D characters again after changing `scripts/characters` |

If something goes wrong, see the [recovery guide](docs/RECOVERY.md).

The code is split into `apps/frontend`, `apps/backend` and `packages/shared`. Node.js runs the backend TypeScript directly, so it has no build step. Both development servers listen on loopback only.

The first time, the page asks for a setup code. The backend prints it in the terminal, and it works until a password is chosen. The database is in `~/Library/Application Support/joaology-office/database`. Files are in the folder `files` beside it. The private texts and all files are encrypted with a key in the macOS Keychain, so the backend needs macOS. Make a recovery key with `npm run recovery-key` after choosing the password: without it, a lost Keychain entry means lost data, and backups can't be opened on another Mac. [Backups](docs/architecture/ARCHITECTURE.md#backups) are in the folder `backups` beside the database, and can also go to an external disk. See [encryption](docs/architecture/ARCHITECTURE.md#encryption). Set `OFFICE_DATA_DIR` in a `.env` file to use another folder outside this repository, as in [`.env.example`](.env.example).

Local AI is optional. It needs [Ollama](https://ollama.com) on `127.0.0.1:11434` with the model installed. See [AI models](docs/architecture/ARCHITECTURE.md#ai-models) for the settings.

GitHub Actions runs the same checks, plus a secret scan of the Git history, on pull requests and pushes to `main`. It doesn't run local AI or 3D benchmarks.

TypeScript stays on version 6.0 until `typescript-eslint` supports version 7.

The project is built in small, owner-reviewed increments, with Claude Code as a development assistant. Claude Code is not a runtime dependency. Working rules are in [CLAUDE.md](CLAUDE.md).

## Licence

Project-owned code is available under the [MIT License](LICENSE). Third-party assets, dependencies and models retain their own licences. See [asset origins and licences](docs/ASSETS.md).
