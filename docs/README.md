# Documentation

Only the development workspace, the application frame with its navigation, a 3D preview of the furnished office with its characters and a CEO who can be moved by keyboard or mouse, the team's profile data, the CEO's sign-in, and a permission gateway without tools have been implemented. Unless stated otherwise, these documents describe intended behaviour.

## Approved baseline

Unmodified copies of the approved planning documents. Internal setup and assistant prompt files are kept outside this repository, although these documents may mention them.

| Document | Purpose |
|---|---|
| [Project specification](requirements/JOAOLOGY_OFFICE_PROJECT_SPECIFICATION.md) | Requirements, business rules, permissions, data design and test scenarios |
| [Development roadmap](roadmap/JOAOLOGY_OFFICE_DEVELOPMENT_ROADMAP.md) | 112 work items, milestones and gates |
| [25-prompt plan](roadmap/JOAOLOGY_OFFICE_25_PROMPTS.md) | Active delivery plan with 77 checkpoints |

## Derived documents

| Document | Purpose |
|---|---|
| [Architecture](architecture/ARCHITECTURE.md) | Components, trust boundaries and delivery mapping |
| [Interface direction](design/INTERFACE_DIRECTION.md) | Approved look and layout of the interface, and when each part is due |
| [Hardware benchmark](architecture/HARDWARE_BENCHMARK.md) | Measured local AI and 3D performance on the target Mac |
| [Asset origins and licences](ASSETS.md) | Where every visual asset comes from |
| [Recovery guide](RECOVERY.md) | What to do about a forgotten password, a damaged database, a failed upgrade, lost keys or a new Mac |
| [Threat model](security/THREAT_MODEL.md) | Risks, planned controls, tests and residual risk |
| [Security acceptance of P19](security/P19_ACCEPTANCE.md) | What was checked for approvals, audit log and Security Center |
| [Security acceptance of P20](security/P20_ACCEPTANCE.md) | All fourteen security scenarios: passed, partly checked and deferred |
| [Repository boundaries](security/REPOSITORY_BOUNDARIES.md) | What may be public and where private data belongs |
| [Open decisions](roadmap/OPEN_DECISIONS.md) | Discrepancies and findings, with the owner's decisions |

## Precedence

The specification is authoritative for requirements, and the 25-prompt plan for delivery order. If a derived document disagrees with either, the approved document wins and the difference should be reported to the owner. Discrepancies are recorded in Open decisions rather than edited into the baseline. Decisions marked Resolved there replace the baseline text they name.
