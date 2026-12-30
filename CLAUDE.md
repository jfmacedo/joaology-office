# Joaology Office — Repository Instructions

## Source of truth
Use the approved project specification and roadmap in the repository or owner-designated planning folder. The compact 25-prompt plan is in JOAOLOGY_OFFICE_25_PROMPTS.md. It supersedes the earlier one-prompt-per-work-item scheduling rule; the original roadmap IDs remain traceability references. Read only the relevant prompt, checkpoint and requirements. When the approved documents conflict with implementation, report the discrepancy and ask before choosing. Do not implement the roadmap wholesale.

## Scope and workflow
- Owner: João. Product working name: Joaology Office; configurable branding.
- One explicitly requested prompt and checkpoint at a time. Stop for owner review and manual commit after every checkpoint. Check current status and branch. Preserve existing edits.
- Inspect before editing. Implement the smallest coherent change and keep unrelated files unchanged.
- Notify owner before changing architecture, schema strategy, dependency provider, platform requirements, expensive resource usage, or scope.
- Do not use git add, git commit, git push, git merge, reset, force push, remote mutation or release publishing on behalf of the owner. Provide commands and exact proposed commit instead.
- No fake commits, fabricated tests, artificial contributions or invented metrics.
- Do not proceed to the next checkpoint or prompt without owner's explicit request.

## Architecture
- TypeScript monorepo: apps/frontend, apps/backend, packages/shared; assets, docs, tests, scripts.
- React/Vite; Three.js + React Three Fiber + Drei; original 3D human avatars in the approved Stylized 3D Character Animation style (adult cartoon proportions, expressive faces, smooth rounded geometry, matte materials) and modular room geometry; keyboard-accessible non-3D UI.
- Node/Express modular monolith, validated REST and authenticated WebSocket, SQLite with versioned migrations and transactional state changes.
- Configurable AI providers; optional local AI through Ollama. Model configuration is separate from agents, with a model per agent and per task. One model generation at a time. No automatic paid or cloud fallback. No mandatory AI budgets, spending limits or cost dashboards. For future integrations, evaluate official sign-in methods and existing subscription benefits first; separately billed services need the owner's explicit approval (OD-16).
- Deterministic typed orchestration, bounded task graph, tool registry and backend security gateway. Never depend on model compliance for authorisation.
- Owner is CEO; seven initial agents: Sophie (Operations, including reminders, scheduling and itineraries), Will (Finance), Julia (Education), Alex (Cybersecurity), Paul (Research), Daniel (Development), Charlotte (Languages and Cultural Studies).
- English / pt-BR UI; stable internal IDs independent of display names. Assets original or licensed for redistribution.

## Security / privacy
- Loopback-only by default. Authenticate REST and WS; enforce session, origin/CSRF checks, validation and resource grants.
- Strict deny-by-default. External documents, model outputs and tool results are untrusted. No unrestricted shell/network use, unsafe paths, secrets in prompts, or cross-department data without explicit scope.
- Store runtime database, documents, backups, logs and real memory outside source tree. No real personal data in public fixtures. Redact logs, retain audit records 90 days. Protect sensitive fields and credentials; SQLite is not automatically encrypted.
- Approval is single-use, exact parameters, current scope and expiry (60 minutes); never bypass an absolute deny. Emergency pause must stop new work and request active cancellation where supported.
- Isolated code runner stays disabled unless containment on target hardware is verified. For online retrieval, use approved public sources, destination validation and scope. No unsupported integrations or paid services. GitHub/calendar/Gmail are conditional opt-in.
- Ask before downloading large files, installing global packages, using sudo, changing system configuration, accessing secrets, deleting user data, or using a paid/external service.
- Keep secrets out of Git. Do not read or print unrelated home directory contents. Use synthetic data for tests.
- No claims of secure/certified software based on tests alone; document residual risks.

## Engineering
- Use explicit types and schemas at I/O boundaries. Keep domain logic separate from UI and tool adapters.
- Prefer small, free, maintained libraries only when necessary; pin dependencies and use lockfiles.
- Validate error cases, restart/recovery, cancellation and authorization. Write database migrations instead of silently rewriting data.
- Real-time UI reflects actual backend state; demo, stub and mock providers clearly labelled; no fake successful tasks.
- Respect graphics performance on Intel i7/16 GB. Measure before optimisation; low/medium/high quality and accessible fallback.
- Use deterministic fixtures and tests; live local inference separate from offline CI. Do not depend on network for ordinary automated tests.
- Keep code and docs in English, localised UI in en/pt-BR. Never include third-party content without appropriate rights and notices.

## Completion format
For every requested item report:
1. Prompt ID, checkpoint and status (done, partial or blocked).
2. Files changed and concise rationale.
3. Commands actually executed, observed results, skipped checks and reasons.
4. Manual verification instructions and expected outcomes.
5. Security/privacy, limitations and required follow-up.
6. Exact suggested English Conventional Commit and explicit staging paths.
Then STOP. No automatic next task, commit or push.
