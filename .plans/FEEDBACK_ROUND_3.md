# Feedback round 3 - implementation plan

Source: user feedback list (chat, 2026-12-03/04). Rule for this plan: **no tests, E2E or browser QA until the final phase.** Phases 0-6 verify with `npm run lint` + `npm run build` (frontend) and `uv run ruff check .` + `uv run pyright` (backend) only.

## Phase 0 - Modal paragraph bug (urgent, screenshot-confirmed)
Symptom (mobile width): the "Deactivate A101?" dialog shows the description one line at a time with ~300px gaps, a hyphenated "Re-", and a scrollbar.

Findings:
- Two different shells exist: `shared/ui/Modal.tsx` (Tamagui `Dialog`, header/body/footer, `overflow:hidden`) and `shared/ui/ConfirmDialog.tsx` (Tamagui `AlertDialog`, `overflow:auto`, text inside `AlertDialog.Description render="div"` with Tamagui `lineHeight={22}`/`fontSize`). The delete/deactivate dialogs (Buildings, Employment Type, Semester/Terms, Courses) all go through `ConfirmDialog` via `pages/configuration/model/useRecordAction.tsx`; Read Only terms uses `Modal`. Same look was never guaranteed.
- Likely cause (verify in Phase 7 or with one quick visual check): Tamagui stack children inside `AlertDialog.Content` are flex items; with `maxH` set and the content a flex column, the Description/`<p>` is being stretched and the lines distribute across the height. The raw `<p>` inside a Tamagui `div` also gets no Tailwind spacing/typography baseline.

Fix:
1. Make `ConfirmDialog` render on the same shell as `Modal` (header = title, body = description, footer = Cancel/Confirm), so there is one dialog layout. Keep `AlertDialog` semantics (role `alertdialog`) if Tamagui allows it on the shared shell; otherwise keep AlertDialog but copy the Modal's header/body/footer structure.
2. Body wrapper is a plain `div` with `min-h-0 flex-1 overflow-y-auto`, text via Tailwind classes (`text-[15px] leading-[22px] text-muted`), not Tamagui text props; no flex stretch on paragraphs.
3. Add a small `ModalText`/prose style in `shared/ui` so every dialog paragraph has the same size, colour, spacing (`space-y-2`).
4. Remove the manual `className="mt-2 font-medium text-fg"` one-offs in `useRecordAction.tsx`; use the shared style.
5. Audit all 14 dialog call sites (list below) for the same text pattern.
Files: `ConfirmDialog.tsx`, `Modal.tsx`, `useRecordAction.tsx`, `TermsView.tsx`, `DepartureModal.tsx`, `SecurityTab.tsx`, `TermsCard.tsx`, `TermSelector.tsx`, `BulkUploadPanel.tsx`, `GeneratePage.tsx`, `ProblemReportsPage.tsx`, `ResolveModal.tsx`, `OverrideWarningModal.tsx`.

## Phase 1 - Global visual polish
- G1: heavier button border/shadow in `shared/ui/Button.tsx` (secondary, outline, icon buttons). Check contrast on white.
- Course & Blocks: CSV button green, Deactivate red; hover shows a tint of the same colour in the button container. Add `success`/`danger` outline variants to the Button facade instead of per-page classes.

## Phase 2 - Configuration layout uniformity (G3)
- Define one `ConfigPageHeader` (shared pattern): title, description line, then one toolbar row: search left, filters middle, actions right (Add, CSV/Import/Export, secondary actions in a fixed order).
- Apply to every Configuration tab (Courses, Blocks, Buildings, Rooms, Faculties, Employment Type, Terms, etc.). Move "All blocks" and "Program year levels" into the toolbar row or filters, never below the search.
- Descriptions: same position, same typography, one sentence, in every module.
- Mobile 375-1440: toolbar wraps, touch targets 44px.

## Phase 3 - Safe delete and restore rules (backend + frontend)
- Soft delete only (ADR-M07): confirm no endpoint hard-deletes outside dev.
- Re-create = restore: for each configuration entity define the uniqueness key (code/name/...). On create, if an archived row matches, reactivate and update fields instead of inserting; return a flag so the UI says "Restored X".
- Type-to-confirm deletion for important configuration (this is not real 2FA): dialog asks to type the item name; Confirm disabled until it matches; action is Soft Delete/Deactivate. Reusable `TypeToConfirmDialog` built on the Phase 0 shell. Define "important" list (Terms, Buildings, Rooms, Courses, Programs, Faculties).
- Backend: add restore-on-create to services + unit of work; no migration unless a unique index needs to become partial on `archived_at IS NULL` (migrations are reviewed SQL applied by hand, so write SQL and ask first).

## Phase 3b - Delete with consequences (decided 2026-12-04, coded)
- The user confirms a delete by typing the name, so records that use the item no longer block it (buildings). The old 409 "Cannot delete: it is used by ..." and the UI text are gone for buildings.
- Deleting a building archives its rooms and their priority rules (same `archived_request_id`); every live slot in those rooms in a non-archived term loses its room and gets an Open "No Room Available" problem (no migration: reason reused). A finalized term is un-finalized. Archived terms are untouched.
- Re-creating the building restores the building and the rooms archived with it (a room whose name is now taken stays archived). Slots stay open in Problem Reports.
- Other resources (departments, employment types, time shifts) keep their guard; each needs its own problem type before it can cascade.
- Users still see "Delete"; the soft delete is for a future SuperAdmin log view (user decision).

## Phase 4 - Import / export format flow
- Export: every export/template button opens a small format picker (CSV or Excel) first.
- Excel: backend (or client) builds a formatted `.xlsx` (header styling, column widths, frozen header, data validation/notes row where useful). Must round-trip into import. Decide library (`openpyxl` on backend vs `exceljs` on client) - recommend backend so import and export share one column spec.
- Import: step 1 choose CSV or Excel; step 2 the existing modal with file picker and drag-and-drop, multi-file; parser per format, one validation/preview path.
- Single shared `ExportButton` / `ImportFlow` in `shared`/`features`; replace per-tab buttons.

## Phase 5 - Authentication and roles
- Login becomes username + password. Add `username` (unique, case-insensitive) to users; migration SQL reviewed by hand; seed/admin setup (`setup.bat`) sets the admin username.
- Role-based access: define roles and permissions matrix first (ADR needed), enforce in backend dependencies, hide UI by role.
- User note (edited backlog, section 4): "Added Configuration to the DB Schema: Update the Flowchart". Interpreted as: users, roles and permissions become configuration data in the database, so the schema docs must show them. Update `.plans/Sched_Matrix_ERD.drawio` (via `make_erd.py`: users.username, roles, permissions/role_permissions, user-role link) and `.plans/Sched_Matrix_Process_Flowcharts.drawio` (login with username, role-based access, new Users and Roles configuration, `/settings` page). Do the diagrams before the migration so the schema is reviewed first.
- Needs the decision list in "Open questions".

## Phase 6 - User settings route and Problem Reports Resolve
- Settings: move `SecurityTab` (Password & Security) out of Configuration into a new `/settings` route. The settings icon beside the profile opens it; user edits their own profile there. Add the module to the process flowchart (`.plans/Sched_Matrix_Process_Flowcharts.drawio`).
- Problem Reports > Resolve: redesign `ResolveModal` with a per-day room timeline: day columns/rows, each block as a time-positioned chip (block name, time range), clash highlighted, clear heading "Blocks using this room". Mobile: stack days vertically.

## Phase 7 - Verification (only now)
- Lint + build + ruff + pyright.
- Then, with the user's OK (hosted agent, state cost per Testing_Policy): visual check at 390 and 1440 of every dialog and Configuration tab, then E2E on simulated data via `scripts\run_e2e.bat`; count `ok:false` rows in `docs/audit/results.jsonl`.

## Open questions
1. Semester/Terms: what does the "workspace" status mean? (answer from code before changing the UI; either explain in a tooltip or rename it)
2. Roles: which roles and what each can do?
3. "Important configuration" for type-to-confirm: which entities?
4. Excel library/location: backend (recommended) or client?
5. Edited backlog received 2026-12-04: the only change versus the first structure is the section 4 note (DB schema + flowchart update, now in Phase 5). Confirm my reading: is "Configuration" a new Users/Roles configuration module, or the existing configuration data being added to the ERD?

## Phase 5 decisions (2026-12-04)
- Roles: SuperAdmin, Admin, Scheduler, Viewer (data in `roles`/`permissions`/`role_permissions`). No users/roles screen yet; a hidden `superadmin` (default password set by setup, never shown) is reserved for future features.
- Recovery is per user (security questions per user, forgot-password asks for the username first).
- Existing admin becomes user `admin` (role Admin). ERD and flowchart (pages 02, 24, 25) already updated; ADR-M13 written. Next: migration SQL for review (not applied by me), then backend, then login UI.
