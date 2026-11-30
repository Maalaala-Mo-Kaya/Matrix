# Functional UI test report: Sched Matrix frontend

Date: 2026-12-01. Tester: automated Playwright run (installed Chrome, headless), run with `scripts\run_e2e.bat`.

## Result
**141 of 141 checks passed.** There are no open app defects.

The first run reported 109 of 138 passing. A follow-up triage found that every failure was a mistake in the test script, not in the app. One real defect (D1, missing pagination) was fixed. The suite was then corrected and run again in full. This report covers that final run.

## Environment
- Frontend: Vite dev server at http://127.0.0.1:5173. API: FastAPI at http://127.0.0.1:8002. Both on main.
- Browser: installed Google Chrome via Playwright (`channel: 'chrome'`), at 1440x900 and 375x812.
- Data: the simulated campus (`scripts\sim_inject.bat`): 6 departments, 12 courses, 93 blocks (3,280 students), 60 rooms, 301 subjects, 120 faculty, 4 buildings.
- Specs: `frontend/e2e/01-auth.spec.ts`, `02-config-crud.spec.ts` and `03-flows.spec.ts`. Raw per-check log: `results.jsonl`.
- The suite creates its own `QA …` records and removes them at the end: deleted where the UI has Delete, deactivated otherwise. It also returns the workspace term to the newest term.

## Generate run on the simulated data
- Time from click to result: **2.7 seconds**.
- Result: Generation complete: 614 classes placed in 1234 slots. 70 problems logged for Problem Reports.
- Problems by reason (first run, same data): No Room Available 54, Schedule Clash 16. The unplaced classes are mostly labs that lack a free room of the right type. That is a capacity result, not a UI fault.
- Screenshots: `generate-fullpage.png` and the `*-generate-*` and `*-problems-*` files.

## Summary by page / feature

### Login: 6/6 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| login page loads | PASS | [187-login-page.png](screenshots/187-login-page.png) |  |
| empty submit shows required error | PASS | [188-login-empty-validation.png](screenshots/188-login-empty-validation.png) |  |
| show/hide password toggle | PASS |  |  |
| unauthenticated deep link redirects to login | PASS |  |  |
| successful login lands on dashboard | PASS | [191-dashboard-loaded.png](screenshots/191-dashboard-loaded.png) |  |
| login page redirects away when signed in | PASS |  |  |

### Forgot password: 3/3 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| forgot password link opens page | PASS | [189-forgot-password-page.png](screenshots/189-forgot-password-page.png) |  |
| empty answers show validation | PASS | [190-forgot-password-empty-validation.png](screenshots/190-forgot-password-empty-validation.png) |  |
| back to login link | PASS |  |  |

### Dashboard: 8/8 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| dashboard cards: readiness, counts, blocks per course, checklist | PASS | [192-dashboard-cards.png](screenshots/192-dashboard-cards.png) |  |
| sidebar nav: Configuration | PASS |  |  |
| sidebar nav: Generate Schedule | PASS |  |  |
| sidebar nav: Problem Reports | PASS |  |  |
| sidebar nav: Archives | PASS |  |  |
| sidebar nav: Dashboard | PASS |  |  |
| dashboard Generate link | PASS |  |  |
| unknown route redirects to dashboard | PASS |  |  |

### Term switcher: 3/3 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| term selector opens | PASS | [193-term-selector-open.png](screenshots/193-term-selector-open.png) |  |
| select archived term switches workspace to read-only | PASS | [194-term-switched-archived.png](screenshots/194-term-switched-archived.png) | read-only shown |
| switch back to the newest term | PASS | [195-term-back-to-active.png](screenshots/195-term-back-to-active.png) |  |

### Shell a11y: 1/1 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| skip link is first focus stop | PASS |  |  |

### Session expiry: 1/1 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| cleared session cookie redirects to login | PASS | [196-session-expired-redirect.png](screenshots/196-session-expired-redirect.png) |  |

### Logout: 1/1 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| logout returns to login and blocks protected pages | PASS | [197-after-logout.png](screenshots/197-after-logout.png) |  |

### Buildings: 10/10 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| buildings: tab loads | PASS | [198-buildings-list.png](screenshots/198-buildings-list.png) |  |
| buildings: add dialog opens | PASS | [199-buildings-add-dialog.png](screenshots/199-buildings-add-dialog.png) |  |
| buildings: empty submit shows required errors | PASS | [200-buildings-create-validation.png](screenshots/200-buildings-create-validation.png) |  |
| buildings: cancel closes dialog without saving | PASS |  |  |
| buildings: Escape closes dialog | PASS |  |  |
| buildings: successful create + toast + row appears | PASS | [201-buildings-create-success.png](screenshots/201-buildings-create-success.png) | toast: Building added. |
| buildings: duplicate key is rejected | PASS | [202-buildings-duplicate.png](screenshots/202-buildings-duplicate.png) |  |
| buildings: edit saves changes | PASS | [204-buildings-edit-success.png](screenshots/204-buildings-edit-success.png) | toast: Building updated. |
| buildings: Delete confirm then Cancel keeps the row | PASS |  |  |
| buildings: Delete confirm removes the QA row | PASS | [206-buildings-delete-success.png](screenshots/206-buildings-delete-success.png) | toast: QA Bldg 81419 B deleted. |

### Time Shifts: 11/11 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| shifts: tab loads | PASS | [207-shifts-list.png](screenshots/207-shifts-list.png) |  |
| shifts: add dialog opens | PASS | [208-shifts-add-dialog.png](screenshots/208-shifts-add-dialog.png) |  |
| shifts: empty submit shows required errors | PASS | [209-shifts-create-validation.png](screenshots/209-shifts-create-validation.png) |  |
| shifts: invalid value rejected (end before start) | PASS | [210-shifts-invalid-value.png](screenshots/210-shifts-invalid-value.png) |  |
| shifts: cancel closes dialog without saving | PASS |  |  |
| shifts: Escape closes dialog | PASS |  |  |
| shifts: successful create + toast + row appears | PASS | [211-shifts-create-success.png](screenshots/211-shifts-create-success.png) | toast: Time shift added. |
| shifts: duplicate key is rejected | PASS | [212-shifts-duplicate.png](screenshots/212-shifts-duplicate.png) |  |
| shifts: edit saves changes | PASS | [214-shifts-edit-success.png](screenshots/214-shifts-edit-success.png) | toast: Time shift updated. |
| shifts: Delete confirm then Cancel keeps the row | PASS |  |  |
| shifts: Delete confirm removes the QA row | PASS | [216-shifts-delete-success.png](screenshots/216-shifts-delete-success.png) | toast: QA Shift 81419 deleted. |

### Employment Type: 11/11 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| employment: tab loads | PASS | [217-employment-list.png](screenshots/217-employment-list.png) |  |
| employment: add dialog opens | PASS | [218-employment-add-dialog.png](screenshots/218-employment-add-dialog.png) |  |
| employment: empty submit shows required errors | PASS | [219-employment-create-validation.png](screenshots/219-employment-create-validation.png) |  |
| employment: invalid value rejected (min above max) | PASS | [220-employment-invalid-value.png](screenshots/220-employment-invalid-value.png) |  |
| employment: cancel closes dialog without saving | PASS |  |  |
| employment: Escape closes dialog | PASS |  |  |
| employment: successful create + toast + row appears | PASS | [221-employment-create-success.png](screenshots/221-employment-create-success.png) | toast: Employment type added. |
| employment: duplicate key is rejected | PASS | [222-employment-duplicate.png](screenshots/222-employment-duplicate.png) |  |
| employment: edit saves changes | PASS | [224-employment-edit-success.png](screenshots/224-employment-edit-success.png) | toast: Employment type updated. |
| employment: Delete confirm then Cancel keeps the row | PASS |  |  |
| employment: Delete confirm removes the QA row | PASS | [226-employment-delete-success.png](screenshots/226-employment-delete-success.png) | toast: QA Emp 81419 deleted. |

### Department: 13/13 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| departments: tab loads | PASS | [227-departments-list.png](screenshots/227-departments-list.png) |  |
| departments: add dialog opens | PASS | [228-departments-add-dialog.png](screenshots/228-departments-add-dialog.png) |  |
| departments: empty submit shows required errors | PASS | [229-departments-create-validation.png](screenshots/229-departments-create-validation.png) |  |
| departments: cancel closes dialog without saving | PASS |  |  |
| departments: Escape closes dialog | PASS |  |  |
| departments: successful create + toast + row appears | PASS | [230-departments-create-success.png](screenshots/230-departments-create-success.png) | toast: Department added. |
| departments: duplicate key is rejected | PASS | [231-departments-duplicate.png](screenshots/231-departments-duplicate.png) |  |
| departments: edit saves changes | PASS | [233-departments-edit-success.png](screenshots/233-departments-edit-success.png) | toast: Department updated. |
| departments: Deactivate confirm then Cancel keeps the row | PASS |  |  |
| departments: Deactivate confirm deactivates the QA row | PASS | [235-departments-deactivate-success.png](screenshots/235-departments-deactivate-success.png) | toast: QA Dept 81419 B deactivated. |
| departments: Reactivate toggles back at once | PASS |  | toast: QA Dept 81419 B reactivated. |
| departments: Delete confirm then Cancel keeps the row | PASS |  |  |
| departments: Delete confirm removes the QA row | PASS | [237-departments-delete-success.png](screenshots/237-departments-delete-success.png) | toast: QA Dept 81419 B deleted. |

### Courses & Blocks: 10/10 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| courses: tab loads | PASS | [238-courses-list.png](screenshots/238-courses-list.png) |  |
| courses: add dialog opens | PASS | [239-courses-add-dialog.png](screenshots/239-courses-add-dialog.png) |  |
| courses: empty submit shows required errors | PASS | [240-courses-create-validation.png](screenshots/240-courses-create-validation.png) |  |
| courses: cancel closes dialog without saving | PASS |  |  |
| courses: Escape closes dialog | PASS |  |  |
| courses: successful create + toast + row appears | PASS | [241-courses-create-success.png](screenshots/241-courses-create-success.png) | toast: Course added. |
| courses: duplicate key is rejected | PASS | [242-courses-duplicate.png](screenshots/242-courses-duplicate.png) |  |
| courses: edit saves changes | PASS | [244-courses-edit-success.png](screenshots/244-courses-edit-success.png) | toast: Course updated. |
| courses: Deactivate confirm then Cancel keeps the row | PASS |  |  |
| courses: Deactivate confirm deactivates the QA row | PASS | [246-courses-deactivate-success.png](screenshots/246-courses-deactivate-success.png) | toast: QAC81419 deactivated. |

### Rooms: 11/11 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| rooms: tab loads | PASS | [247-rooms-list.png](screenshots/247-rooms-list.png) |  |
| rooms: add dialog opens | PASS | [248-rooms-add-dialog.png](screenshots/248-rooms-add-dialog.png) |  |
| rooms: empty submit shows required errors | PASS | [249-rooms-create-validation.png](screenshots/249-rooms-create-validation.png) |  |
| rooms: invalid value rejected (capacity 0) | PASS | [250-rooms-invalid-value.png](screenshots/250-rooms-invalid-value.png) |  |
| rooms: cancel closes dialog without saving | PASS |  |  |
| rooms: Escape closes dialog | PASS |  |  |
| rooms: successful create + toast + row appears | PASS | [251-rooms-create-success.png](screenshots/251-rooms-create-success.png) | toast: Room added. |
| rooms: duplicate key is rejected | PASS | [252-rooms-duplicate.png](screenshots/252-rooms-duplicate.png) |  |
| rooms: edit saves changes | PASS | [254-rooms-edit-success.png](screenshots/254-rooms-edit-success.png) | toast: Room updated. |
| rooms: Deactivate confirm then Cancel keeps the row | PASS |  |  |
| rooms: Deactivate confirm deactivates the QA row | PASS | [256-rooms-deactivate-success.png](screenshots/256-rooms-deactivate-success.png) | toast: QA Room 81419 deactivated. |

### Faculties: 9/9 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| faculties: tab loads | PASS | [257-faculties-list.png](screenshots/257-faculties-list.png) |  |
| faculties: add dialog opens | PASS | [258-faculties-add-dialog.png](screenshots/258-faculties-add-dialog.png) |  |
| faculties: empty submit shows required errors | PASS | [259-faculties-create-validation.png](screenshots/259-faculties-create-validation.png) |  |
| faculties: cancel closes dialog without saving | PASS |  |  |
| faculties: Escape closes dialog | PASS |  |  |
| faculties: successful create + toast + row appears | PASS | [260-faculties-create-success.png](screenshots/260-faculties-create-success.png) | toast: Teacher added. |
| faculties: duplicate key is rejected | PASS | [261-faculties-duplicate.png](screenshots/261-faculties-duplicate.png) |  |
| faculties: edit saves changes | PASS | [263-faculties-edit-success.png](screenshots/263-faculties-edit-success.png) | toast: Teacher updated. |
| faculties: Deactivate runs at once (no slots) and offers Reactivate | PASS | [264-faculties-deactivate-success.png](screenshots/264-faculties-deactivate-success.png) | toast: QA Teacher 81419 B deactivated. |

### Subjects & Units: 11/11 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| subjects: tab loads | PASS | [265-subjects-list.png](screenshots/265-subjects-list.png) |  |
| subjects: add dialog opens | PASS | [266-subjects-add-dialog.png](screenshots/266-subjects-add-dialog.png) |  |
| subjects: empty submit shows required errors | PASS | [267-subjects-create-validation.png](screenshots/267-subjects-create-validation.png) |  |
| subjects: invalid value rejected (negative units) | PASS | [268-subjects-invalid-value.png](screenshots/268-subjects-invalid-value.png) |  |
| subjects: cancel closes dialog without saving | PASS |  |  |
| subjects: Escape closes dialog | PASS |  |  |
| subjects: successful create + toast + row appears | PASS | [269-subjects-create-success.png](screenshots/269-subjects-create-success.png) | toast: Subject added. |
| subjects: duplicate key is rejected | PASS | [270-subjects-duplicate.png](screenshots/270-subjects-duplicate.png) |  |
| subjects: edit saves changes | PASS | [272-subjects-edit-success.png](screenshots/272-subjects-edit-success.png) | toast: Subject updated. |
| subjects: Deactivate confirm then Cancel keeps the row | PASS |  |  |
| subjects: Deactivate confirm deactivates the QA row | PASS | [274-subjects-deactivate-success.png](screenshots/274-subjects-deactivate-success.png) | toast: QAS81419 deactivated. |

### Generate: 3/3 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| generate page loads | PASS | [275-generate-before.png](screenshots/275-generate-before.png) |  |
| run Generate Master Schedule on simulated data | PASS | [277-generate-result.png](screenshots/277-generate-result.png) | took 2.7s; WORKSPACE TERM AY 2026-2027 · 1st Semester Active 1234 class meetings · Last generated 12/1/2026, 3:15:18 AM Re-Generate Generation complete: 614 classes placed in 1234 slots. 70 problems logged for Problem Reports. 70 open problems Classes the engine could not place, and slots vacated by departures |
| generate result full page (timetable/grid) | PASS | [278-generate-result-scrolled.png](screenshots/278-generate-result-scrolled.png) |  |

### Timetable views: 1/1 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| timetable view selectors respond | PASS | [279-timetable-view.png](screenshots/279-timetable-view.png) | 1 selects (1 changed), 0 tabs |

### Problems: 3/3 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| problem reports page loads after generate | PASS | [280-problems-page.png](screenshots/280-problems-page.png) | WORKSPACE TERM AY 2026-2027 · 1st Semester Active Draft 70 open problems · 0 slots without a teacher Auto-Fill Unassigned Slots Re-Generate Finalize Problem / Conflict Report 70 open problems Reason All reasons No Room Available Schedule Clash Open problems REASON CLASS BLOCK DETAILS ACTIONS No Room |
| problem filters work | PASS | [281-problems-filtered.png](screenshots/281-problems-filtered.png) | 2 filters |
| open Resolve by hand on the first problem, then Cancel | PASS |  |  |

### Archives: 3/3 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| archives page with schedule and export card | PASS | [283-archives-after-generate.png](screenshots/283-archives-after-generate.png) |  |
| view archived term then back | PASS | [284-archives-view-archived.png](screenshots/284-archives-view-archived.png) |  |
| back to the newest term | PASS |  |  |

### Terms: 5/5 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| Add term: empty submit validation | PASS | [285-terms-add-validation.png](screenshots/285-terms-add-validation.png) |  |
| Add term: invalid year format rejected | PASS | [286-terms-add-invalid-year.png](screenshots/286-terms-add-invalid-year.png) |  |
| Add term: Cancel (never saved: it would archive the active term) | PASS |  |  |
| Edit active term dialog opens and cancels | PASS |  |  |
| Semester types sub-view: add validation then cancel | PASS |  |  |

### TESDA placement: 2/2 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| TESDA batches sub-view loads | PASS | [290-tesda-batches.png](screenshots/290-tesda-batches.png) |  |
| TESDA add batch: validation then cancel | PASS |  |  |

### Courses and blocks: 1/1 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| Blocks sub-view: add block validation then cancel | PASS |  |  |

### Rooms priority rules: 1/1 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| Room priority rules sub-view opens | PASS | [294-rooms-priority-rules.png](screenshots/294-rooms-priority-rules.png) |  |

### Bulk upload: 5/5 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| Faculty bulk upload view opens | PASS | [295-bulk-upload-faculty.png](screenshots/295-bulk-upload-faculty.png) |  |
| non-CSV file rejected | PASS | [296-bulk-upload-bad-file.png](screenshots/296-bulk-upload-bad-file.png) |  |
| CSV loads into the staging table (not saved) | PASS | [297-bulk-upload-staging.png](screenshots/297-bulk-upload-staging.png) |  |
| cancel upload asks for confirmation | PASS |  |  |
| Curriculum upload view opens | PASS | [299-bulk-upload-curriculum.png](screenshots/299-bulk-upload-curriculum.png) |  |

### Security Questions: 1/1 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| security tab loads (view only, nothing changed) | PASS | [300-security-tab.png](screenshots/300-security-tab.png) |  |

### Mobile 375x812: 7/7 passed

| Check | Result | Screenshot | Note |
|---|---|---|---|
| dashboard fits without horizontal scroll | PASS | [301-mobile-dashboard.png](screenshots/301-mobile-dashboard.png) |  |
| hamburger opens drawer | PASS | [302-mobile-drawer-open.png](screenshots/302-mobile-drawer-open.png) |  |
| Escape closes drawer and focus returns to the menu button | PASS | [303-mobile-drawer-closed-escape.png](screenshots/303-mobile-drawer-closed-escape.png) |  |
| drawer link navigates and closes | PASS | [304-mobile-generate.png](screenshots/304-mobile-generate.png) |  |
| /configuration has no horizontal overflow | PASS | [305-mobile-configuration.png](screenshots/305-mobile-configuration.png) |  |
| /problems has no horizontal overflow | PASS | [306-mobile-problems.png](screenshots/306-mobile-problems.png) |  |
| /archives has no horizontal overflow | PASS | [307-mobile-archives.png](screenshots/307-mobile-archives.png) |  |

## Defects

| # | Status | Page | Defect | Resolution |
|---|---|---|---|---|
| D1 | **Fixed** (ebc871a, merge 8c2ec22) | Configuration > Subjects & Units, and every long list | All 301 subjects rendered at once (about 900 buttons), which made the page slow | The shared `DataTable` now shows 25 rows per page. Verified: "Showing 1–25 of 301", page 2 of 13, a search resets to page 1, and there is no overflow at 375 px. See [D1-subjects-paginated.png](screenshots/D1-subjects-paginated.png) and [D1-subjects-paginated-mobile.png](screenshots/D1-subjects-paginated-mobile.png). |
| D2 | Not a bug | Shell | The first run said the skip link was not the first Tab stop | Once the page has loaded, the first Tab stop is "Skip to content". The old check pressed Tab before the page finished loading. |
| D3 | Not a bug | Configuration > edit dialogs | The first run read "… added." after an edit | The old check read the oldest toast. The newest toast correctly says "… updated." on every tab. |
| D4 | Info, by design | All config dialogs | Required-field errors come from the server (an empty save sends a POST that returns 400) | The error text shows correctly in the form. Each 400 is logged as an expected validation response. |
| D5 | Info | Course edit dialog | The hint did not say the department is also locked | Text fixed (141414d): "The department, code and program cannot change." |

## What the first-run failures really were
- **Wrong dialog role.** Confirm dialogs are `role="alertdialog"`, and the script only looked for `role="dialog"`. That broke every Delete, Deactivate and bulk-upload cancel check.
- **Oldest toast read.** New toasts are added at the bottom, and the script read the top one.
- **Invalid form values.** Start and end times were equal, sessions were set to 12 (the maximum is 6), and no semester type was chosen.
- **Guessed labels.** The script used Deactivate where a tab only has Delete. TESDA batches and All blocks are links, not tabs.
- **By design.** A course's department, code and program are locked when editing. A teacher with no classes is deactivated at once, without a confirm dialog.
- **Workspace term.** Archives "View" makes that term the workspace term for everyone. The first run never switched back, so later checks ran on the archived term. The suite now returns to the newest term at the start and at the end.

## Console and network errors
There were no uncaught page errors and no 401, 403, 404 or 5xx responses. The only errors were the expected 400 responses from the empty-save and invalid-value validation checks, and the browser's matching "Failed to load resource" console lines.

## Not tested, and why
- **Wrong-password login, wrong recovery answers, and setting a new password:** these risk the lockout on the only admin account. Only empty-field validation is tested.
- **Editing security questions:** this must not change the real admin account.
- **Adding a real term:** it would archive the active term. Only validation and Cancel are tested.
- **Not yet covered by the suite:** schedule Finalize, Auto-Fill, manual override, CSV export download, the departure modal, unit rules, teacher priority, and saving a curriculum or faculty CSV upload (loading into the staging table and discarding are tested).
- **Out of scope for this run:** cross-browser testing (Firefox, Safari), an axe accessibility audit, and Docker validation.
