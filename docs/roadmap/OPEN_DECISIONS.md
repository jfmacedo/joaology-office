# Open decisions

Discrepancies found in the approved planning documents, and findings that affect them. **Recommendations are proposals, not approved changes.** The owner decides, and the outcome is recorded here before the listed checkpoint starts.

| ID | Topic | Decide before | Status |
|---|---|---|---|
| OD-01 | Storage is delivered after features that need it | P11 checkpoint A | Open |
| OD-02 | Encryption is delivered after document import and memory | P14 checkpoint C | Open |
| OD-03 | Which agents may use public research | P11 checkpoint A | Open |
| OD-04 | Location of project documents | P01 checkpoint B | Resolved |
| OD-05 | Secret scanning has no work item | P02 checkpoint C | Resolved |
| OD-06 | Network target test runs before the feature exists | P20 checkpoint B | Open |
| OD-07 | Whether Alex may edit code | P11 checkpoint A | Open |
| OD-08 | Tested models make language mistakes | P11 checkpoint B | Open |

## OD-01: Storage is delivered after features that need it

- **Conflict:** login and sessions (P11), the queue (P12) and basic approvals (P13) come before SQLite (P14, S05-01). The specification requires a persistent queue and defines stored users, sessions and approvals.
- **Options:** move the minimal SQLite and migration setup (S05-01) to the start of P11, or use temporary storage in P11 to P13 and replace it in P14.
- **Recommendation:** move S05-01 to the start of P11. This avoids writing security-sensitive storage twice.

## OD-02: Encryption is delivered after document import and memory

- **Conflict:** document import (P14 C) and agent memory (P15 A) come before protection of sensitive fields (P15 B, S05-08). The roadmap requires that protection before real sensitive input is accepted.
- **Options:** keep the order and allow only synthetic data until P15 B is verified, or move S05-08 before P14 C.
- **Recommendation:** keep the order, and state the synthetic-only restriction in the interface and documentation until P15 B is verified.

## OD-03: Which agents may use public research

- **Conflict:** the permission matrix (section 9.2) allows restricted public research for all eight agents. The agent profiles (section 2.1) list web retrieval only for Paul.
- **Options:** grant it to Paul only, or to all eight.
- **Recommendation:** Paul only, with other agents requesting research through tasks. This follows least privilege. The feature itself arrives in P24 and stays disabled until then.

## OD-04: Location of project documents

- **Conflict:** the setup guide's example stages the documents from the repository root, while the specification defines a `docs/` directory.
- **Decision:** the owner chose `docs/` when requesting P01 checkpoint B on 29 December 2026.

## OD-05: Secret scanning has no work item

- **Conflict:** the threat model and test SEC10 require staged changes to be scanned for secrets, but no roadmap item introduces a scanner. SEC10 is first run in P20.
- **Options:** add a free scanner with the CI workflow in P02 C, or add it in P20.
- **Decision:** on 29 December 2026 the owner approved adding a free scanner to the CI workflow in P02 C. Gitleaks (MIT) scans the full Git history.
- **Still to do:** CI scans only what has been pushed. Scanning staged changes before a commit, as SEC10 describes, still has to be delivered by P20 B.

## OD-06: Network target test runs before the feature exists

- **Conflict:** P20 B runs SEC01 to SEC14, but the network access tested by SEC13 is not delivered until P24 B.
- **Options:** in P20 verify only that network access is unavailable and run the full SEC13 in P24 B, or build the destination validator early.
- **Recommendation:** the first option, with SEC13 reported as partial in P20.

## OD-07: Whether Alex may edit code

- **Conflict:** the permission matrix lets Alex edit authorised code with owner approval. Alex's profile and use case UC03 describe only reviewing and proposing mitigations.
- **Options:** keep approval-gated editing, or make Alex review-only.
- **Recommendation:** review-only at first, with Daniel making changes. This keeps the author and reviewer separate.

## OD-08: Tested models make language mistakes

- **Finding:** in the [hardware benchmark](../architecture/HARDWARE_BENCHMARK.md), `qwen3:4b-instruct` called correct French an error, and `qwen3:1.7b` mistranslated Czech and Spanish. Charlotte is required to correct and explain language (FR21 to FR23).
- **Options:** test other free models of similar size, accept the limits and label Charlotte's answers as possibly wrong, or reduce the languages offered.
- **Recommendation:** use `qwen3:4b-instruct` provisionally, and compare one or two other models on a larger language test in P11 B, after approval of the downloads. Keep a visible accuracy warning whichever model is chosen.

## Other pending choices

Section 12 of the [project specification](../requirements/JOAOLOGY_OFFICE_PROJECT_SPECIFICATION.md) lists choices that depend on compatibility tests, such as tool versions, the model and code isolation. They are not discrepancies, so they are not repeated here.
