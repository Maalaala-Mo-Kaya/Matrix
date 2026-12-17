# Flowchart vs system - difference report

Compared: `.plans/Sched_Matrix_Process_Flowcharts.drawio` (28 pages) against the code (read, not run) on 2026-12-04.
Method: every page's boxes and messages were read as text; the code was searched for the matching rule, message and behaviour. Nothing was executed, so "matches" means "the code does what the page says", not "tested".

Verdict: the schedule engine, TESDA placement, problem reports, departure and archives follow the flowcharts closely (the code even cites the page numbers). The differences are mostly where later user feedback changed the system and the flowchart was not updated, plus a few wording and behaviour gaps.

## A. System changed on purpose, flowchart is outdated (update the flowchart)

| # | Pages | Flowchart says | System does |
|---|---|---|---|
| A1 | 06, 10, 11, 12, 13, 17, 07-09 | "Delete" removes the row; plain "Confirm: Delete?" | Archives (ADR-M07, `archived_at`); Buildings, Departments, Courses, Subjects, Rooms ask the user to type the item name first |
| A2 | 06 Buildings | Delete is blocked while rooms exist | Delete is allowed; rooms and priority rules are archived with it, their slots become "No Room Available" problems, a finalized term is un-finalized |
| A3 | all config pages | Create with an existing name gives "already exists" | If the same item exists inactive or deleted, it is restored (restore-on-create) and the UI says "Restored" |
| A4 | 14, 15A, 06-13 | Import and export are CSV only | Export/Import offer CSV or formatted Excel (.xlsx), with an Instructions sheet |
| A5 | 02, 24, 25 | (already updated) | Matches: username login, per-user recovery, /settings, roles hidden |
| A6 | 04 | Configuration tabs include Password & Security | Password & Security moved to /settings |

## B. System differs from the flowchart (system may need a change, or the flowchart does)

| # | Page | Flowchart | System | Suggested side to change |
|---|---|---|---|---|
| B1 | 14, 15A | Upload is parsed and written to a **server-side staging batch** ("write to staging as one new batch"), resumable when reopened | Staging lives in the **browser** (`localStorage`, `useStaging.ts`); it resumes only in the same browser; the server checks rows but stores no batch | Flowchart (state "kept in this browser") unless multi-device resume is wanted |
| B2 | 14 Subjects bulk upload | Prospectus **image / OCR** input | Not built; the screen says OCR is planned, CSV/Excel only | Flowchart (mark OCR as future) |
| B3 | 16 Departure | Overwrite confirmation, then "unassign teacher from kept slots, log in Exception Panel". Option A/B naming | Code: Option A = unassign only this teacher (recommended); Option B = rebuild the active term. Server vacates **all** live slots of the teacher in every live term, then the client runs Re-Generate for B | Check the page's edges: the page text lists the Overwrite branch before the "unassign every slot" branch, so A/B may be swapped in the drawing |
| B4 | 16 | Option B: "locked slots of the active term and all slots of future terms" are unassigned; the rest is rebuilt | Server unassigns every live slot first, then Re-Generate rebuilds. Locked slots of the active term lose the teacher in both options (same result), but the order of steps differs | Flowchart wording |
| B5 | 17 Rooms | Deactivate shows "Notice: N slots use it. Existing slots stay until Re-Generate" | Backend computes slot usage (`_room_usage`); the notice text and the deactivate dialog wording could not be found as written ("Existing slots stay" is absent from the Rooms deactivate flow; only the edit note says it) | System (add the N-slots notice) - verify in the UI |
| B6 | 17 / 17A | Messages: "Room name already exists in this building", "Capacity must be a whole number above 0", "This room already has a priority rule that overlaps that time", "Room type already exists. Select it from the list" | Equivalent checks exist but with different wording ("{label} must be a whole number", "This overlaps the {day} ...", "This room type already exists.") | Wording only; "above 0" is not stated in the whole-number message - verify it is enforced |
| B7 | 17 Rooms | Per-room CSV download: "No schedule data available (E5.1)", "Cannot write the file (E5.2)" | Per-room export exists through `useScheduleCsv`; messages are "No generated schedule found for selection" (the Archives wording) | Wording only |
| B8 | 17A | Add rule creates **one row per day** for several selected days; "N rules added" | Backend `_build_rule` takes a single `day` per request; multi-day is only possible if the UI sends several requests (not checked) | Verify in the UI |
| B9 | 18 | "Open this tab again to restart at Step 3.1" after halted setup; E3.1 lists each missing item **with the tab to open** | "Missing setup data" message exists in `GeneratePage`; not checked whether each item links to its tab | Verify |
| B10 | 23 | "Select an entity" message for the export scope | Not found in the code (Archives page has "Select a term" only) | System or flowchart |
| B11 | 18, 22 | "Archived term is read-only" | Backend text is "This term is archived and read-only." | Wording only |

## C. Matches (no difference found)

- 18 Generate: archived term goes to Archives; existing schedule shows view + Re-Generate with overwrite confirmation; prerequisite check E3.1.
- 19/20 Engine: clears automated slots and open exceptions except Faculty Departure ones (`KEPT_REASON`); No Curriculum and Subject Not Offered logged; TESDA block without dated batch skipped; hours per unit, session split (1h = one session, else two, override from subject), merge-eligible blocks across courses, borrowing with standby rooms, teacher groups ranked then department then skills, unit limit, clash checks, reasons No Room Available / Schedule Clash / No Qualified Teacher Available. Work order: TESDA with dates first, then most constrained first (fewest rooms or teachers that fit), then longer sessions (page 19 note 6). Unit pre-check D3.5a and the reason rules (full block week = Schedule Clash; detail names the teachers) are on page 20; the capacity check (3.5a, D3.3a) is on page 18. The one-hop relocation fallback (`_try_relocate_blocker`) is on page 20 (note 8).
- 21 TESDA placement: archived term or missing dates places nothing; clears earlier automated slots of the batch; only borrowed classes are moved to their standby room; exceptions reasons as on the page.
- 22 Problem Reports: Auto-Fill, Resolve with the three-button warning modal (Modify / Cancel / Confirm Override), lock on manual assign, Finalize with "open problems remain, finalize anyway".
- 23 Archives: term picker, scope Master/Room/Teacher/Block, term-stamped file names, "No generated schedule found for selection".
- 15A Faculty bulk upload: badges, Incomplete rows saveable, duplicate "reviewed" flow, Confirm & Save locked while rows need review, discard batch.

## D. Not verified (needs a run or a closer read)

- B3 edge direction on page 16, B5, B8, B9 above.
- Pages 06-12 messages word for word (checked the pattern, not every string).
- Scheduler role and SuperAdmin-only behaviour (no flowchart page covers them beyond 25).

## Recommended next step

Update the flowchart for section A (one pass: archive + type-name confirm, restore-on-create, CSV/Excel, building cascade) and B1/B2/B4 wording. Fix in the system: B5, B10, and confirm B8/B9 in the browser. Say which and I will do it.

## E. Faculty Departure, Option B (analysed 2026-12-04)

Edges of page 16 read from the drawio file: Option A -> unassign every slot of the teacher in active and future terms, log them, deactivate, go to Problem Reports. Option B -> Overwrite Confirmation -> unassign only the slots the re-generate keeps (locked slots of the active term, all slots of future terms), log them, deactivate, go to Generate Schedule. Code (`departure.py`, `DepartureModal.tsx`): A matches. B differs:
- The server vacates and logs every live slot in every live term, locked or not, then the client calls Re-Generate.
- Re-Generate archives all unlocked slots of the workspace term but keeps every open "Faculty Departure" exception (`KEPT_REASON`). So the exceptions of the unlocked slots stay Open while their slots are archived and rebuilt: ghost items in Problem Reports (no slot, "manual" fix). Read from code; not reproduced in the app.
- Fix: for B, vacate and log only locked slots of the workspace term plus all slots of other live terms (the engine rebuilds the rest). Needs the workspace term id in `depart_faculty`.

Status 2026-12-04: Option B fixed in `departure.py` (vacates only locked workspace-term slots and other live terms). Checked on matrix_sample inside a rolled-back transaction: teacher with 8 slots (2 locked): A vacated 8, B vacated 2 and left 6 for the Re-Generate; rollback verified (baseline counts unchanged). Modal text updated. Room-deactivation reschedule is a backlog item: `.plans/BACKLOG_ROOM_DEACTIVATION_RESCHEDULE.md`.

## F. Message wording, pages 17, 23 and the archived-term text (analysed 2026-12-04)

Decision rule: change the system only where it is inconsistent with itself or hides useful help; otherwise change the flowchart.

| Item | Flowchart | System | Decision |
|---|---|---|---|
| Room with no slots, CSV (17) | "No schedule data available (E5.1)" | "No generated schedule found for {room} in this term." (Archives uses "No generated schedule found for this selection.") | Flowchart: page 17 should use the page 23 wording (the two pages disagree with each other) |
| File cannot be written (17) | "Cannot write the file (E5.2)" | Archives banner has the full text; the embedded Room/Teacher/Block export toast said only "The file could not be saved. Try again." | System, DONE: the toast now uses the page 23 text (close the open spreadsheet or check the folder, then retry) |
| Room CSV done (17) | "Room CSV downloaded" | "CSV/Excel export complete: {file}" | Flowchart (also CSV or Excel now) |
| Required fields (17, 17A) | one message listing all fields | one message per field ("Capacity is required.") | Flowchart (per-field is clearer) |
| Room added / updated (17) | "Room updated. Existing slots stay until Re-Generate" | toast "Room updated."; the edit form already says slots stay until the next Re-Generate | Flowchart (the note lives in the form) |
| "Select an entity" (23) | message | placeholder "Select a {room/teacher/block}" and Preview disabled until chosen | Flowchart (no message needed) |
| Archived term text (18, 22, 23) | "Archived term is read-only" (22 adds "the report can be viewed but nothing can be changed") | Several variants: "This term is archived and read-only." (problems), same plus "View it in Archives." (generate), "Archived terms are read-only." (config), "You are viewing an archived term. It is read-only." (bar), "Archived · read-only" (badge). Problem Reports page already matches page 22 | Flowchart: use "This term is archived and read-only." as the standard; no code change |

## G. E2E impact of this session's changes (since the last green run)

Code changed after the last E2E run:
1. `POST /api/config/rooms`, `PUT /api/config/rooms/{id}`: new capacity message and duplicate-name message.
2. `POST /api/config/room-priority-rules` (and `/bulk`, `PUT`): new overlap message.
3. `POST /api/config/room-types`: new duplicate message.
4. `POST /api/config/faculties/{id}/depart`: Option B vacates fewer slots.
5. Frontend only: Option B modal text; export-write-error toast.

Spec impact:
- `02-config-crud` Rooms row sends Capacity 0 and expects `/capacity|at least|1|positive/i`: the new text contains "capacity", so it should still pass. Rerun the Rooms block to confirm.
- No spec covers Faculty Departure (the Faculties CRUD deactivates a teacher with no slots, so the modal never opens), room priority-rule overlaps, room-type duplicates, or the embedded exports' E5.2 error. These are coverage gaps, not breakages.
- Suggested new specs (run only when asked, simulated data only): departure Option A and B with a teacher who has locked and unlocked slots and check Problem Reports has no ghost items; priority-rule overlap message; room duplicate-name message; room type duplicate message.
- Minimal rerun for this change set: `scripts\run_e2e.bat 02-config-crud` (Rooms and Faculties blocks), then `03-flows` for the Problem Reports step.
