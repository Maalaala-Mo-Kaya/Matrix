# Sched Matrix — Software Development Plan

- **Source:** `.plans/Sched_Matrix_Process_Flowcharts.drawio` (pages 01–23, plus 05A, 14, 15A, 16, 17A, 21)
- **UI reference:** `.plans/index.html` (clickable prototype: tokens, layout, tab structure)
- **Written:** 2026-11-29
- **Starting point:** teammate scaffold on `main` (`e55817a`):
  - backend: uv + Python 3.14, FastAPI, async SQLAlchemy/asyncpg, Alembic, and a `/health` router only
  - frontend: React 19, Vite 8, TypeScript 6 and Tailwind v4, still the Vite boilerplate
  - `run.bat` starts both

---

## 1. What we are building

Sched Matrix is a single-administrator web app that builds a conflict-free weekly class schedule for one academic term. The schedule places rooms, teachers and times for SHS, College and TESDA blocks. Problems the engine can't solve are logged so the admin can fix them by hand, and every schedule is kept read-only in the Archives with term-stamped CSV exports.

The flowchart defines five functions:

| # | Function | Pages |
|---|----------|-------|
| F1 | Authentication, Dashboard Hub and global term bar | 02, 03 |
| F2 | Configuration (9 tabs, two bulk uploads, faculty departure, TESDA placement) | 04–17A, 21 |
| F3 | Automated schedule generation (prerequisite check and engine) | 18, 19, 20 |
| F4 | Problem reports, Auto-Fill, manual override and Finalize | 22 |
| F5 | Archives and CSV exports | 23 |

## 2. Build-order principle

The engine (F3) is the product, and everything else feeds it or reads from it. The rule for ordering is therefore: **build a part only after the data it reads exists, and build the engine as early as its inputs allow.** Dependencies run one way:

```
Foundations ─► Auth/Hub ─► Reference data ─► Academic structure ─► Faculty & rooms
                                                                         │
                         Archives/CSV ◄── Problem Reports ◄── ENGINE ◄───┘
                                               ▲               │
                         Faculty Departure ────┘   TESDA Placement (reuses engine core)
```

Bulk uploads are *convenience* inputs. Manual CRUD provides the same data, so the uploads come after the engine works end to end and don't block it.

---

## 3. Phases

Each phase ends with its **exit criteria**. The next phase does not start until they pass. Every flowchart decision code (D…) and error code (E…) gets at least one automated test; Phase 0 creates the tracking for this in `.plans/TRACEABILITY.md`.

### Phase 0: Foundations (build FIRST)

Nothing user-visible is built here. This phase sets up the ground every later phase stands on.

**Backend**
- Config, async DB session and an error envelope (`{error: {code, message, details}}`) mapped to the flowchart codes (E1.1, E3.1 …).
- **Full Alembic baseline schema** for every table the flowchart names, so later phases never fight migrations:
  - Accounts and reference data: `admin_accounts`, `semester_types`, `academic_terms`, `buildings`, `time_shifts`, `employment_types`, `departments`
  - Academic structure: `programs` (year-level ranges), `courses`, `blocks`, `subjects`, `subject_semesters`, `unit_rules`, `curriculum_versions`, `curriculum`
  - Faculty and rooms: `faculties`, `faculty_time_windows`, `faculty_preferred_subjects`, `subject_teacher_priority`, `room_types`, `rooms`, `room_priority_rules`, `tesda_batches`
  - Schedule and staging: `schedule_entries`, `schedule_exceptions`, upload staging tables
  - The table names are the flowchart's placeholders. Confirm them first (see §5).
- DB constraints that enforce the flowchart rules:
  - unique names and codes
  - end time later than start time
  - units of 0 or more, not both 0
  - min units ≤ max units
  - capacity and headcount above 0
- Seeds:
  - semester types 1st (code `1`), 2nd (`2`) and Summer (`S`)
  - the two unit rules
  - program year ranges: SHS 11–12, College 1–4, TESDA 1–3
  - the first admin account and its recovery key, set at install
- Shared services:
  - **Delete/Deactivate policy:** a record is deleted only when nothing refers to it, and deactivated otherwise.
  - **Archived-term read-only guard:** used by every write endpoint.
- Test harness: pytest with a real Postgres test DB, factories, and coverage set in CI.

**Frontend**
- App shell from the prototype: sidebar, topbar, global **term bar** placeholder, and routes for Dashboard, Configuration (9 tabs), Generate, Problem Reports and Archives.
- Typed API client that understands the error envelope.
- Shared components: DataTable, FormModal, ConfirmModal, Toast, EmptyState, status Badge and a searchable Select.

**Ops**
- Local Database `Postgres, `.env.example`, CI (lint, typecheck, tests, migration seeds for collaborative work of necessary data) and an updated `run.bat`.

**Exit:** Migrations go up and down cleanly and the seeds can run twice without harm. `/health` reports DB status. The shell renders all routes at 375 px and 1440 px. CI is green.

### Phase 1: Authentication and Dashboard Hub (pages 02, 03)

- Login with argon2 hashing and a server session (D1.1, E1.1).
- Offline password recovery: recovery key, new password with confirmation, **3 failed attempts lead to a 5-minute lockout** that is stored server-side (D1.2, D1.3, E1.2).
- Log out (step 1.7). Every API route except login and recovery requires a session.
- Dashboard: the 8 KPI counts (blocks grouped per course) and navigation.
- **Global term selector:**
  - loads the term list, newest first
  - with no terms, shows "create a term in Semester / Terms"
  - otherwise defaults to the newest term
- **Exit:**
  - Every Login and Recovery branch on page 02 is covered by tests, including the lockout timer.
  - KPIs match the DB counts.
  - Unauthenticated calls return 401.

### Phase 2: Reference data (pages 05, 05A, 06, 08, 09, 10)

These tables depend on nothing else, so they come next.

- **Semester Types:**
  - CRUD plus deactivate and reactivate
  - the code is fixed once set
  - the order in the year decides which term is newer
  - aliases ("Other Words") are stored for the bulk-upload parser
  - delete is blocked while the type is in use
- **Semester / Terms:**
  - a term is unique by year + semester type
  - edit is allowed until the term has a schedule
  - **selecting a newer term archives all older terms**
  - an archived term is read-only everywhere
- **Buildings, Time Shifts and Employment Types:** immediate-save CRUD with duplicate checks and in-use delete blocks. Shifts need end > start. Employment types need min ≤ max units.
- **Departments:** CRUD plus deactivate and reactivate under the Delete/Deactivate policy.
- **Exit:**
  - Every "*" rule on these pages has a test.
  - The term-archive cascade works.
  - The read-only guard is proven on at least one write per tab.

### Phase 3: Academic structure (pages 11, 12, 13, 07)

- **Courses:**
  - pick the department first
  - the code is globally unique and fixed, and so is the program
  - program year-level ranges can't shrink past a range that is in use
  - courses are deactivated, never deleted
- **Blocks:**
  - the system builds the name: `course code + year + semester code + letter`, e.g. `CS12C`
  - "Create several" uses the next free letters, A…ZZ
  - headcount, merge flag, and a time shift or custom times
  - a block with no headcount counts as not configured
- **Subjects & Units:**
  - unique code; a duplicate title under another code is blocked
  - teachable semester types: All, or the ones ticked
  - lecture and lab units
  - lecture and lab room types, and sessions per week
  - optional department
  - edit the two Unit Rules
- **Curriculum:** versions per course (effective SY) and curriculum rows, entered by hand here. Bulk entry arrives in Phase 7. Add the **curriculum-version derivation function**, used by the engine:
  - `entry year = term start year − (year level − lowest year level of the program)`
  - the block takes the newest version on or before that year, and the oldest version if none qualifies
- **TESDA Batches (CRUD only):**
  - one batch per course + year level + term
  - dates are either both blank (pending) or a valid range
  - course and year level are fixed once saved
  - for now, saving dates only *stores* them. Placement is wired in Phase 6.
- **Exit:**
  - Block naming, the A…ZZ sequence, the year-range checks and the version derivation all have unit tests (including edge cases).
  - A realistic sample school can be entered by hand.

### Phase 4: Faculty and rooms (pages 15, 17, 17A, plus teacher priority on 13)

- **Rooms:**
  - building, name (unique in the building), capacity > 0
  - a searchable room-type list with the **+ Create New Room Type** micro-modal, which saves and auto-selects the new type
  - deactivate and reactivate
- **Room Priority Rules:**
  - room ↔ department, one rule row per day
  - no overlaps on the same room and day
  - deleted after confirmation, not deactivated
- **Faculties:**
  - unique name inside the department
  - employment type with its unit limits shown
  - levels taught
  - preferred time windows, with no overlap on the same day
  - skills: "can teach all" or a subject list
  - an **Incomplete** badge when department or employment type is missing
  - deactivate (with no slots yet, this is a direct toggle; the departure routing comes in Phase 6) and reactivate
- **Teacher priority ranking** on Subjects: ranks 1…n with no repeats, picked from active teachers.
- **Exit:**
  - Every CRUD rule on 15, 17 and 17A is tested.
  - The seed school from Phase 3 now has rooms, priority rules and ranked teachers: a complete engine input dataset, saved as a fixture.

### Phase 5: Schedule engine (pages 18, 19, 20) ← the core milestone

**Design rule:** the engine is a **pure Python module** (`app/engine/`) that takes an in-memory snapshot (blocks, subjects, rooms, teachers, locks and rules) and returns slots and exceptions. A thin service loads the snapshot, runs the engine and writes the result **in one transaction**. This makes it:
- testable without a DB
- deterministic, with a stable ordering seed
- reusable by TESDA Placement and Auto-Fill

The phase is built in slices, and each slice is tested before the next:

1. **Generate Schedule tab (page 18):**
   - an archived term redirects to Archives
   - an existing schedule shows the view and Re-Generate (D3.1, D3.2)
   - Overwrite Confirmation (3.4)
   - **prerequisite check (D3.3/E3.1)**, which lists the missing items with links to their tabs
2. **Work-list builder (page 19):**
   - curriculum version per block
   - log No Curriculum and Subject Not Offered
   - skip TESDA blocks with pending dates
   - hours = units × unit rule, kept separate for lecture and lab
   - **session split:** two sessions on paired days (M/Th, T/F, W/S); 1 hour stays one session; a per-subject override is allowed; lengths are rounded up to 30 minutes
   - drop items already covered by locked slots
   - order: TESDA with dates first, then the fewest eligible teachers, then the largest headcount
3. **Merge:** merge-eligible blocks of different courses with the same subject, year and semester become one item with the headcounts added. Partner items leave the list.
4. **Room selection (3.8, D3.4):**
   - active, type match, capacity ≥ headcount, free (as a room *or* as a standby room)
   - order candidate times by the preferred windows of the first-choice teachers, then by adjacency
   - **borrowing:** a TESDA-priority room is usable only when a free standby room exists
   - pick non-priority rooms first, then the smallest room that fits
5. **Teacher match (3.10, 3.11, D3.5):**
   - ranked teachers first
   - then the rest: same department first, then by most subjects taught, then by name
   - active, complete, and able to teach the level
   - **max-unit check** (a merged group counts once)
   - teacher, block and room clash checks
   - preferred windows decide the order, never block a teacher
   - on retry, try the next room and time
   - when the list runs out, log Schedule Clash or No Qualified Teacher
6. **Save and report (3.12, 3.13, D3.6):**
   - commit everything at once, or roll back so the old schedule survives
   - Re-Generate clears only *unlocked* slots and non-departure open exceptions
   - Master Schedule grid view (by room, teacher and block)

**Independent validator.** A separate checker, not sharing engine code, asserts these **hard constraints** on any saved schedule:
- no teacher, room or block double-booked
- capacity ≥ headcount
- room type matches the subject
- teacher within max units
- teacher is active, qualified and able to teach the level
- borrowed slots have a free standby room
- locked slots are unchanged after a Re-Generate

It runs in tests and can be run on demand from an admin/debug endpoint.

**Exit:**
- The validator passes on the fixture school, a stress school (≈ 3× the fixture) and randomized property-based inputs (Hypothesis).
- Every exception reason can be reproduced by a targeted test.
- A full-term generation of the stress school takes **≤ 60 s**.
- Re-Generate keeps the locked slots.

### Phase 6: Problem reports, faculty departure and TESDA placement (pages 22, 16, 21)

All three of these modify an existing schedule, so they share the engine core.

- **Problem Reports:**
  - list of open exceptions and unassigned slots, and a grid with Manual Override badges
  - **Auto-Fill** only for slots vacated by a departure: the room, time and locks stay, the filled slot is saved *unlocked*, and an unfillable slot stays open
  - **Manual resolve:** change the teacher, room, time or section merge, then **Force Assign / Lock**, which checks for a clash, a capacity overrun and a priority conflict
  - **Three-Button Warning Modal** (Modify / Cancel / Confirm Override). A saved override is locked (`is_manual_override = TRUE`).
  - Re-Generate links back to Phase 5
  - **Finalize**, with a warning when problems are still open
  - an archived term shows the report read-only
- **Faculty Departure (D2.1):**
  - deactivating a teacher who has slots in a non-archived term opens the modal: Cancel, **Option A** (unassign only this teacher; the room and time stay; log Faculty Departure exceptions) or **Option B** (Overwrite Confirmation, then remove the teacher from the kept and locked slots, then a full Re-Generate of the active term)
  - deactivation runs in the same transaction as these changes
- **TESDA Placement:**
  - triggered by saving or changing batch dates, or by adding a configured block to a dated batch
  - clear the batch's unlocked slots, then place inside the batch dates
  - TESDA-priority rooms first
  - **move borrowed regular classes to their standby room**; a class that wasn't borrowed is never moved
  - teachers must have TESDA in their levels taught, and their regular load counts toward the unit limit
  - one transaction
  - clearing the dates releases the slots
- **Exit:**
  - The validator still passes after each operation: Auto-Fill, an override with Confirm, departure A and B, placement and re-placement after a date change.
  - Every D4.x and E4.1 branch is tested.

### Phase 7: Bulk uploads (pages 14, 15A)

- **Curriculum bulk upload:**
  - pick the course, then the file
  - confirm or type the Effective SY
  - rows go to a staging table
  - **status badges:** Duplicate Code, Matching Title Found, Code-Title Mismatch, Semester Not Offered, Duplicate in File, Curriculum Row Exists, Needs Input, Unclear Read, Incorrect Data, and Clean
  - inline cell edit with live re-validation
  - "Use existing subject" and "mark reviewed"
  - **Confirm & Save stays locked** until every flag is cleared, then saves in one transaction
  - an unfinished batch can be resumed
- **Faculty bulk upload:** the same staging pattern with the page 15A badges. Missing ≠ wrong: a teacher with missing fields saves as Incomplete.
- **Input formats:**
  - **CSV first**: required for done.
  - **Prospectus image OCR** is a separate sub-phase (7b). It writes into the *same* staging table, so it only adds a reader, and it flags Unclear Read when unsure. See open decision O-3.
- **Exit:** A real prospectus CSV and a teacher list import cleanly. Every badge has a test fixture. A rollback on failure leaves zero partial rows.

### Phase 8: Archives and CSV exports (page 23)

- Browse terms (active and archived), then pick a scope: Master, or one Room, Teacher or Block. The read-only preview grid follows.
- **Four CSV types:**
  - Master Room-by-Room
  - Individual Room
  - Individual Teacher
  - Course/Year-Level Block
- A term-stamped file name, e.g. `…_AY2025-2026_2ndSem.csv`.
- E5.1: no schedule rows. E5.2: a write or download error, with a retry.
- **Embedded Download CSV buttons** on Rooms, Faculties and Blocks reuse the same exporter.
- **Exit:**
  - The CSV contents match the grid for each scope.
  - Archived terms can be exported but not edited.

### Phase 9: Hardening and release (the "finished" gate)

- E2E (Playwright) of the master flow on page 01: login → setup → generate → problems → finalize → archive → export.
- Security pass:
  - auth and session handling
  - lockout
  - input validation
  - upload parsing (file size and type)
  - an OWASP review
  - dependency audit
- Performance: generation time on the stress school, and the response times of the large tables.
- Accessibility (keyboard, labels, focus in modals) and responsive layout from 375 to 1440 px.
- Packaging and install:
  - a one-step install creates the DB, runs migrations and seeds
  - **asks for the first admin and the recovery key**
  - documented backup and restore of Postgres
- Docs: an admin user guide covering each tab, generation, problem fixing and exports, plus a developer README.

---

## 4. When is the project finished?

The project is **finished** when all of the following are true. "Finished" means release v1.0, not "feature complete".

1. **Flow coverage.** Every page of the flowchart (01–23 with 05A, 14, 15A, 16, 17A, 21) is implemented, and `TRACEABILITY.md` maps every decision and error code (D1.1 … D5.4, E1.1 … E5.2) to code and at least one passing test, with no gaps.
2. **Assumptions resolved.** Every rule marked `*` ("not in the docx") has been confirmed or changed by the stakeholder and recorded, and the placeholder table names are confirmed.
3. **Engine correctness.** The independent validator reports **zero hard-constraint violations** on the fixture school, the stress school and the property-based tests. Every problem the engine can't solve shows up as a logged exception, never as a silent gap.
4. **Real-data trial.** One real term of the school (real curriculum, rooms and teachers) is loaded through bulk upload and generated. Problems are resolved through Problem Reports, then the term is finalized and exported. The administrator accepts the result (UAT sign-off).
5. **Quality gates green.** CI passes: lint, typecheck, unit/integration tests (backend coverage ≥ 85 %, engine ≥ 95 %), E2E master flow and migration round trip. The security review has no open High or Medium findings.
6. **Performance.** Full-term generation takes ≤ 60 s on the stress school, and every UI table loads in ≤ 1 s.
7. **Shippable.** A clean machine can install, set the first admin and recovery key, and run from the docs alone. Backup and restore have been tested once.
8. **Documented.** The admin user guide and developer README are complete. ADRs are recorded for the major choices (engine design, session/auth, CSV/OCR, staging tables).

**Out of scope for v1.0** (unless the stakeholder adds it): multiple user accounts or roles, email recovery, faculty or student self-service portals, a cloud or multi-campus deployment, calendar integrations, and enforcing minimum units during generation (the flowchart says min units are not enforced).

## 5. Open decisions (resolve before the phase that needs them)

| ID | Question | Needed by |
|----|----------|-----------|
| O-1 | Real table and column names. The flowchart uses placeholders such as `admin_accounts` and `recovery_key`. | Phase 0 |
| O-2 | Deployment shape: local web app on one PC (the CSV "download folder" suggests this) or a LAN server? This affects session storage and E5.2. | Phase 0 |
| O-3 | Is prospectus **image OCR** required for v1.0, or is CSV upload enough? Which OCR engine (local Tesseract or a cloud API)? | Phase 7 |
| O-4 | What does **Finalize** change in the data (a flag on the term? does it lock the term against Re-Generate?) | Phase 6 |
| O-5 | Hours per unit for the defaults (e.g. 1 h per lecture unit, 3 h per lab unit?) and the school days (Mon–Sat?) | Phase 5 |
| O-6 | Do upload staging tables live in Postgres or in the app? The flowchart lists this as an open schema item. | Phase 7 |
| O-7 | Confirm all `*` assumptions per page (list generated from the flowchart). | Rolling, before each phase |

## 6. Working method

- Each phase follows this loop: spec, then build in isolated worktrees (backend and frontend in parallel), then the security audit and test runner, then a browser check, then merge into `main`.
- Each phase has a small spec in `.plans/PHASE<N>_SPEC.md`, written before coding.
- `TRACEABILITY.md` is updated in the same PR that implements a code.
- Commits are small and conventional (`feat(engine): …`), with no AI co-author trailers.
