# Open decisions

Discrepancies found in the approved planning documents, and findings that affect them. **Recommendations are proposals, not approved changes.** The owner decides, and the outcome is recorded here before the listed checkpoint starts.

| ID | Topic | Decide before | Status |
|---|---|---|---|
| OD-01 | Storage is delivered after features that need it | P11 checkpoint A | Resolved |
| OD-02 | Encryption is delivered after document import and memory | P14 checkpoint B | Resolved |
| OD-03 | Which agents may use public research | P11 checkpoint A | Resolved |
| OD-04 | Location of project documents | P01 checkpoint B | Resolved |
| OD-05 | Secret scanning has no work item | P02 checkpoint C | Resolved |
| OD-06 | Network target test runs before the feature exists | P20 checkpoint A | Resolved |
| OD-07 | Whether Alex may edit code | P11 checkpoint A | Resolved |
| OD-08 | Tested models make language mistakes | P11 checkpoint B | Provisional model chosen; language comparison open |
| OD-09 | Approved floor plan and team of seven | P04 checkpoint A | Resolved |
| OD-10 | Who takes over Mia's work | P06 checkpoint A | Resolved |
| OD-11 | No space for the planned garden | S09-10 | Resolved |
| OD-12 | Martin renamed to Will, and final job titles | P06 checkpoint A | Resolved |
| OD-13 | Character style differs from low-poly | P06 checkpoint B | Resolved |
| OD-14 | Collisions are built, not only validated | P08 checkpoint B | Resolved |
| OD-15 | Interface parts without a work item | P14 checkpoint B | Resolved |
| OD-16 | AI providers, subscriptions and costs | P11 checkpoint B | Resolved |
| OD-17 | Where the encryption key is kept | P14 checkpoint B | Resolved |
| OD-18 | What image generation is used for | P24 checkpoint C | Open |
| OD-19 | Scope of recruitment | P22 checkpoint A | Resolved |
| OD-20 | When employees may read files | P18 checkpoint D | Resolved |
| OD-21 | Who saves memories | P15 checkpoint A | Resolved |
| OD-22 | Where backups are and how they are restored | P15 checkpoint B | Resolved |
| OD-23 | How conversations are saved and searched | P15 checkpoint C | Resolved |
| OD-24 | How employees plan and delegate | P16 checkpoint A | Resolved |
| OD-25 | How meetings and mission results work | P17 checkpoint A | Resolved. Open: a later review of which tasks a meeting can be about |
| OD-26 | Permissions, isolation and employee settings | P18 checkpoint A | Resolved |
| OD-27 | Approvals, audit and Security Center | P19 checkpoint A | Resolved |
| OD-28 | Privacy, data protection and security recovery | P20 checkpoint A | Resolved |

## OD-01: Storage is delivered after features that need it

- **Conflict:** login and sessions (P11), the queue (P12) and basic approvals (P13) come before SQLite (P14, S05-01). The specification requires a persistent queue and defines stored users, sessions and approvals.
- **Options:** move the minimal SQLite and migration setup (S05-01) to the start of P11, or use temporary storage in P11 to P13 and replace it in P14.
- **Decision:** on 30 December 2026 the owner moved the minimal SQLite and migration setup (S05-01) to P11 checkpoint A, with only the tables that sign-in needs. It uses the SQLite included in Node.js.
- **P14 A:** the same database now also holds the employees, their profiles and permissions.
- **P12 B:** the queue is kept in memory only, like the conversations it serves. Saving it follows with S05-04 in P14.
- **P14 C:** tasks and every attempt are saved in the same database, encrypted. The queue in memory only holds what is given to the AI now, and conversations stay in memory until P15 C.
- **P13 A:** open approvals are kept in memory only, because none can be carried out yet. The emergency pause is saved in a small private file, so that a restart never ends it.

## OD-02: Encryption is delivered after document import and memory

- **Conflict:** document import (P14 C) and agent memory (P15 A) come before protection of sensitive fields (P15 B, S05-08). The roadmap requires that protection before real sensitive input is accepted.
- **Options:** keep the order and allow only synthetic data until P15 B is verified, or move S05-08 before P14 C.
- **Wider than first recorded:** task texts and results, saved from S05-03 on, are sensitive too.
- **Decision:** on 30 December 2026 the owner moved encryption before the storage of tasks and conversations. S05-08 is now P14 checkpoint B, and the later checkpoints of P14 move by one letter.
- **Effect:** it also protects what is already stored, the copies made before a migration and later backups. Sensitive real content waits until this checkpoint is verified.
- **What encryption doesn't hide:** IDs, states, dates and links between records stay readable, because the database needs them to search and check. Free text is protected.
- **Where the key is kept:** see [OD-17](#od-17-where-the-encryption-key-is-kept).

## OD-03: Which agents may use public research

- **Conflict:** the permission matrix (section 9.2) allows restricted public research for all eight agents. The agent profiles (section 2.1) list web retrieval only for Paul.
- **Options:** grant it to Paul only, or to all eight.
- **Decision:** on 30 December 2026 the owner chose Paul only. The others request research through tasks. The feature itself arrives in P24 and stays disabled until then.

## OD-04: Location of project documents

- **Conflict:** the setup guide's example stages the documents from the repository root, while the specification defines a `docs/` directory.
- **Decision:** the owner chose `docs/` when requesting P01 checkpoint B on 29 December 2026.

## OD-05: Secret scanning has no work item

- **Conflict:** the threat model and test SEC10 require staged changes to be scanned for secrets, but no roadmap item introduces a scanner. SEC10 is first run in P20.
- **Options:** add a free scanner with the CI workflow in P02 C, or add it in P20.
- **Decision:** on 29 December 2026 the owner approved adding a free scanner to the CI workflow in P02 C. Gitleaks (MIT) scans the full Git history.
- **Built in P20 F:** CI scans only what has been pushed. `npm run check-secrets` scans staged changes before a commit, as SEC10 describes ([OD-28](#od-28-privacy-data-protection-and-security-recovery)).

## OD-06: Network target test runs before the feature exists

- **Conflict:** P20 B runs SEC01 to SEC14, but the network access tested by SEC13 is not delivered until P24 E.
- **Options:** in P20 verify only that network access is unavailable and run the full SEC13 in P24 E, or build the destination validator early.
- **Recommendation:** the first option, with SEC13 reported as partial in P20.
- **Decision:** on 2 January 2027 the owner chose the first option, with the plan of P20 ([OD-28](#od-28-privacy-data-protection-and-security-recovery)). The full test belongs to P24 E.

## OD-07: Whether Alex may edit code

- **Conflict:** the permission matrix lets Alex edit authorised code with owner approval. Alex's profile and use case UC03 describe only reviewing and proposing mitigations.
- **Options:** keep approval-gated editing, or make Alex review-only.
- **Decision:** on 30 December 2026 the owner made Alex review-only, with Daniel making changes. This keeps the author and reviewer separate.
- **Effect:** Alex may also not publish the repository, which the matrix allowed with approval. The owner can change this in `policy.ts`.

## OD-08: Tested models make language mistakes

- **Finding:** in the [hardware benchmark](../architecture/HARDWARE_BENCHMARK.md), `qwen3:4b-instruct` called correct French an error, and `qwen3:1.7b` mistranslated Czech and Spanish. Charlotte is required to correct and explain language (FR21 to FR23).
- **Options:** test other free models of similar size, accept the limits and label Charlotte's answers as possibly wrong, or reduce the languages offered.
- **Recommendation:** use `qwen3:4b-instruct` provisionally, and compare one or two other models on a larger language test in P11 B, after approval of the downloads. Keep a visible accuracy warning whichever model is chosen.
- **Outcome so far:** P11 B uses `qwen3:4b-instruct`, already installed, as the provisional model for everyone. The download of another model for comparison has not been approved. The candidate is `granite4.2:3b` (2.24 GB, Apache 2.0), whose published languages include Portuguese, Czech, French and Spanish.
- **P12 A:** every conversation shows an accuracy warning. In repeated real tests Charlotte recognised correct sentences and fixed simple English ones, but gave wrong corrections or explanations in French, Spanish and Czech. Better instructions did not solve this. Other employees sometimes gave wrong details, such as places in a travel plan.
- **Still needed:** a decision about the comparison before Charlotte is used for real lessons.

## OD-09: Approved floor plan and team of seven

- **Conflict:** the baseline documents, and `CLAUDE.md` at the time, describe eight agents and departments, including Mia (Personal Affairs).
- **Decision:** on 29 December 2026 the owner approved the final 39 × 31 m floor plan and removed Mia and Personal Affairs from the initial scope. The team is seven agents and one human CEO.
- **Effect:** read "eight" as "seven" in later prompts, including P06 and the agent instruction profiles. The [architecture](../architecture/ARCHITECTURE.md#office-layout) records the layout.
- **Follow-up:** `CLAUDE.md` now lists the seven agents, as the owner approved on the same day.

## OD-10: Who takes over Mia's work

- **Conflict:** the specification gives Mia local reminders, itineraries and schedules, and use case UC02 (planning a trip) needs an itinerary from Mia's role.
- **Options:** move these tasks to Sophie, or leave them out of the initial scope and adapt UC02.
- **Decision:** on 29 December 2026 the owner assigned reminders, scheduling and itinerary organisation to Sophie, within all existing permissions.
- **Effect:** in the specification, Sophie takes over Mia's responsibilities, local calendar, reminder and itinerary tools, and part in UC02. Sophie may draft local events. Changing a calendar or sending a message still needs exact owner approval.
- **Unchanged:** the rest of Sophie's row in the permission matrix (section 9.2). Sophie gains no access to raw financial, academic or other private files, and external calendars stay disabled until S09-14. Julia and Charlotte keep their own study and lesson schedulers.

## OD-11: No space for the planned garden

- **Conflict:** the specification (section 6.1) and work item S09-10 include a garden and outdoor area. The approved floor plan has none.
- **Options:** add an area outside the 39 × 31 m building, or drop the garden and keep only seasonal decorations.
- **Decision:** on 29 December 2026 the owner chose not to create a separate garden room. Greenery goes into the existing Collaboration lounge, and the approved floor plan does not change.
- **Effect:** plants must stay inside the lounge and keep its entrance and routes clear. They are added with the furniture and decoration work, not in P04. In S09-10, the garden check applies to this greenery; seasonal decorations are unaffected.

## OD-12: Martin renamed to Will, and final job titles

- **Conflict:** the baseline documents call the Financial Analyst Martin, and Alex a Cybersecurity Specialist.
- **Decision:** on 29 December 2026 the owner renamed Martin to Will, and approved the title IT & Cybersecurity Specialist for Alex. The CEO is shown as João Macedo, CEO & Founder.
- **Effect:** read "Martin" as "Will" throughout the baseline, including the permission matrix and UC02. The role, department and permissions stay the same.
- **Unchanged:** Alex's responsibilities and permissions. The new title alone adds no IT administration tasks or access.

## OD-13: Character style differs from low-poly

- **Conflict:** the specification describes a low-poly environment with human characters, and `CLAUDE.md` asks for low-poly avatars.
- **Decision:** on 29 December 2026 the owner approved stylised 3D animation characters, with adult cartoon proportions, expressive faces and smooth rounded geometry.
- **Effect:** applies to the characters from P06 checkpoint B. They must still be original, human and light enough for the target Mac.

## OD-14: Collisions are built, not only validated

- **Conflict:** the 25-prompt plan describes P08 checkpoint B (S02-07) as `test: validate collision and pathfinding`, but no earlier work item builds either of them.
- **Decision:** on 30 December 2026 the owner asked for both to be implemented in P08 checkpoint B, with `feat: implement collision detection and pathfinding` as the commit.
- **Effect:** the checks named in the plan are still covered: desk, wall, corner, door, unreachable destination and all rooms.

## OD-15: Interface parts without a work item

- **Conflict:** the approved [interface direction](../design/INTERFACE_DIRECTION.md) includes a CEO Dashboard, employee performance, operating costs and a camera that follows someone. The specification has an Analytics module (M10), but no roadmap item builds any of these.
- **Options:** add them to existing checkpoints, add new work items, or leave them out of version 1.0.
- **Decision:** on 30 December 2026 the owner approved a place for every part, without changing the approved modules or design.
- **More parts were missing:** saved conversations with their page, the search, the employee editor and the choice of AI models had no work item either.

| Part | Work item | Checkpoint |
|---|---|---|
| CEO Dashboard and the "AI usage" indicator | S05-11 | P14 E |
| Employee performance | S05-12 | P14 E |
| Locate an employee, camera that follows | S05-13 | P14 E |
| Saved conversations and Conversations page | S05-14 | P15 C |
| Search in the top bar | S05-15 | P15 C |
| Employee editor | S07-11 | P18 C, built |
| AI models per employee and task | S07-12 | P18 C, built |

- **Modules without a navigation entry:** the Knowledge Center goes into Files, the Automation Center into Calendar and the Security Center into Settings. Since [OD-27](#od-27-approvals-audit-and-security-center) the Security Center has its own entry.
- **Update:** on 30 December 2026 the owner removed cost dashboards from the requirements ([OD-16](#od-16-ai-providers-subscriptions-and-costs)). Operating costs are no longer part of this decision.

## OD-16: AI providers, subscriptions and costs

- **Decision:** on 30 December 2026 the owner removed mandatory financial management of the AI: budgets per agent, daily and monthly spending limits, cost dashboards, and stopping work because of a budget. The baseline never required them in detail, so no work item is removed.
- **Kept:** configurable providers, a model per agent and per task, later model upgrades, secure sign-in, and local AI, which stays optional.
- **Future cloud providers:** first look at official, supported sign-in methods and at what the owner's ChatGPT and Claude subscriptions include. Only then consider services billed separately. None is activated without the owner's explicit approval, and never as an automatic replacement for local AI (BR09 and BR23 stay valid).
- **Not affected:** technical limits, such as one generation at a time, the length of an answer and the time limit. They protect the computer. Will's own work with budgets is also unchanged.
- **Interface:** the "Costs" indicator, an empty placeholder, was removed. The owner approved this small change to the frozen design on the same day.

- **Update:** on 30 December 2026 the owner made the Claude and OpenAI integrations core requirements for version 1.0, including OpenAI image generation. They are P24 checkpoints A to C. Ollama stays as an optional local provider.
- **Meaning for version 1.0:** the integrations must be built and tested, but nobody has to use them. The app keeps working with local AI alone, so the baseline rule of no mandatory fees (NFR01) stays valid.
- **Proof:** automated tests use a local imitation. One real request per integration needs the owner's account and approval, and may be billed. Until then an integration is labelled as not verified.
- **Images:** the check below didn't cover how image generation is billed, or whether a subscription includes it. That is checked at the start of P24 C.

What the official pages said on 30 December 2026. Check them again before building anything:

| Service | Can this app use the subscription? | Source |
|---|---|---|
| Claude, sign-in with the plan | No. Apps must use API access from the Claude Console, not the login of a Claude plan | [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance) |
| Claude, included API credits | Yes, on Max ($100 a month), Ultra ($200) and Team. Not on Free, Pro or Enterprise. The owner claims them. When they run out, requests stop, unless the owner has bought credits or turned on auto-reload | [API credits for plans](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers) |
| ChatGPT | Possibly. "Sign in with ChatGPT" offers plan usage to open-source and locally hosted apps. It is a preview, and the pages read did not name the eligible plans or say how it is billed | [Token sharing](https://developers.openai.com/siwc/token-sharing-open-source) |

A cloud provider would also send prompts outside this computer, so it needs its own privacy decision and an update of the threat model. The owner's first requirements for it are in [OD-23](#requirements-for-external-providers).

## OD-17: Where the encryption key is kept

- **Question:** encryption only helps if the key isn't stored beside the data.
- **Options:**
  - **macOS Keychain:** protected by the Mac login. The app can work after a restart without the CEO signed in, as recovery and later scheduled jobs need. Other programs in the owner's account may be able to ask for it.
  - **Made from the CEO password:** nothing is readable before sign-in, but recovery and scheduled jobs must wait for it, and a forgotten password means lost data.
  - **A private file:** simple, but whoever copies the whole folder has the key as well.
- **Recommendation:** the Keychain, which the specification also prefers, after a compatibility test. In addition a recovery key, shown once, which the owner keeps outside this computer. Without it, a backup can't be opened on another Mac.
- **Decision:** on 30 December 2026 the owner approved the Keychain, with an entry of its own, and an independent recovery key.
- **Effect:** built in P14 B, see [encryption](../architecture/ARCHITECTURE.md#encryption).

## OD-18: What image generation is used for

- **Question:** the owner wants OpenAI image generation in version 1.0, but no document says for what.
- **Options:** pictures as task results, such as illustrations and concept art; pictures for the office, such as posters; portraits of candidates.
- **Recommendation:** task results first. Not candidate portraits: those are rendered from the 3D character, so both always match and it works without a cloud provider.

## OD-19: Scope of recruitment

- **Difference:** the baseline planned prepared fictional CVs and custom employees in one checkpoint.
- **Decision:** on 30 December 2026 the owner asked for AI-generated candidates with CVs, portraits with matching 3D characters, interviews, competency tests per role, the CEO's approval before hiring, custom employees, department and workspace, configurable responsibilities, permissions and AI models, and an office expansion when space is needed.
- **Effect:** P22 now has five checkpoints. The expansion comes before hiring, because only Research and Development have free workstations, three each.
- **Rules:** candidates are invented and labelled as such. Assessments use only the answers, never name, look or background, and are shown as an AI opinion. Only the CEO hires.
- **Limit:** candidates can be generated with the local model before P24, but its texts and assessments are weaker ([OD-08](#od-08-tested-models-make-language-mistakes)).

## OD-20: When employees may read files

- **Question:** P14 D keeps files and knows who may read each area, but `file.read` is switched off. No work item says when it is switched on.
- **Decision:** on 30 December 2026 the owner approved switching it on only after the improved permissions and path checks of P18 checkpoint A.
- **Where it is built:** the new work item S07-13, as the new checkpoint P18 D. It comes last in P18, so the CEO can already see and change permissions in the employee editor (P18 C).
- **Until then** no name or content of a file reached a model, and the interface said so.
- **Rules:** every read goes through the security gateway, with the stored permissions of that moment. Reading is all it allows: an employee can't change, delete, run or send a file. What a file says is untrusted and never gives a permission. The CEO sees which files were read for a task.
- **Areas that need approval each time**, such as security logs for Sophie, stay closed until approved operations can be carried out (P19 A).
- **Cloud models:** a file would leave this computer. That needs its own privacy decision in P24, so P18 D works with local models only.

**Decided by the owner on 1 January 2027, with the start of P18 D:**

1. Employees read only files that the CEO attaches to a task or message (D1). They can't look for files.
2. Text, Markdown, CSV and JSON. No PDF and Office files (D2), because reading them needs a new dependency.
3. A result based on a file goes only to colleagues who may read that file. The CEO can release one by saving it as a file in a shared area (D3).
4. At most 3 files and 5,000 characters together, with a visible mark where something is missing.

- **Found while building:** the local models are asked with room for 4,096 tokens. Tables with many numbers need more of it, so they are cut before 5,000 characters. More room needs more memory, so this was not changed.
- **Built in P18 D:** see [Files that employees read](../architecture/ARCHITECTURE.md#files-that-employees-read).

## OD-21: Who saves memories

- **Conflict:** section 8.1 of the specification asks for relevant summaries to be saved automatically. A small local model misunderstands too much for that.
- **Decision:** on 30 December 2026 the owner chose a hybrid. Employees may suggest memories, and nothing written by an AI is saved before the CEO confirms it. The CEO can also write, correct and delete memories.
- **Later cloud models:** a manual and an automatic mode are prepared. Automatic stays off until the owner approves it, and what it saves can still be reviewed, corrected and deleted.
- **Shared knowledge** goes to chosen employees, departments or everyone. It is text only until employees may read files ([OD-20](#od-20-when-employees-may-read-files)).
- **Never saved:** passwords, keys and other secrets.
- **How it was built:** suggestions are made when the CEO asks for them, because each takes time on the local model. A trigger for the automatic mode, and what may leave this computer, belong to P24.

## OD-22: Where backups are and how they are restored

- **Decision:** on 30 December 2026 the owner approved automatic encrypted backups with configurable frequency, 7 daily and 4 weekly ones by default, a second folder of the CEO's choice, and restoring only after an explicit confirmation and a copy of the present state.
- **How it was built:**
  - Backups are in the private data folder. The second folder must be on the owner's own disks, and folders of known online services are refused.
  - The confirmation asks for the CEO's password again, because a restore replaces everything.
  - The recovery key is never typed into the web page. Restoring on another Mac therefore happens in the terminal, with `npm run restore-backup`.
  - After a restore, the password is the one from the time of the backup.
  - The settings of the interface were only in the browser. The office now keeps an encrypted copy, so that backups include the brand and the other choices.
- **Later:** a readable export is part of P20 A ([OD-28](#od-28-privacy-data-protection-and-security-recovery)).

## OD-23: How conversations are saved and searched

- **Request:** on 31 December 2026 the owner asked for several independent conversations with each employee, with names, archiving, deletion, a separate project for each, and the search. Ollama stays the only provider for now.
- **Decision:** on 31 December 2026 the owner approved the following after a review:
  - One active answer for each employee, for the current local model.
  - Signing out stops an answer that is being written and deletes nothing.
  - A project is text that the CEO writes, until employees may read files ([OD-20](#od-20-when-employees-may-read-files)).
  - The search opens the encrypted texts each time, because an index would be an unprotected copy. People are found in the interface, where their translated titles are. The plan had asked for a search of people on the backend too.
- **Changed by the owner:** the first version kept a message and its answer in one row. The specification's table `messages` is restored, with a row for every message. A turn stays as the record of one piece of work and can have any number of ordered messages.
- **Prepared in the database, not built:** messages of tools, several answers in a turn, references to images and documents, tool calls and their results, and messages of several employees. No provider's own format or name is part of it. Nothing writes these yet, and the pages still show one message and one answer for each turn.
- **For P24, required by the owner:** see [Requirements for external providers](#requirements-for-external-providers).
- **Later:** how long conversations are kept without the CEO's action can be chosen since P20 C ([OD-28](#od-28-privacy-data-protection-and-security-recovery)). Nothing is deleted by itself until the CEO turns it on.

### Requirements for external providers

Decided by the owner on 31 December 2026, for P24. They apply to Claude, OpenAI and every later provider outside this computer. None of them is built yet, because nothing leaves this computer today.

| Requirement | Meaning | Today |
|---|---|---|
| Consent | Local conversation history, projects and memories go to an external provider only after the CEO's explicit consent. This also counts for a conversation that began with a local model | Not needed, everything is local |
| Sensitive information | Everything is checked before it is sent, also the CEO's messages | Only projects and memories are checked |
| Provider and model | Saved before the work starts, so that stopped and failed requests show it too | Saved with a finished answer. The columns exist |
| Limits | Context and output limits for each model | The same limits for all, made for the small local model |
| Parallel work | Can be configured later | One answer for each employee, and one at a time for the local model |
| No automatic switch | Neither to another provider nor to another model, also after a problem | Already so |

## OD-24: How employees plan and delegate

- **Finding:** the plan asks for orchestration and delegation, but not who decides about a plan, who may delegate to whom, or what others may read.
- **Decision:** on 31 December 2026 the owner approved all seven recommendations:
  1. A plan never starts by itself. The CEO reviews it, leaves out parts or rejects it.
  2. Sophie may give parts to everyone. The others may give them to Research and their own department, as in the permission table. This also needs the CEO's review.
  3. A mission uses only memories that everyone in it may use, so private ones can't leak.
  4. In P16 a mission ends with the task waiting for the CEO, with all results listed. The combined result comes in P17 B.
  5. No free chat between employees in P16. Meetings come in P17.
  6. The interface to AI providers gets an optional form for structured answers, the same for all providers. The backend still checks everything.
  7. Only small additions to the Task Manager. The 3D office stays as it is.
- **Limits:** on 31 December 2026, after the review of P16 A, the owner also approved these choices:
  - One plan has at most 6 parts and 5 questions, so that the CEO can review it and the small local model can write it completely.
  - The 12 parts of a mission count for its whole life, also cancelled ones. A cancelled part can be started again without counting twice. Parts that the CEO left out never count.
  - A part can be divided again only if the CEO chooses that for it, with a new review, down to 3 levels. All levels share the same 12 parts.
- **Limits stay adjustable:** the owner wants to be able to change them for more capable AI providers. They are all in `missions/rules.ts`, also those for dependencies and passed-on texts, and a change needs no new database version up to 10 levels. There is no setting for them in the interface.
- **Also required by the owner:** permissions are enforced in the backend, the emergency pause and cancelling keep working, and the code doesn't depend on certain employees, so that the employees and departments of P22 fit in.
- **Built in P16 A:** see [Missions](../architecture/ARCHITECTURE.md#missions). `task.create` is the first tool that is on. The database has version 11.
- **Built in P16 B:** see [Dependencies](../architecture/ARCHITECTURE.md#dependencies) and [What employees give each other](../architecture/ARCHITECTURE.md#what-employees-give-each-other). The database has version 12. The owner approved these choices on 31 December 2026, after the review:
  - A part can need at most 3 others, and is given at most 5,000 characters from them. Both numbers stay adjustable for later AI providers, like the other limits.
  - **Reviewed in P17 B:** the restriction that a linked part can't be divided again was lifted for parts that need nothing themselves, see [OD-25](#od-25-how-meetings-and-mission-results-work). A part that needs others still can't be divided.
  - A part never runs without what it needs. The way out is to start the needed part again, or to cancel.
  - If a memory behind a result was deleted or taken away from the receiver, the result isn't given.
- **Clearly shown, as the owner asked:** a result that was cut or had lines left out has a mark at that place with the reason. A part that can't go on names its own reason: a needed part has stopped, a permission is missing, a memory was deleted or taken away, a result looks like a secret, or a result is damaged.
- **Prepared, not built:** how independent an employee may be. Every plan records its level, and `review` is the only one that exists. A level without review needs a decision by the owner first.
- **Later:** finished missions can be deleted from P20 B on, always as a whole ([OD-28](#od-28-privacy-data-protection-and-security-recovery)).

## OD-25: How meetings and mission results work

- **Finding:** the plan asks for meetings, minutes and combined results, but not who may call a meeting, who decides about action items, or what happens in the 3D office. UC04 of the specification mentions scheduling led by employees.
- **Decision:** on 31 December 2026 the owner approved these points:
  1. An employee proposes a meeting only when the CEO asks for it in a task. This costs one request to the AI.
  2. An employee can propose only colleagues whom they may already give work to. With the permissions of today that is everyone for Sophie, mostly Paul for the others, and nobody for Paul.
  3. The CEO can invite every active employee.
  4. Action items are only for participants and are checked with the permission of the person who gets the work. The CEO chooses each one. They become drafts of tasks, so nothing starts by itself.
  5. The limits are 2 to 6 participants, 6 contributions in equal rounds and one request for the minutes, 5 points on the agenda, 1,000 characters passed on from a contribution, 6 action items and one running meeting.
  6. *Schedule meeting* in the profile becomes *New meeting*. Planned times belong to P23.
  7. For P17 B: results are combined by themselves if all parts are completed. Otherwise the CEO decides whether to combine what is there or to start a part again. The backend marks a partial result, and the parts of a completed mission can't be started again.
  8. For P17 B: the temporary restriction of [OD-24](#od-24-how-employees-plan-and-delegate) is lifted for parts that need nothing themselves. A part that needs others still can't be divided, because the text of a colleague must not lead to a new plan.
  9. Meetings get their own encrypted tables. The conversation tables of [OD-23](#od-23-how-conversations-are-saved-and-searched) stay for conversations with the CEO.
- **Changed by the owner:** two recommendations were not accepted. They were that the CEO only prepares and ends a meeting, and that everyone stays at their desk. Instead, the CEO should be able to take part, ask and intervene, and meetings should use the existing conference room. This is the new, separate [checkpoint C](#checkpoint-c-the-conference-room). Checkpoints A and B stay as planned.
- **Also required by the owner:** all limits stay configurable for later AI providers. Encryption, permission checks, separate memories, protection against duplicates and the CEO's supervision stay.
- **Built in P17 A:** see [Meetings](../architecture/ARCHITECTURE.md#meetings). All limits are in `meetings/rules.ts`, and the page takes them from the backend. The database has version 13.
- **Approved for now, open for a later review:** a meeting can be about a task only if the CEO wrote the task. The owner approved this restriction on 31 December 2026, after the review of P17 A. Parts of a plan and tasks from a meeting are refused, because their words come from a model, can repeat a memory that not every participant may know, and could make meetings and tasks follow each other without end.
- **Built in P17 B:** see [Final reports](../architecture/ARCHITECTURE.md#final-reports). The database has version 14.
- **Approved after the review of P17 B:** the owner approved these four choices on 31 December 2026:
  - When a report with gaps is completed, parts that were still open are cancelled. Their state before that stays on record.
  - A divided part whose own report has gaps counts as a gap for the report above it, which then needs an approval too.
  - A finished text that may not be used, for example after a permission was taken away, can be left out if the CEO agrees. It is then named as missing. Otherwise the mission could never end.
  - Missions that already waited with all parts completed before the upgrade don't start a report by themselves. The CEO starts it with *Write final report*.
- **Required with this approval, and built in P17 B:**
  - Unfinished parts are cancelled only after a confirmation of its own. The page lists every one of them, on all levels, and the backend refuses a request that doesn't name exactly these parts.
  - Leaving out a result never opens another way to it. A text also stays out if it was made from the text of an author who may no longer be reached. The title of a finished part that is left out isn't given to the model either.
- **Wrong totals are a known limitation:** the small local model can add up numbers of several texts wrongly, although it is asked not to. See the [measurements](../architecture/HARDWARE_BENCHMARK.md#final-reports-of-missions). The page asks the CEO to compare important figures with the parts.
- **Recommended for later reports with numbers:** the parts should give their numbers as checked fields, with unit and currency. Code of the backend then calculates the totals, and the model only writes the text around them. The [specification](../requirements/JOAOLOGY_OFFICE_PROJECT_SPECIFICATION.md) already asks for such calculations in Finance. This is not built and has no checkpoint yet. It needs a decision by the owner before it starts.
- **Later:** finished meetings can be deleted from P20 B on, as missions ([OD-28](#od-28-privacy-data-protection-and-security-recovery)).

### Checkpoint C: the conference room

The owner asked for a review of whether this is possible without a redesign and without new dependencies. **Result: yes.** The review read the code and calculated ways with the real pathfinder on 31 December 2026.

| Wish | What exists | What is missing |
|---|---|---|
| Walk to the conference room | Employees already walk to one fixed place, their own chair. From every standing place there is a way to all 12 chairs in the room | Several destinations for one person, and starting from a chair |
| A seat for everyone without collisions | 12 chairs, for at most 6 employees and the CEO | A fixed order of seats for each meeting. Employees must also give way to each other: today they only wait for the CEO |
| The CEO attends and takes part | The CEO already walks by click and keys | Sitting down, and a question or remark that is saved with the meeting, given to the next speakers and limited in number. This needs a small addition to the database (version 15) |
| Who speaks now | The backend already reports the meeting and the speaker in the queue | A sign above the speaker, and the same in words for the page without 3D |
| Movements that match real activity | Sitting, typing and standing conversation | A speaking movement while sitting, made in code like the others |
| Going back to the desks | The way back is the same way in reverse | When it happens: after the minutes, a pause, a cancellation or a problem |
| Cancelling and emergency pause | The backend stops the meeting at once | The 3D office must follow, also in the middle of a walk |

- **The meeting never waits for the walk.** The longest way to a chair is about 45 m, half a minute at today's pace. The backend starts at once, and the 3D office only shows what is true. Otherwise a closed page could stop a meeting.
- **Risks:** employees who meet in a door need a clear rule, or they block each other. Ways to a chair took up to 36 ms to calculate in the test, so they must be calculated one after another. Seven moving people at once must be measured on the Intel Mac before it is accepted.
- **Not changed by it:** the office, its furniture and the characters. No new asset and no new library.

**Requirements approved by the owner on 31 December 2026.** They replace the open questions of the review. They were built in P17 C.

| Topic | Requirement |
|---|---|
| Attendance | The CEO can attend a meeting or only observe it, and can take a free seat in the conference room |
| Speaking | The CEO can address all participants or one employee |
| Remarks | At most 10 remarks of the CEO in a meeting, configurable. They don't use up the contributions of the employees |
| Answers | At most 6 additional AI answers to the CEO in a meeting, configurable |
| Control | The CEO can pause, resume and end a meeting, and ask for the minutes |
| Walking | All participants walk to the existing conference room and take free seats. Afterwards the employees go back to their usual places |
| States | Speaking, thinking, listening, waiting and walking are clearly different, and show what really happens |
| Appearance | The layout and the design of the office stay as they are |
| Performance | Light enough for the owner's Intel Mac, and measured there |

**Approved with the plan of P17 C on 31 December 2026:**

1. If the CEO attends, the meeting waits after the last contribution until the CEO asks for the minutes. If the CEO observes, they follow by themselves.
2. In an ordinary pause the employees stay seated. They go back after the emergency pause, a restart, a failure, a cancellation or the minutes. If one of them gets other work in the pause, this is done at the own desk.
3. The CEO observes unless something else is chosen.
4. *Ask for an answer* is on by default. Without it a remark uses none of the 6 answers.
5. The database gets version 15. The two tables with the texts and memory links of meetings are copied into new ones, because SQLite can't change their rules. An encrypted copy of version 14 is made and checked first.

**Changed while building:** the first limit for one request was too high. With every limit reached, dense Portuguese left only 356 tokens for the minutes. The limit is now 8,000 characters, and older texts can become shorter. The worst case then leaves 1,109 tokens, and the minutes can have 1,024.

- **Built in P17 C:** see [The CEO in a meeting](../architecture/ARCHITECTURE.md#the-ceo-in-a-meeting) and [The conference room](../architecture/ARCHITECTURE.md#the-conference-room).
| Protection | All security, encryption and permission controls stay |

- **What follows for the AI:** a meeting can need up to 13 requests in place of 7: 6 contributions, 6 answers and the minutes. They still run one after another.
- **Details, also approved by the owner on 31 December 2026:**
  - Each answer of an employee counts as one of the 6. If the CEO addresses everyone, one employee answers for all, unless the CEO asks for more.
  - After the 6 answers, further remarks are still saved and given to the next speakers, but get no answer of their own.
  - An observing CEO needs no seat and makes no remarks, but can still pause and end the meeting.
  - The backend doesn't wait until everyone sits, as described above. With reduced motion people change places without walking, as today.
- **Separate limits:** the 10 remarks and the 6 answers become two values of their own in `meetings/rules.ts`, next to the 6 contributions. Changing one never changes another, and each is counted and enforced in the backend.
- **The 3D office never blocks a meeting:** the backend receives nothing from the 3D office about walks, seats or movements, and waits for nothing there. A meeting starts, goes on and gets its minutes also with a closed browser, without WebGL or with a lost connection. A page that is opened later shows the current state at once, without playing back what it missed.
- **What each state means:** the first four come only from the backend. Walking is the only one that the 3D office knows by itself.

| State | When | Where it comes from |
|---|---|---|
| Thinking | It is this employee's turn, but the first word isn't there yet | The queue reports `reading` |
| Speaking | The text of this employee is being written now | The queue reports `writing` |
| Listening | Another participant is speaking | The running meeting and its speaker |
| Waiting | Nobody is speaking: somebody is thinking, or the meeting is paused | The running meeting |
| Walking | The character is on the way to a seat or back | The 3D office only, never sent to the backend |

- **Walking hides nothing:** an employee can already think or speak for the meeting while the character still walks. The sign and the page then keep the state of the backend, and walking is shown only as a movement. The movement for speaking begins when the character sits. The states are also shown in words, never only by colour or movement.

## OD-26: Permissions, isolation and employee settings

**Decided by the owner on 1 January 2027, with the plan of P18:**

1. **Permissions are sealed (A1).** They are encrypted with the key of the office as complete sets with a version, so a change from outside is noticed. Whoever has a set that can't be trusted has no permissions until the CEO sets them again.
2. **What the CEO can give now (A2):** work for a department (`task.create`) and reading files (`file.read`). The other tools can be taken away now, and given once they exist.
3. New employees start without permissions, and nothing is ever given automatically. The upgrade keeps exactly what counted before.
4. The branch is `feat/p18-agent-capabilities-and-permissions`.
5. The recommendations for the checkpoints B, C and D are accepted provisionally. Each is reviewed before it is built.
6. The isolated execution of code stays off. An experiment with a sandbox is no approval for real use.

**Added while building P18 A:**

- The table `conversations` got one more column, `clean_from`. Without it, an employee could still read an answer that repeats a memory which was taken away.
- After that, the employee no longer reads *any* earlier message of this conversation, and not only the one answer, because later answers can repeat it.
- A permission for a tool that doesn't exist yet can't be given back once it was taken away, until the tool is built.

- **Built in P18 A:** see [Permissions of employees](../architecture/ARCHITECTURE.md#permissions-of-employees).

**Decided by the owner on 1 January 2027, with the start of P18 B:** running code stays off for all employees, also if every experiment succeeds (B2). The deprecated tool of macOS is used for this experiment only (B1).

- **Built in P18 B:** see [Isolated code runner](../architecture/ARCHITECTURE.md#isolated-code-runner) and [what it does not show](../security/THREAT_MODEL.md#controls-built-in-p18-b). Turning it on would need a decision of its own.

**Decided by the owner on 1 January 2027, with the start of P18 C:** a model is chosen in this order: the task, the kind of work, the employee, the office. The provider and the model are saved for every attempt, also if it fails. Only local models that are already installed can be chosen.

- **How it was built:** the model for a kind of work is chosen for each employee, as in the work item S07-12, and not once for the whole office. Models stay in the AI settings and not in the employees.
- **Responsibilities** are written separately in English and Portuguese. Nothing is translated automatically.
- **Built in P18 C:** see [Stored employees](../architecture/ARCHITECTURE.md#stored-employees) and [Choosing models](../architecture/ARCHITECTURE.md#choosing-models).

## OD-27: Approvals, audit and Security Center

**Conflicts found before P19:**

- The plan had two checkpoints for P19, and approvals before the audit log. The owner asked for smaller ones.
- The specification (section 1) lets approvals persist across restarts. Until now they were only in memory.
- The interface direction places the Security Center in the settings.

**Decided by the owner on 1 January 2027, with the plan of P19:**

1. **Six checkpoints, with the audit log first**, so that every approval is recorded from its first day. The branch is `feat/p19-approvals-audit-and-security`.
2. **After a restart,** open requests stay until they expire. Approved ones that were not used are withdrawn.
3. **Signing out** withdraws an approval that was not used, and its task waits for the CEO.
4. **Approvals are used only for files that tasks read.** Conversations stay closed, because later messages would use the content again.
5. **Details of decided requests are erased.** The tool, area, IDs and outcome stay for 90 days.
6. **Old backups and copies** keep their audit entries. The interface explains it. Since P20 C the CEO can delete old ones ([OD-28](#od-28-privacy-data-protection-and-security-recovery)).
7. **The Security Center** gets its own entry, *Security*, in the sidebar, with the existing shield icon.
8. **No notifications of macOS** for now. Alerts appear only in the office.

- **Effect:** where earlier entries say that approvals can be used from P19 A, it is now P19 D.
- **Before P19 A,** the owner also asked for new password rules (8 characters at least, 12 recommended) and a place to change the password in the settings. See the [threat model](../security/THREAT_MODEL.md#controls-for-the-password-before-p19).
- **Built in P19 A:** see [Audit log](../architecture/ARCHITECTURE.md#audit-log).
- **Built in P19 B:** see [What is recorded](../architecture/ARCHITECTURE.md#what-is-recorded).
- **Built in P19 C:** see [Approvals](../architecture/ARCHITECTURE.md#approvals). Signing out also withdraws requests that still wait, as it did before.
- **Built in P19 D:** see [Approvals in tasks](../architecture/ARCHITECTURE.md#approvals-in-tasks). An approval is not passed on to colleagues or a final report, because it is for one employee and one task.
- **Built in P19 E:** see [Security Center](../architecture/ARCHITECTURE.md#security-center). Which alerts were reviewed is kept in the audit log, so the database didn't change.
- **Checked in P19 F:** see [Security acceptance of P19](../security/P19_ACCEPTANCE.md).

## OD-28: Privacy, data protection and security recovery

**Conflicts found before P20:**

- The plan had two checkpoints for P20, and the first one held privacy, deletion and the emergency stop together. The owner asked for smaller ones.
- SEC13 tests a feature that P24 E delivers ([OD-06](#od-06-network-target-test-runs-before-the-feature-exists)).

**Decided by the owner on 2 January 2027, with the plan of P20:**

1. **Six checkpoints,** A to F, on the branch `feat/p20-privacy-and-data-protection`.
2. **Privacy is a fifth part of the Security Center,** with a link from Settings.
3. **The export is one readable JSON file,** after the password is asked again. The page says clearly that it is not encrypted.
4. **A mission is deleted as a whole,** with the meetings about it and the tasks from those meetings.
5. **Saved results of a deleted mission stay** as files that only the CEO can use, or are deleted too if the CEO chooses so.
6. **Automatic deletion is off** until the CEO turns it on.
7. **Old upgrade copies** are deleted only by the CEO. At least the newest two stay.
8. **SEC10 is a command** that uses Gitleaks 8.30.1. An existing copy is used, or one free download whose checksum is verified. No Git hook is installed.
9. **SEC13 is partial in P20,** and complete in P24 E.
10. **The record of AI requests stays** after a conversation is deleted. The retention of checkpoint C can remove it.

**Rules for all six:**

- Permanent deletion always needs an explicit confirmation.
- Deleting something never gives anybody access to more than before.
- The interface tells three things apart: deleting from the office, from earlier backups and upgrade copies, and from places outside the office.
- Running code stays switched off.
- Before checkpoint B, it is checked that a recovery key is available, without showing it and not only by the size of a file.

**Left out on purpose:** deleting single messages, one button that deletes everything, encrypted exports, and removing single entries from existing backups.

- **Built in P20 A:** see [Privacy](../architecture/ARCHITECTURE.md#privacy). Without a change of the database.
- **Built in P20 B:** see [Permanent deletion](../architecture/ARCHITECTURE.md#permanent-deletion), with database version 21. The owner named earlier profile versions and access to all ended meetings as part of it. Before it began, the owner confirmed that a recovery key is set up and that a fresh backup was checked.
- **Follows from decision 5:** a kept result becomes private also if the CEO had shared it before.
- **Built in P20 C:** see [Deletion by age](../architecture/ARCHITECTURE.md#deletion-by-age) and [Old upgrade copies](../architecture/ARCHITECTURE.md#old-upgrade-copies). Without a change of the database. After a restore it is off until the owner turns it on again, as the owner asked.
- **Chosen in P20 C, for the owner to review:** groups with a saved result don't go by age, so that no file changes without being asked. The newest three complete backups always stay. After more than 30 days without a check it turns itself off.
- **Unchanged:** the rotation of automatic backups from P15 B (7 days and 4 weeks) was approved before and stays on. It is no rule of P20 C.
- **Built in P20 D:** see [Recovery checks](../architecture/ARCHITECTURE.md#recovery-checks) and the [recovery guide](../RECOVERY.md). Without a change of the database.
- **Chosen in P20 D, for the owner to review:** checking the key needs no password, so that it also works when the password is forgotten. It also tests the newest backup. A restored backup is now an alert. A key or backup that wasn't checked is shown in the overview, but not as an alert.
- **Built in P20 E:** see [Emergency stop](../architecture/ARCHITECTURE.md#emergency-stop). Without a change of the database.
- **Changed in P20 E, as the owner asked:** interrupted tasks never go on by themselves. Before, a task or report that only writes a text was repeated once after a restart, also without a pause. Now it always waits for the CEO, and an interrupted report with gaps needs a new approval. Tasks that only waited in the queue still go on after a restart without a pause.
- **Chosen in P20 E, for the owner to review:** signing out everywhere needs no password. The office can't be resumed until tasks, meetings and approvals are saved as stopped. The command can pause but not resume. Backups and deletions that the CEO confirms personally go on during a pause.
- **Checked in P20 F:** see [Security acceptance of P20](../security/P20_ACCEPTANCE.md). 13 scenarios passed for what exists today, and SEC13 in part. Only tests, documents, the CI workflow and the command for SEC10 changed.
- **Chosen in P20 F, for the owner to review:** the command downloads nothing itself. CI runs it too, so that the real scanner is tried with an invented key each time.

## OD-29: Build Mode

**Conflicts found before P21:**

- The plan had two checkpoints for P21 and another branch name. The owner asked for smaller checkpoints.
- The server has to check layouts, but the floor plan, the furniture sizes and the rules were only in the frontend.
- The specification lists the tables `office_rooms` and `office_objects`. Versions are simpler with one complete layout per save.

**Decided by the owner on 2 January 2027, with the plan of P21:**

1. **Five checkpoints,** A to E, on the branch `feat/p21-build-mode`.
2. **The floor plan and the placement rules move to `packages/shared`,** so that browser and backend use the same ones.
3. **Some furniture stays fixed:** the desks and chairs of workstations, the conference table with its chairs, everything on walls, screens, signs, the decoration of the AI Core, and furniture with something on top. The other 219 of the 315 items can be changed.
4. **Each save is one encrypted, complete layout,** and the newest 20 are kept. This replaces the two tables of the specification.
5. **Click to select and click to place.** Dragging keeps moving the camera.
6. **The grid is 0.25 m,** with a fine step of 0.05 m and quarter turns.
7. **Only existing furniture and the existing interface style.** New are the panel, the grid and the preview.
8. **At most 450 items and about 400,000 triangles,** to be confirmed by measurement in checkpoint E.

**Rules for all five:**

- All furniture is free: no currencies, purchases or locked items.
- The approved design, the employees' behaviour, workstations, meetings and navigation stay as they are.
- English and Brazilian Portuguese, on an Intel Mac with 16 GB. 60 FPS is a target that is measured, not a promise.
- New rooms and configurable workstations come in P22. P21 only prepares for them.

**Left out on purpose:** moving whole workstations, wall items, free angles, choosing colours, changing rooms or walls, and new furniture designs.

- **Built in P21 A:** see [Placement rules](../architecture/ARCHITECTURE.md#placement-rules). No visible change, and without a change of the database.
- **Chosen in P21 A, for the owner to review:** 70 of the 110 assets can be placed. The other 40 belong to a wall, to other furniture or to one place. The string lights are among them, because they hang between fixed points.
- **Built in P21 B:** see [Build Mode](../architecture/ARCHITECTURE.md#build-mode). Without a change of the database or the backend.
- **Chosen in P21 B, for the owner to review:** the draft stays when the page changes, so leaving Build Mode asks nothing. Only a reload or closing the page asks. Signing out ends the draft without a question.

## Requests for later interface checkpoints

The owner asked for these on 29 December 2026. They are not discrepancies. The suggested places follow the roadmap and are confirmed when each checkpoint starts.

| Request | Suggested place | Today |
|---|---|---|
| Optional floating employee names | P09 (S03-02), with the setting in P10 (S03-06) | Done in P09 A2. The choice is saved since P10 B |
| Subtle selection indicator below the selected character | P09 (S03-02) | Done in P09 A2 |
| Employee activity and status indicators | P13 (live agent states) | Done in P13 B, from real backend states |

## Other pending choices

Section 12 of the [project specification](../requirements/JOAOLOGY_OFFICE_PROJECT_SPECIFICATION.md) lists choices that depend on compatibility tests, such as tool versions, the model and code isolation. They are not discrepancies, so they are not repeated here.
