# Interface direction

**Status:** the owner approved the visual direction and the split of P09 on 30 December 2026. P09 A1, A2 and B are built, followed by a visual polish. The owner approved the places of the remaining modules on the same day, without changing the design.
**Source:** the owner's dark interface mockup and P09 brief. The picture is not in this repository.

## Aim

An AI command center around the 3D office, not a traditional administration dashboard. The office stays the largest and central part of the screen.

## What the mockup does and does not decide

It decides the arrangement, colours and general look of the interface. It does not decide:

- **Team data.** Names, titles, departments and responsibilities come from `packages/shared/src/initialTeam.ts`. The mockup groups several people under the wrong department and shortens some titles.
- **The office and characters.** Rooms, furniture, lighting, characters, clothing and animations stay as approved.
- **Status.** The mockup shows a green dot beside everyone. The dot is shown only while the backend reports the person as available. Other states have their own sign.

## Layout

| Area | Content |
|---|---|
| Far left | Collapsible navigation: icons with labels, or icons with tooltips |
| Top | Brand, page title, search, backend status, emergency pause, notifications, settings, CEO portrait |
| Below the top bar | Compact row of indicators |
| Left panel | Employee directory with search and department groups |
| Centre | 3D office with a floating toolbar |
| Right panel | Profile of the selected person |
| Bottom panel | Activity feed with filters |

There are three modes: **Workspace** (everything above), **Focus** (the office, essential controls and a clear exit) and the **CEO Dashboard**, a page with the figures in place of the office.

The navigation will hold Office View, CEO Dashboard, Team, Task Manager, Conversations, Meetings, Calendar, Recruitment, Files, Reports, Build Mode, Security and Settings.

## Colours

Dark is the default. The owner chose the dark colours. The light ones were chosen in P09 A1 to match them.

| Use | Dark | Light |
|---|---|---|
| Main background | `#10131B` | `#F3F4F9` |
| Sidebar | `#151821` | `#FFFFFF` |
| Panel | `#1D2230` | `#FFFFFF` |
| Accent | `#8B5CF6` | `#7C3AED` |
| Main text | `#F1F5F9` | `#1A2030` |
| Secondary text | `#94A3B8` | `#4D5A72` |
| Success | `#22C55E` | `#15803D` |
| Warning | `#F59E0B` | `#B45309` |
| Error | `#EF4444` | `#B91C1C` |
| Space around the 3D office | `#161A26` | `#E9E2D8` |

Normal text needs a contrast of at least 4.5 to 1. Calculated results that limit how the colours are used:

- White on the accent reaches only 4.23. Use the accent for borders, icons and selection marks, and a darker purple such as `#7C3AED` (5.70) behind white text.
- The error colour on a panel reaches 4.22. Use it for icons and borders, with the message in the main text colour.
- The dark versions of success, warning, error and secondary text are all below 4.5 on white, so light mode has darker ones.

Shapes are rounded, with thin borders, outlined icons and restrained shadows. Avoid blur effects and decorative animation that load the graphics card.

## Rules

- **No invented information.** Unknown values show an em dash or "unavailable". Planned functions are visibly unavailable. Demo data is labelled.
- **Selection is shared.** The directory, the 3D view and the profile always show the same person. Only the CEO can be moved.
- **Works without 3D.** Navigation, directory and profiles must work without WebGL.
- **Keyboard and focus.** Everything is reachable by keyboard with a visible focus mark. Keys pressed in panels never move the CEO.
- **Portraits** are rendered from the approved character models, never drawn or generated anew. Candidates follow the same rule: their portrait comes from their own 3D character.
- **Fictional candidates** are labelled as invented, and an assessment is shown as an AI opinion.
- **The dashboard** shows only stored facts. It has no costs, budgets, spending limits or invented scores.
- **Cloud AI is visible.** Wherever an employee uses a provider outside this computer, the interface says so.
- **Performance.** The office must stay as smooth on the target Mac as in the [hardware benchmark](../architecture/HARDWARE_BENCHMARK.md).

## Optional refinements

The owner recorded these on 30 December 2026 and requested them as a final polish after P09 was merged. All are built.

- Slightly narrower main navigation sidebar: 190 pixels when expanded.
- Improved portrait lighting, with closer framing and higher resolution.
- João selected by default when the application starts.
- Compact icons for the company performance indicators.
- More discreet department labels in the 3D office, which follow the theme.

## Security Center

Built in P19 E with the colours, cards, tables and buttons of the other pages.

- **Five parts** at the top: Overview, Approvals, Audit log, Alerts and, since P20 A, Privacy. Approvals and Alerts show how many wait. *Check again* and the time of the last check stand beside them.
- **Status tiles** say the result in a word. The colour only supports it, and there is no score or rating.
- **Tables** scroll by themselves in a narrow window. The rest of the page never scrolls sideways.
- **Privacy** has a card for each kind of data, what deleting means in each place, and the export with its warning above the button.
- **Every part** says when it loads, when it is empty and when it may be out of date.
- **After a decision or a review,** a line confirms it, and the keyboard continues at that place.

## Delivery

Taken from the [25-prompt plan](../roadmap/JOAOLOGY_OFFICE_25_PROMPTS.md).

| Part | Checkpoint |
|---|---|
| Colours and themes, navigation, top bar, indicator row, Team page | P09 A1 (S03-01) |
| Directory, profile, portraits, 3D toolbar, floating names, Focus Mode | P09 A2 (S03-02) |
| Task board with demo data | P09 B (S03-03) |
| Notifications and activity panel | P09 B (S03-04) |
| Portuguese, with the saved language | P10 A (S03-05), built |
| Saved interface preferences, configurable branding, reduced movement, sound choices without playback | P10 B (S03-06, S03-07), built |
| Sign-in page, sign-out in Settings | P11 A (S04-01), built |
| Conversations and the model in use, in the profile panel | P12 A (S04-05, S04-06), built |
| Queue for several requests: marks in the directory, a line above the activity feed, current activity in the profile, number of employees working | P12 B (S04-07), built |
| Emergency pause in the top bar, approvals in the notifications, their indicators | P13 A (S04-08), built |
| Availability, and real states in the 3D office | P13 B (S04-09), built |
| Real tasks with their results and history, in the Task Manager and the profile; *In progress* and *Completed* | P14 C (S05-03, S05-04), built |
| Files page, files of a task and of an employee | P14 D (S05-05), built |
| Memories on the Files page, suggestions in conversations and tasks | P15 A (S05-06, S05-07), built |
| *Plan with the team*, the review of a plan and the parts of a task, in the Task Manager | P16 A (S06-01, S06-02), built |
| Which parts need each other, and what was used from colleagues | P16 B (S06-03, S06-04), built |
| Backups in Settings | P15 B (S05-09), built |
| CEO Dashboard, employee performance, "AI usage", locate and follow an employee | P14 E (S05-11 to S05-13), built |
| Conversations page with saved conversations, several for each employee, search in the top bar | P15 C (S05-14, S05-15), built |
| Meetings page with agenda, discussion, minutes and action items; *New meeting* in the profile; the question in a task whether a meeting would help | P17 A (S06-05, S06-06), built |
| Final report of a divided task, the question whether to combine a result with gaps, and what the report is based on | P17 B (S06-07), built |
| Meetings in the conference room, and the CEO taking part | P17 C (S06-09, S06-10), built |
| Employee settings with profile, permissions and AI models, in the profile; the model of the office in Settings; a model for one task | P18 C (S07-11, S07-12), built |
| *Files to read* in a task and in a conversation, and which files were read | P18 D (S07-13), built |
| Security Center, with its own entry in the sidebar (OD-27) | P19 E (S07-07), built |
| Privacy in the Security Center, with a link in Settings, and older finished tasks (OD-28) | P20 A (S07-08), built |
| Permanent deletion with a preview, for tasks, missions, meetings and earlier profile versions, and older ended meetings (OD-28) | P20 B (S07-08), built |
| Automatic deletion by age and deletion of old upgrade copies, in Privacy (OD-28) | P20 C (S07-08), built |
| Test restore of a backup, last recovery checks and a recovery guide (OD-28) | P20 D (S07-09), built |
| Report of the emergency stop, and *Pause and sign out everywhere* (OD-28) | P20 E (S07-09), built |
| Build Mode: select, move and rotate furniture, with its own panel beside the office (OD-29) | P21 B (S08-02), built |
| Build Mode: furniture catalogue, saving and versions (OD-29) | P21 C and D |
| Recruitment: candidates with CV and portrait, interviews and tests, hiring, custom employees, office expansion | P22 |
| Calendar (local schedules, with the Automation Center), Reports, system indicators | P23 |
| Connection of Claude and OpenAI, in Settings; generated images | P24 A to C |
| Operating costs | Removed from the requirements, see [OD-16](../roadmap/OPEN_DECISIONS.md#od-16-ai-providers-subscriptions-and-costs) |
