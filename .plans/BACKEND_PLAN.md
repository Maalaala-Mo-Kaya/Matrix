# Sched Matrix Backend Plan (FastAPI + PostgreSQL)

Draft for `.plans/BACKEND_PLAN.md`. This plan is derived from the mock in `frontend/mock-server/` (handler.ts, configRouter.ts, config.ts, bulk.ts, schedule.ts, engine.ts, problems.ts, tesda.ts, school.ts, schema.ts, db.ts, plugin.ts), the client in `frontend/src/shared/api/` (errors.ts, http/httpApi.ts, config.ts, schedule.ts, types.ts), the backend scaffold, and `.plans/archive/DEVELOPMENT_PLAN.md`, `.plans/archive/PHASE1_FRONTEND_AUTH_SPEC.md` and `SECURITY_FOLLOWUPS.md`. Anything I did not check line by line is marked **verify in slice**.

**Read these first:**

**1. The error shape in DEVELOPMENT_PLAN.md is wrong for this frontend.**
- The plan's Phase 0 says errors look like `{error:{code,message,details}}`.
- The frontend actually reads a flat body: `{ok:false, message, field?, code?, ...extra}`.
- The backend must send the flat shape (see ADR-M02).

**2. The frontend imports its row and DTO types straight from `mock-server/*.ts`.** Examples are `src/shared/api/config.ts` and `src/shared/api/schedule.ts`. B7 has to move these types into `src/shared/api/` before the mock can be retired.

**3. Bulk upload already keeps no staging state on the server.** The browser holds the rows and posts them to `check` and then `import`. In practice this settles O-6 (see ADR-M05).

**4. Smaller scaffold facts:**
- The scaffold's health route is `GET /up`, not `/health`.
- Alembic is not set up yet: there is no `alembic.ini` and no `env.py`.
- `config.py` uses the old `class Config`.

---

## 1. Contract inventory

**Conventions that apply to every endpoint:**
- **Base and session:** the base path is `/api`. Every route except `auth/session`, `auth/login`, `auth/logout`, `GET auth/recovery/questions`, `auth/recovery/verify` and `auth/recovery/reset` needs a session. A missing session returns `401 {ok:false, message:"Not authenticated"}`, and the client then fires `matrix:session-expired`.
- **Error body:** `{ok:false, message, field?, code?, ...extra}`.
  - The client builds `ApiError` from `status`, `data.message`, `data.field` and `data.code`.
  - Any status of 500 or more becomes a generic "server failed" message.
- **Unknown routes:** an unknown path returns `404 {ok:false,message}`. A known path called with the wrong method returns `405 {ok:false,message}`.
- **Bad JSON:** `400 "Request body is not valid JSON."`
- **Field naming:**
  - Config rows travel in **snake_case**, as the DB columns.
  - Hub, schedule and problem DTOs travel in **camelCase**.
  - Request bodies are snake_case everywhere except auth (`resetToken`, `newPassword`) and workspace (`termId`).
- **Body size:** the mock allows 10 KB. Use 2 MB for `bulk/*` and 64 KB for everything else (see risk R8).
- **Headers:** every response sends `Cache-Control: no-store`.

### 1.1 Auth and preferences (`routers/auth.py`)

| Method | Path | Request | 200/204 response | Errors |
|---|---|---|---|---|
| GET | /auth/session | – | `{authenticated: bool, theme: 'system'\|'light'\|'dark'\|null}` (theme is returned even when signed out) | – |
| POST | /auth/login | `{password: string}` | `{ok:true}` + `Set-Cookie: matrix_session=<token>; Path=/; HttpOnly; SameSite=Strict[; Secure]` | 400 bad body; 401 `{ok:false, code:'E1.1'}`; 429 `{ok:false,message}` throttle (new; the client shows the message) |
| POST | /auth/logout | – | 204 + clearing cookie (`Max-Age=0`) | always 204 |
| GET | /auth/recovery/questions | – | `{questions:[{id,text}], lockedUntil: ISO\|null}` (an expired lock reads as null) | – |
| PUT | /auth/recovery/questions | `{questions:[{id?, text, answer}]}`, 1–5 items | `{ok:true, questions:[{id,text}]}`; resets attempts and lock; deletes reset tokens | 400 count, empty text or answer, duplicate id |
| POST | /auth/recovery/verify | `{answers:[{id, answer}]}` | `{ok:true, resetToken}` | 400 bad body; 401 `{ok:false, attemptsLeft, lockedUntil}`. The 3rd failure locks for 5 min (`attemptsLeft:0`). |
| POST | /auth/recovery/reset | `{resetToken, newPassword}` | `{ok:true}`; the token is single-use; every session is deleted | 400 `{ok:false,message}` for an invalid or expired token, or a weak password (8+ chars, a letter and a digit; a weak password keeps the token) |
| PUT | /preferences/theme | `{theme}` | 204 | 400 bad value; 401 |

### 1.2 Hub (`routers/hub.py`)

| Method | Path | Request | Response | Errors |
|---|---|---|---|---|
| GET | /terms | – | `TermListDto {terms: TermDto[] (newest first), workspaceTermId}`. `TermDto = {id, academicYear, semesterTypeId, semesterName, semesterCode, isArchived, label:"AY 2025-2026 · 1st Semester"}` | 401 |
| PUT | /workspace/term | `{termId}` | `TermListDto & {archivedCount}`. Choosing a term newer than the current workspace archives every older non-archived term. | 400; 404 unknown term |
| GET | /dashboard/summary | – | `{counts, activeCounts}` (8 KPI keys) `, blocksPerCourse[{courseId,code,name,programName,count}], setup: SetupCheckDto[8], schedule:{termId, slotCount, openExceptions}` | 401 |

"Newer" means `start_year*100 + semester_types.sort_order`. Setup check keys are `term, buildings, rooms, departments, blocks, subjects, curriculum, faculties`, each with `ok`, `detail` and `warning`. Copy the detail strings from `school.ts dashboardSummary`.

### 1.3 Config (`routers/config.py`, all under `/api/config/`)

**Generic resources:** `semester-types, terms, buildings, tesda-batches, time-shifts, employment-types, departments, courses, blocks, subjects, faculties, rooms, room-priority-rules`

| Method | Path | Response | Errors |
|---|---|---|---|
| GET | /{res} | `{rows: Row[]}` | 404 unknown resource |
| POST | /{res} | **201** `{row}` (+ `placement[]` for tesda-batches and for blocks of a TESDA course) | 400 `{message, field}`; 409 guard (for example "Create a term first.", "Archived terms are read-only.") |
| PUT | /{res}/{id} | `{row}` (+ `placement[]`) | 400; 404 "That record no longer exists."; 409 guard |
| DELETE | /{res}/{id} | 204 | 404; 409 "This record is never deleted. Deactivate it instead." or "Cannot delete: it is used by N x, M y.[ Use Deactivate instead.]" |
| POST | /{res}/{id}/active | `{active: bool}` → `{row}` (+ `placement[]`) | 409 "cannot be deactivated"; 404; **409 `{code:'FACULTY_HAS_SLOTS', slotCount}`** when a teacher with live slots is deactivated |
| GET | /{res}/{id}/usage | `{usage: Record<label, number>}` | 404 |

**Deletable / deactivatable per resource** (from `DEFS`):

| Resource | Delete | Deactivate | Notes |
|---|---|---|---|
| semester-types | yes, if unused | yes | `code` set on create only (stored uppercase, max 3) |
| terms | no | no | guard: archived, or has slots → 409 |
| buildings, time-shifts, employment-types | yes, if unused | no | |
| departments | yes, if unused | yes | |
| tesda-batches | yes; also deletes the batch's slots | no | course and year fixed after create; term = `term_id` or the workspace term |
| courses, blocks, subjects, faculties, rooms | no | yes | |
| room-priority-rules | yes | no | room fixed after create |

**Field rules** (the `field` keys must match the mock exactly):
- `name`, `code`, `title`, `sort_order`, `aliases`
- `academic_year`: `^\d{4}-\d{4}$`, consecutive years
- `semester_type_id`, `start_date`, `end_date`: both blank or both set, with end ≥ start
- `course_id`, `year_level`: checked against the program range
- `start_time`, `end_time`: end > start
- `min_units`, `max_units`: max ≥ min
- `department_id`, `program_id`
- `headcount`: 1–1000 or null
- `shift_mode`: `none|shift|custom`, which maps to `time_shift_id` or `custom_start` and `custom_end`
- `merge_eligible`
- `lecture_units`, `lab_units`: 0–30, not both 0
- `all_semesters`, `semester_type_ids`
- `lecture_room_type_id`, `lab_room_type_id`
- `lecture_sessions`, `lab_sessions`: 1–6 or null
- `employment_type_id`, `levels_taught`: `['all']` or program ids
- `can_teach_all`, `subject_ids`
- `time_windows`: `[{day,start,end}]`, no overlap on the same day
- `building_id`, `room_type_id`, `capacity`: 1–2000
- `room_id`, `day`

**Uniqueness checks:** comparisons use `norm` (trim, collapse whitespace, lowercase).
- **Unique per table:** semester-type name and code, building, shift, employment type, department and room-type names, course code, subject code (spaces ignored) and subject title.
- **Unique within a parent:** course name per department, teacher name per department, room name per building.
- **Unique combinations:** a term by (year, type); a TESDA batch by (term, course, year).

**Special routes:**

| Method | Path | Body | Response | Errors |
|---|---|---|---|---|
| GET | /lookups | – | `{semester_types, departments, programs, courses, time_shifts, buildings, room_types, rooms, employment_types, subjects:[id,code,title,is_active,lecture_units,lab_units], faculties:[id,name,department_id,is_active], unit_rules, workspace_term: TermRow\|null}` | |
| PUT | /programs/{id} | `{min_year, max_year}` | `{row}` | 400 when the range would shrink past a year level used by blocks or batches; 404 |
| GET / PUT | /unit-rules | `{lecture, lab}` (0 < x ≤ 10) | `{rows:[{unit_type, hours_per_unit}]}` | 400 field `lecture` or `lab` |
| POST | /room-types | `{name}` | 201 `{row:{id,name}}` | 400 duplicate |
| POST | /blocks/bulk | `{course_id, year_level, semester_type_id, count:1..50}` | 201 `{rows}` (+ `placement[]`) | 400 `count` when letters run out (A…ZZ = 702) |
| POST | /room-priority-rules/bulk | `{room_id, department_id, days[], start_time, end_time}` | 201 `{rows}` (one per day, all or nothing) | 400 `days` or overlap |
| GET / PUT | /subjects/{id}/priority | `{faculty_ids: string[]}` | `{rows:[{subject_id,faculty_id,rank}]}` (rank order) | 400 duplicate or inactive teacher; 404 |
| POST | /faculties/{id}/depart | `{option:'A'\|'B'}` | `{vacated, regenerate}` | 400; 404 |
| GET | /courses/{id}/curriculum | – | `{versions (effective_year desc), rows}` | |
| POST | /bulk/curriculum/check | `{course_id, effective_year, rows:[{row_id, values:{year_level,semester,code,title,lecture_units,lab_units}, reviewed, use_existing}]}` (max 2000) | `{rows: CheckedRow[], can_save}` | 400 `{message}` for an unknown course |
| POST | /bulk/curriculum/import | same body | `{ok:true, summary:{curriculum_rows,new_subjects,skipped,version_id}}` | 409 "Resolve every flagged row before saving." or a bad effective year |
| POST | /bulk/faculty/check | `{rows:[{row_id, values:{name,department,employment_type,levels,subjects,windows}, reviewed}]}` | `{rows, can_save}` | |
| POST | /bulk/faculty/import | same | `{ok:true, summary:{teachers, incomplete}}` | 409 |

**Shapes used above:**
- `CheckedRow = {row_id, values, flags:[{badge, severity:'block'|'review'|'info', message, field?}], ready, reviewed, use_existing, match_id}`.
- **Curriculum badges:** Needs Input, Incorrect Data, Duplicate in File, Code-Title Mismatch, Semester Not Offered, Duplicate Code, Matching Title Found, Curriculum Row Exists.
- **Faculty badges:** Needs Input, Unknown Department, Unknown Employment Type, Unknown Subject, Incorrect Data, Incorrect Time Window, Duplicate in File, Duplicate Teacher, Incomplete.
- `PlacementSummary = {status:'placed'|'released'|'archived'|'waiting', batchId, placedClasses, movedSlots, problems, clearedSlots}`.

### 1.4 Schedule and problems (`routers/schedule.py`, `routers/problems.py`)

Every one of these acts on the **workspace term**.

| Method | Path | Body | Response | Errors |
|---|---|---|---|---|
| GET | /schedule | – | `ScheduleViewDto {term, slots: ScheduleSlotDto[], generatedAt, finalizedAt, openExceptions, exceptionsByReason[{reason,count}]}` | |
| GET | /schedule/prerequisites | – | `{missing: SetupCheckDto[]}` | |
| POST | /schedule/generate | `{confirm_overwrite: bool}` | `{ok:true, summary:{slotCount, lockedKept, placedClasses, newExceptions, openExceptions, durationMs}}` | 409 `NO_TERM`; 409 `TERM_ARCHIVED`; 409 `SCHEDULE_EXISTS` + `slotCount`; **422 `E3.1` + `missing[]`** |
| GET | /schedule/validate | – | `{ok, violations: string[]}` | |
| GET | /schedule/terms | – | `{terms:[{term, slotCount, openExceptions, generatedAt, finalizedAt}]}` | |
| GET | /schedule/problems | – | `ProblemsViewDto {term, hasSchedule, finalizedAt, items: ProblemItemDto[], unassignedSlots}` | |
| GET | /schedule/problems/options/{kind}/{id} | – | `ResolveOptionsDto {kind, targetId, label, subjectCode, sessionType, headcount, units, multiDay, defaults:{days,start,end,roomId,facultyId}, teachers[], rooms[], joinable[]}` | 404 (a plain message) |
| POST | /schedule/problems/assign | `{exception_id?\|entry_id?, mode:'place'\|'join', days?, start?, end?, room_id?, faculty_id?, join_entry_id?, confirm_override?}` | `{ok:true, overridden, resolved}` | 400 with field `start`, `end`, `days`, `room_id`, `faculty_id` or `join_entry_id`; **409 `OVERRIDE_WARNINGS` + `warnings[{kind,message}]`**; 409 `TERM_ARCHIVED`; 404 |
| POST | /schedule/problems/auto-fill | – | `{ok:true, filledSlots, filledClasses, stillOpen}` | 409 |
| POST | /schedule/problems/finalize | `{confirm_open: bool}` | `{ok:true, finalizedAt, open}` | 409 "Generate a schedule first"; **409 `OPEN_PROBLEMS` + `open`**; 409 `TERM_ARCHIVED` |

**DTO field lists:**
- `ScheduleSlotDto` (copy from `schedule.ts`): `id, subjectId, subjectCode, subjectTitle, sessionType, units, blockId, blockName, courseCode, yearLevel, roomId, roomName, buildingName, facultyId, facultyName, day, start, end, mergedGroupId, mergedWith[], isBorrowed, standbyRoomName, isLocked`.
- `ProblemItemDto`: `id, reason, detail, createdAt, subjectId, subjectCode, subjectTitle, sessionType, blockId, blockName, entryId, slot{day,start,end,roomName}|null, fix:'auto'|'manual'|'setup'`.

---

## 2. Data model (Postgres)

**Conventions:**
- **Keys and text:** primary keys are `uuid` (see ADR-M03). Text columns are `text`, not `varchar`.
- **Time types:** times of day are `time`, sent to the client as `"HH:MM"`; dates are `date`; timestamps are `timestamptz`.
- **Enumerations:** small enumerations are `text` + `CHECK`, not PG enums, so later changes stay simple. This covers day `Mon..Sat`, `session_type lecture|lab`, exception `status Open|Resolved`, and theme.
- **Foreign keys:** they default to `ON DELETE RESTRICT`, which enforces the Delete/Deactivate policy as defense in depth.
- **Indexes:** every FK column gets an index.
- **Normalized names:** the app stores normalized text (trimmed, whitespace collapsed), so uniqueness is `UNIQUE INDEX ... (lower(name))`.

### 2.0 Archive instead of delete (user rule, 2026-11-30; ADR-M07)

In production, the app never deletes a row. A "delete" archives the row instead. The tables below are edited by this rule:

- **Every business table** gets `archived_at timestamptz NULL` and `archived_request_id uuid NULL`. The request ID links the archive to its `data_change_logs` row once B8 is built.
  - Normal reads add `WHERE archived_at IS NULL`.
  - Usage counts and the Delete/Deactivate checks ignore archived rows.
  - A restore endpoint can come later without a schema change.
- **`DELETE /api/config/{res}/{id}` keeps its contract** (204, same 409 rules), but it now sets `archived_at`.
  - The rule "delete only when nothing refers to it, otherwise deactivate" still applies.
  - Deleting a TESDA batch archives the batch and its slots in one transaction.
- **Unique constraints become partial unique indexes** `... WHERE archived_at IS NULL`, so a name or code can be reused after its old row is archived.
- **Link tables get a surrogate key.** This covers `subject_semesters`, `faculty_levels`, `faculty_subjects`, `subject_teacher_priority` and `faculty_time_windows`.
  - Each gets an `id uuid PK`, with the old composite key kept as a partial unique index on live rows.
  - "Replace the set on save" archives the old rows and inserts the new ones, so earlier qualifications, levels, priorities and windows are kept.
- **Schedule:** Re-Generate, placement release and Auto-Fill **archive** the unlocked `schedule_entries` and the cleared open `schedule_exceptions` instead of deleting them, so every earlier run can be looked at again. Exceptions that get resolved keep their `resolved_at` as before.
- **Security records are marked, not deleted:**
  - `sessions`: `revoked_at` (logout, password reset); expired rows are just ignored.
  - `reset_tokens`: `used_at` / `revoked_at`.
  - `security_questions`: `archived_at` when the questions are replaced.
  - These stay small, because there is a single admin.
- **Not affected:**
  - `is_active` (Deactivate) still means "kept and visible, but not used by the engine".
  - `academic_terms.is_archived` still means "past term, read-only" (the Archives screen). Archiving a term as a delete is not offered, since terms were never deletable.
- **Log tables** are append-only. They have no archive column; the app has no update or delete path for them.
- **FK behaviour:** all FKs are `ON DELETE RESTRICT`. The earlier `CASCADE` / `SET NULL` rules are replaced by service-level archiving. RESTRICT then only fires if someone hard-deletes in SQL.
- **Development exception:** hard deletes are fine in development only. That covers `alembic downgrade`, a dev reset script and test data. No app code path issues `DELETE`, and B2 adds a ruff/grep gate that flags `delete(` in `app/services`.

### 2.1 Auth and app state

| Table | Columns / constraints |
|---|---|
| `admin_account` (one row) | `id smallint PK CHECK (id=1)`, `password_hash text NOT NULL` (argon2id), `theme text NULL CHECK in (system,light,dark)`, `recovery_attempts smallint NOT NULL DEFAULT 0 CHECK ≥0`, `recovery_locked_until timestamptz NULL`, `login_failures smallint NOT NULL DEFAULT 0`, `login_blocked_until timestamptz NULL`, `password_changed_at timestamptz` |
| `security_questions` | `id uuid PK`, `position smallint`, `text text NOT NULL CHECK <> ''`, `answer_hash text NOT NULL` (argon2id over the NFKC + whitespace-collapsed + lowercased answer) |
| `sessions` | `token_hash text PK` (SHA-256 of the cookie token), `created_at`, `last_seen_at`, `expires_at`; index on `expires_at` |
| `reset_tokens` | `token_hash text PK`, `created_at`, `expires_at` (+10 min); deleted on use, on a new verify, on a lock and on a question change |
| `app_state` (one row) | `id smallint PK CHECK (id=1)`, `workspace_term_id uuid NULL FK academic_terms ON DELETE SET NULL` |

### 2.2 Reference and academic structure

| Table | Columns / constraints |
|---|---|
| `semester_types` | `id, name, code UNIQUE, sort_order smallint CHECK 1..99, aliases text NOT NULL DEFAULT '', is_active`; unique `lower(name)` |
| `academic_terms` | `id, academic_year text CHECK ~'^\d{4}-\d{4}$', semester_type_id FK, is_archived bool, finalized_at timestamptz NULL, created_at`; `UNIQUE(academic_year, semester_type_id)` |
| `buildings`, `room_types`, `departments(+is_active)` | `id, name`; unique `lower(name)` |
| `time_shifts` | `id, name, start_time, end_time, CHECK end_time > start_time` |
| `employment_types` | `id, name, min_units, max_units, CHECK 0 ≤ min ≤ max ≤ 99` |
| `programs` | `id, name UNIQUE, min_year, max_year, CHECK 1 ≤ min ≤ max ≤ 20`. Seeded SHS 11–12, College 1–4, TESDA 1–3. TESDA is found by name, as in the mock. |
| `courses` | `id, code UNIQUE CHECK ~'^[A-Z][A-Z0-9-]*$', name, department_id FK, program_id FK, is_active`; unique `(department_id, lower(name))` |
| `blocks` | `id, course_id FK, year_level, semester_type_id FK, letter CHECK ~'^[A-Z]{1,2}$', name, headcount int NULL CHECK 1..1000, merge_eligible, time_shift_id FK NULL, custom_start, custom_end, is_active`. `UNIQUE(course_id, year_level, semester_type_id, letter)`. Checks: not both a shift and custom times; `(custom_start IS NULL) = (custom_end IS NULL)`; `custom_end > custom_start`. |
| `subjects` | `id, code, title, lecture_units, lab_units CHECK 0..30 AND NOT (lec=0 AND lab=0), all_semesters, lecture_room_type_id FK NULL, lab_room_type_id FK NULL, lecture_sessions, lab_sessions CHECK NULL or 1..6, department_id FK NULL, is_active`. Unique `upper(replace(code,' ',''))` and unique `lower(title)`. |
| `subject_semesters` | `(subject_id, semester_type_id) PK` |
| `unit_rules` | `unit_type text PK CHECK in (lecture, lab)`, `hours_per_unit numeric(4,2) CHECK >0 AND ≤10`; seeded lecture 1, lab 3 (O-5; **verify the lab value in slice** against `seed.json`) |
| `curriculum_versions` | `id, course_id FK, effective_year smallint CHECK 1990..2100`, `UNIQUE(course_id, effective_year)` |
| `curriculum` | `id, version_id FK, subject_id FK, year_level, semester_type_id FK`, `UNIQUE(version_id, subject_id, year_level, semester_type_id)` |
| `tesda_batches` | `id, term_id FK, course_id FK, year_level, start_date, end_date`. `CHECK ((start_date IS NULL) = (end_date IS NULL))`, `CHECK end_date ≥ start_date`, `UNIQUE(term_id, course_id, year_level)`. |

### 2.3 Faculty and rooms

| Table | Columns / constraints |
|---|---|
| `faculties` | `id, name, department_id FK NULL, employment_type_id FK NULL, teaches_all_levels bool, can_teach_all bool, is_active`; unique `(department_id, lower(name)) WHERE department_id IS NOT NULL` |
| `faculty_levels` | `(faculty_id, program_id) PK` |
| `faculty_subjects` | `(faculty_id, subject_id) PK` (the plan called this `faculty_preferred_subjects`, but it holds qualifications; O-1) |
| `faculty_time_windows` | `id, faculty_id FK ON DELETE CASCADE, day, start_time, end_time, CHECK end > start` (overlap is checked in the service) |
| `subject_teacher_priority` | `(subject_id, faculty_id) PK, rank smallint CHECK ≥1, UNIQUE(subject_id, rank)` |
| `rooms` | `id, building_id FK, name, room_type_id FK, capacity CHECK 1..2000, is_active`; unique `(building_id, lower(name))` |
| `room_priority_rules` | `id, room_id FK, department_id FK, day, start_time, end_time, CHECK end > start`; index `(room_id, day)` |

### 2.4 Schedule

| Table | Columns / constraints |
|---|---|
| `schedule_entries` | `id, term_id FK, subject_id FK, block_id FK, room_id FK NULL, faculty_id FK NULL, session_type, day, start_time, end_time CHECK end > start, merged_group_id uuid NULL` (no FK; a group is not a table), `is_borrowed bool, standby_room_id FK NULL, is_manual_override bool, batch_id FK NULL ON DELETE CASCADE, created_at`. **`CHECK (is_borrowed = (standby_room_id IS NOT NULL))`**. Indexes: `(term_id)`, `(term_id, faculty_id)`, `(term_id, room_id)`, `(block_id)`, `(batch_id)`, `(merged_group_id)`. **No exclusion constraint**, because Confirm Override deliberately allows clashes. |
| `schedule_exceptions` | `id, term_id FK, status CHECK, reason CHECK in the 6 EXCEPTION_REASONS, subject_id FK NULL, block_id FK NULL, session_type NULL, detail text NOT NULL DEFAULT '', created_at, entry_id uuid NULL FK schedule_entries ON DELETE SET NULL, resolved_at`, `CHECK ((status='Resolved') = (resolved_at IS NOT NULL))`; index `(term_id, status)` |

There are **no upload staging tables** (ADR-M05).

### 2.6 Request and data logs (built in B8, designed now)

The user wants a log of every API request. B0 already gives each request a `request_id` (middleware, also sent back as `X-Request-ID`) so B8 only has to add the tables and writes.

| Table | Columns / constraints |
|---|---|
| `api_request_logs` | `id bigint identity PK, request_id uuid UNIQUE, occurred_at timestamptz, method text, path text, route text NULL, status smallint, duration_ms int, authenticated bool, client_ip inet NULL, user_agent text NULL, error_code text NULL`; index `(occurred_at)` |
| `data_change_logs` | `id bigint identity PK, request_id uuid NULL FK api_request_logs(request_id) ON DELETE SET NULL, occurred_at, action text CHECK in (create, update, delete, activate, deactivate, generate, assign, auto_fill, finalize, place, depart, import, archive, login, logout, recovery), table_name text, record_id text NULL, term_id uuid NULL, before jsonb NULL, after jsonb NULL, summary text`; indexes `(table_name, record_id)`, `(term_id, occurred_at)` |

Never stored: request bodies of auth routes, passwords, recovery answers, reset tokens, session tokens or cookies. Logs are append-only (no update/delete from the app), with a retention setting for pruning.

### 2.5 Where the mock's JSON differs from this schema, and how the DTO layer bridges it

| Mock JSON | DB | DTO bridge (`app/schemas/*` + `app/services/*`) |
|---|---|---|
| String ids `st-1`, `b-xxxx` | uuid | `str(uuid)` on output; a path id that is not a uuid returns 404 "That record no longer exists." |
| `subject.semester_type_ids[]` | `subject_semesters` | aggregated with `array_agg` on read; replaced on write. Empty when `all_semesters`. |
| `faculty.levels_taught: ['all'] \| program ids` | `teaches_all_levels` + `faculty_levels` | `['all']` ↔ the flag |
| `faculty.subject_ids[]`, `time_windows[]` | `faculty_subjects`, `faculty_time_windows` | aggregated; windows ordered by day, then start (the mock keeps input order, so the shown order may change slightly) |
| `curriculum.course_id` | derived from `curriculum_versions` | added through a join |
| `recovery_state`, `sessions`, `reset_tokens` | columns and tables in 2.1, hashed | never exposed |
| `workspace.term_id` | `app_state` | same fallback as the mock: if the stored term is missing, use the newest |
| block input `shift_mode` | not stored | input only; the output row has the three columns |
| `hours_per_unit` number | `numeric(4,2)` | **must leave as a JSON number** (Pydantic v2 writes `Decimal` as a string by default, so declare `float`) |
| ISO timestamps `...sssZ` | `timestamptz` | one serializer that writes `YYYY-MM-DDTHH:MM:SS.mmmZ` in UTC, matching JS `toISOString()` |
| `time` "HH:MM" | `time` | `HHMM` annotated type: parses `^([01]\d\|2[0-3]):[0-5]\d$` and formats `%H:%M` |
| snake_case config rows vs camelCase schedule DTOs | – | two Pydantic base classes: `SnakeModel` and `CamelModel` (`alias_generator=to_camel`, serialize by alias) |

---

## 3. Module layout, auth and errors

```
backend/
  main.py                     app factory: routers, middleware, exception handlers
  alembic.ini, app/migrations/env.py (async), versions/
  app/config.py               Settings (pydantic-settings v2 SettingsConfigDict): DATABASE_URL, ALLOWED_ORIGINS,
                              COOKIE_SECURE, SESSION_TTL_HOURS, ENV; no defaults for secrets
  app/database.py             engine, sessionmaker, get_db (one transaction per request: `async with session.begin()`)
  app/core/errors.py          ApiProblem(status, message, field=None, code=None, **extra) + handlers
  app/core/types.py           HHMM, IsoDate, Text (trim+collapse), OptInt, Day, SessionType literals
  app/core/security.py        argon2id hash/verify (in threadpool), token gen + sha256, answer normalizer
  app/core/deps.py            require_session, workspace_term, guard_not_archived
  app/core/middleware.py      Origin check (CSRF), body-size limit, no-store + security headers
  app/models/*.py             SQLAlchemy 2.x typed mapped classes (one module per area: auth, reference, academic, faculty, schedule)
  app/schemas/*.py            Pydantic request/response DTOs (SnakeModel / CamelModel)
  app/routers/                health, auth, hub, config, bulk, schedule, problems
  app/services/               auth, hub (terms/dashboard/setup checks), config (generic CRUD table + specials),
                              usage, bulk, schedule (generate/view/validate), problems, tesda, departure
  app/engine/                 PURE: snapshot.py (dataclasses), rules.py (version, dayPatterns, teacherGroups, loads,
                              blockWindow, canTeach...), engine.py (run_engine), validator.py (independent)
  app/engine/loader.py        DB -> Snapshot; Snapshot diff -> INSERT/UPDATE/DELETE (the only DB-aware engine file)
  app/cli.py                  init-admin, seed-sample --sql-out, export-snapshot (parity)
  tools/parity/               run_ts_engine.mjs + compare.py (dev only)
```

**Config CRUD design:**
- One `ResourceDef` table in `services/config.py` mirrors the mock's `DEFS`: model, deletable, deactivatable, build/validate, guard and usage queries. Routes are explicit FastAPI paths, so the OpenAPI docs stay readable. This is a real abstraction because there are 13 resources (well past the rule of three).
- Each resource has its own Pydantic input model.
- Business rules are checked in the service and raise `ApiProblem(400, msg, field=...)`. Examples are existence of references, uniqueness, overlap, year range and block letters.
- DB unique violations (`IntegrityError` with a constraint name) map to the same field message. This is the backstop for races.

**Errors (ADR-M02):**
- The handlers cover `ApiProblem`, `RequestValidationError` and `HTTPException` (404/405). Each returns `{ok:false, message, field?, code?, ...extra}`.
- `RequestValidationError` → **400** with the *first* error. `field` = the last element of `loc`; `message` comes from a label map ("{Label} is required.", "must be a whole number.", "must be between a and b."). FastAPI's default `{detail:[...]}` 422 shape must never reach the client.
- The only 422 is the domain code `E3.1`.
- Unhandled exceptions → `500 {ok:false, message:"Internal error"}`. They are logged without request bodies.

**Auth and session (ADR-M04):**
- **Passwords:** argon2id through `argon2-cffi`. Verify in `run_in_threadpool`. Reject passwords over 256 chars before hashing.
- **Login:**
  1. Lock the `admin_account` row `FOR UPDATE` and check `login_blocked_until`.
  2. Verify the password.
  3. On failure, increment `login_failures`. After 5 failures, block with exponential backoff (30 s, doubling, capped at 15 min) and return 429. On success, reset the counter.
  4. Create a session: 32-byte `secrets.token_urlsafe`; store only its sha256.
- **Session check:** `require_session` looks up the hash with `expires_at > now()`. It bumps `last_seen_at` at most every 5 min. The idle timeout is configurable.
- **Clean-up:** expired rows are deleted on login.
- **Recovery verify:** in one transaction:
  1. Lock the row and treat an expired lock as `attempts=0`.
  2. If still locked, return 401 with `lockedUntil`.
  3. Verify *every* answer, with no short-circuit.
  4. On success, reset attempts, delete old tokens and issue a new token (store its hash, valid 10 min).
  5. On failure, increment; the 3rd failure sets `locked_until = now + 5 min`, sets attempts to 0 and deletes the tokens.
- **Questions GET:** pure read. An expired lock reports `lockedUntil: null`; it does not write.
- **Reset:** checks the lock as well (SECURITY B2), and the token hash + expiry. A weak password returns 400 and keeps the token. On success: new hash, delete the token, delete **all** sessions.
- **CSRF:**
  - The cookie is `SameSite=Strict`.
  - Middleware rejects POST/PUT/DELETE whose `Origin` is not in `ALLOWED_ORIGINS`. The Vite proxy keeps the browser's Origin (`http://localhost:5173`) while `changeOrigin` rewrites Host, so compare against the allow-list, **not** against Host.
  - A request with no Origin is rejected unless `ENV=dev`.
- **Cookie flags:** `Secure` is controlled by `COOKIE_SECURE`. It is false for `http://localhost` dev and true for any LAN or TLS deployment (O-2).
- **No secrets in code or seeds:** `init-admin` asks for the password and the questions and answers with `getpass` and writes the hashes.

---

## 4. Engine port strategy (ADR-M06)

1. **Pure module.** `app/engine/` takes a frozen `Snapshot`: dataclasses of blocks, courses, programs, subjects, subject semesters, curriculum, versions, rooms, priority rules, faculties (+levels, skills, windows), employment types, unit rules, batches, the term's existing entries and the term. It returns `EngineResult(entries, exceptions, placed_items, moved_slots)` with the same semantics as `engine.ts`.
   - **Inputs:** times are converted to minutes in the loader, and `hours_per_unit` to `float`, to keep the IEEE arithmetic of `Math.ceil(hours*60/sessions/30)*30` identical.
   - **Ids:** generated with an injected `new_id` (`uuid.uuid7` in production, a counter in parity runs). Python 3.14 has `uuid.uuid7()`.
2. **Mechanical port, function by function:**
   - `dayPatterns`, `Busy` (dict of lists), `curriculumVersionFor`, `teacherGroups`, `teacherLoads`, `blockWindow`, `placeItem` (candidate time scoring → room candidates with own-priority / movable / borrowedFrom ordering → standby spare → teacher order → move borrowed rows), and the queue merge loop (`deque` + index removal).
   - Compound JS comparators become Python tuple sort keys. Both sorts are stable.
   - Identity checks (`ranked.includes(f)`) become id sets.
3. **String collation (risk R3).** `engine.ts` sorts with `localeCompare`, which is ICU collation, and Python's `<` compares code points. Order of steps:
   1. As a small prep commit in B4 (on the mock), replace `localeCompare` in `engine.ts` with a shared `cmpText(a,b)` = compare `(a.toLowerCase(), a)`.
   2. Use the same key in Python.
   3. Then diff.

   `problems.ts` sorts that are UI-only (numeric block names) use a natural-sort key in Python; they are not parity-critical.
4. **Service wrapper, one transaction per operation:**
   1. `pg_advisory_xact_lock(hashtext('schedule:'||term_id))` serializes generate, placement, auto-fill and assign for the term.
   2. Load the snapshot.
   3. Run Re-Generate clearing in memory: keep locked slots and Faculty Departure exceptions.
   4. Run the engine.
   5. Write a diff: delete unlocked entries and clearable open exceptions for the term, update moved rows, bulk-insert new rows, and set `finalized_at = NULL`.
   6. Commit.

   Any exception rolls back, so the old schedule survives (D3.6). Generate stays idempotent: a re-run with the same inputs yields the same schedule shape, and locked rows are untouched. `durationMs` is measured around the engine.
5. **Validator.** `validator.py` is ported from `validateSchedule` and shares only time parsing with the engine. It is exposed at `GET /schedule/validate`.
6. **Parity check (dev only, not a test suite):**
   1. `cli export-snapshot --term <id> > snap.json` writes the DB snapshot in the mock's `SchoolData` JSON shape, with uuids as strings and locked-only entries.
   2. `tools/parity/run_ts_engine.mjs` imports `frontend/mock-server/engine.ts` (Node type stripping, or `npx tsx`), runs `runEngine` with a counter `newId` and fixed `now`, and writes `ts_out.json`.
   3. The Python engine runs on the same file and writes `py_out.json`.
   4. `compare.py` diffs on **natural keys**: (block name, subject code, session type, day, start, end, room, teacher, borrowed, standby) for entries, and (reason, block, subject, type) for exceptions. It also runs the Python validator on both outputs.

   **Pass:** an identical multiset on the seed school, 0 violations, and the same exception counts. The changelog baseline is 59 slots, 0 violations and 3 No Room Available on seed v3. Repeat for TESDA placement (`onlyBlockIds`) and with locked slots present.

---

## 5. Ordered slices

Each slice is its own worktree branch (`feat/backend-bN-...`), merged `--no-ff` one at a time. **Gates for every slice:** `uv run ruff check`, `uv run ruff format --check`, `uv run pyright` (strict on `app/engine`, basic elsewhere), plus the frontend `tsc`/build when it is touched.

**DB-approval checkpoint (every slice that changes the DB):**
1. Generate with `alembic revision --autogenerate`, then hand-edit it.
2. Run `uv run alembic upgrade <prev>:<new> --sql > .plans/sql/BN_<name>.sql`.
3. **Show the SQL to the user and wait for approval.**
4. Only then run `alembic upgrade head`.
5. Seeds and sample data follow the same rule. Every seed command has `--sql-out` and is applied only after approval.
6. Downgrades also get `--sql` output.

Optional test locations (not required) are listed per slice.

| Slice | Scope | Files | DB checkpoint | Exit criteria | Optional tests |
|---|---|---|---|---|---|
| **B0 Foundations** | Settings v2, async Alembic init, error envelope + handlers, core types, middleware (Origin, body size, headers), **full baseline schema** (section 2) in one migration, reference seed data migration (semester types 1/2/S with aliases, unit rules, programs) with `ON CONFLICT DO NOTHING`, `GET /api/health` (keep `/up`), deps `argon2-cffi`, dev deps ruff + pyright | `pyproject.toml`, `uv.lock`, `alembic.ini`, `app/migrations/env.py`, `versions/0001_baseline.py`, `0002_reference_seed.py`, `app/config.py`, `app/database.py`, `app/core/*`, `app/models/*`, `main.py`, `.env.sample` (ALLOWED_ORIGINS, COOKIE_SECURE, ENV, SESSION_TTL_HOURS) | **CP0a:** baseline DDL SQL. **CP0b:** reference seed SQL. Also check that `alembic downgrade base --sql` is clean. | Upgrade, downgrade and upgrade again run clean; seeds run twice with no change; ruff + pyright green; unknown route → `404 {ok:false}` | `tests/test_migrations.py` |
| **B1 Auth + Hub** | All of 1.1 and 1.2; `cli init-admin` (getpass: password + 1–5 questions); setup checks service (shared later by prerequisites) | `routers/auth.py, hub.py`, `services/auth.py, hub.py`, `core/security.py, deps.py`, `schemas/auth.py, hub.py`, `cli.py` | **CP1:** the `init-admin` SQL with hashes redacted (`--sql-out`); no schema change expected | Through the Vite proxy (`API_URL=http://127.0.0.1:8002`): login, wrong password E1.1, 3 bad recovery attempts → lock that survives a reload, reset → old sessions gone, theme saved, term bar + archive cascade, dashboard counts match `SELECT count(*)` | `tests/test_auth.py` (lockout clock), `test_hub.py` |
| **B2 Config CRUD** | Generic 13 resources + usage + active + every special route except bulk, depart and placement (wired in B6; until then the `placement` key is absent, which the client tolerates as `placement?.[0] ?? null`) | `routers/config.py`, `services/config.py, usage.py`, `schemas/config.py` | **CP2:** `cli seed-sample --from frontend/mock-server/seed.json --sql-out` (school tables only, ids remapped to uuid, **no auth data**); apply after approval | Every config tab works in the UI; field errors land on the right inputs; delete/deactivate notices match; archived-term guard holds; duplicate rules hold under concurrent double-submit (the IntegrityError mapping) | `tests/test_config_<resource>.py` |
| **B3 Bulk uploads** | `check` and `import` for curriculum and faculty; import re-runs check **inside** the transaction and is all or nothing; 2 MB limit | `routers/bulk.py`, `services/bulk.py`, `schemas/bulk.py` | none (no DDL) | Curriculum CSV → staging → resolve → save; re-importing the same file flags Curriculum Row Exists / Duplicate Teacher, so a blind retry cannot save twice | `tests/test_bulk.py` (one fixture per badge) |
| **B4 Engine + Generate/Validate** | Prep commit to the mock (`cmpText`); `app/engine/*`; loader + diff writer; `/schedule`, `/prerequisites`, `/generate`, `/validate`, `/terms`; parity tools | `app/engine/*`, `services/schedule.py`, `routers/schedule.py`, `schemas/schedule.py`, `tools/parity/*`, `cli.py export-snapshot`, `frontend/mock-server/engine.ts` (comparator only) | none expected. If indexes need tuning: **CP4** | Parity passes (section 4.6); Generate / Re-Generate keeps locked slots; SCHEDULE_EXISTS and E3.1 behave in the UI; validator shows 0 violations; seed generation takes seconds (the 60 s stress target is Phase 9) | `tests/engine/test_rules.py`, `test_engine_reasons.py`, Hypothesis + validator |
| **B5 Problems** | view, options, assign (place, join, move, `OVERRIDE_WARNINGS`), auto-fill, finalize (O-4 assumption) | `services/problems.py`, `routers/problems.py`, `schemas/problems.py` (reuse `engine/rules.py`) | none | Every Problem Reports path from the changelog repeats in the UI; the validator reports exactly the overrides the user confirmed | `tests/test_problems.py` |
| **B6 TESDA placement + departure** | `services/tesda.py` (`place_batch`, `batches_for_block`) hooked after tesda-batch create, update and active, block create, update, bulk and active, inside the **same transaction** as the config write; `faculties/{id}/depart` (A/B; B returns `regenerate:true` and the client calls generate, as in the mock); deleting a batch cascades to its slots | `services/tesda.py, departure.py`, edits to `services/config.py` | none | Release, waiting, placed and forced borrowed move to standby all repeat; departure A logs exceptions; B followed by Re-Generate leaves 0 violations | `tests/test_tesda.py`, `test_departure.py` |
| **B7 Switch-over** | Move the DTO and row types from `mock-server/*.ts` into `src/shared/api/types/*`; `frontend/.env` gets `API_URL=http://127.0.0.1:8002`; `run.bat` starts Postgres check → `uv run alembic upgrade head` (refuses if a revision is pending unapproved: it prints `alembic current` / `heads` and stops) → `uv run fastapi dev main.py --port 8002 --host 127.0.0.1` → `npm run dev`; keep the mock plugin as an opt-in (`API_URL` unset) until the user retires it; README updates | `frontend/src/shared/api/**`, `frontend/.env.sample`, `run.bat`, `backend/README.md` | none | A full manual pass on the backend (login → config → generate → problems → finalize → archives CSV); no imports from `mock-server/` left in `src/`; prod bundle check still clean | – |
| **B8 Request and data logs** (user requirement, 2026-11-30) | Middleware writes one `api_request_logs` row per API request (method, route, status, duration, request id, signed-in flag, client IP, error code). Services write `data_change_logs` rows for every create, update, delete, deactivate, generate, assign, auto-fill, finalize and placement, with before/after JSON. Secrets are never logged (no auth bodies, passwords, answers, tokens or cookies). A retention setting and a read-only log view follow. | `app/core/middleware.py`, `app/services/audit.py`, `models/logs.py`, every write service | **CP8:** the log tables' DDL SQL | Every request in a manual pass appears in `api_request_logs`; every config/schedule change appears in `data_change_logs` linked by `request_id`; no secret appears in either table | `tests/test_logs.py` |

**Responsive and mobile:** nothing changes in the UI, because the API shapes are identical. Payload sizes matter on mobile, though:
- `GET /schedule` returns every slot with names already joined.
- Keep the view query to one SQL round trip with joins.
- Enable GZip middleware for responses over 1 KB.
- Re-check the 375 px pages in B7 only for loading states caused by real latency, such as the argon2 delay at login.

---

## 6. Risks, edge cases and open questions

**Questions to answer before B0:**

| ID | Question | Recommended default |
|---|---|---|
| **O-1** | Table and column names: accept section 2? Notable choices are `faculty_subjects` (not `faculty_preferred_subjects`), `admin_account` (one row), `app_state`, and no `recovery_key`. | Accept section 2 |
| **O-2** | One PC (localhost) or a LAN server? This decides `COOKIE_SECURE`, `ALLOWED_ORIGINS`, whether FastAPI serves the built SPA later, and whether per-IP throttling matters. | Localhost now; a LAN server needs TLS + `Secure` |
| **O-4** | Finalize = `finalized_at` stamp, cleared by Generate, overrides, Auto-Fill and placement. Does it also **block** Re-Generate or config edits? | Keep the mock's behaviour (stamp only, no lock) |
| **O-6** | Staging lives in the client (stateless check/import). Accept, and drop "resume an unfinished batch" from Phase 7? | Accept (ADR-M05) |
| **O-5** | Lab hours per unit, and Mon–Sat. | Seed matches the mock (**verify in slice**) |
| **N-1** | IDs become uuid. Accept that `seed-sample` remaps the mock ids? | Yes (ADR-M03) |
| **N-2** | Error envelope: the flat frontend shape replaces DEVELOPMENT_PLAN's nested one. | Yes (ADR-M02) |
| **N-3** | Block names can collide across courses (course `CS` year 12 and course `CS1` year 2 both give `CS12…`). The mock does not check. Add a 400 on a colliding name? | Add the check (a small new rule) |
| **N-4** | Departure Option B is two requests (depart, then generate), as in the mock. The plan said "same transaction". If generate fails, Option A's state stays, which is valid. Accept? | Accept; keep the contract |
| **N-5** | Login throttling returns 429 with a message. The client treats it as an unexpected error and shows `message`. Accept, or add a small client branch in B7? | Small client branch in B7 |
| **N-6** | CSRF: Origin allow-list only, or also a custom header (needs a one-line `httpApi` change)? | Origin + SameSite=Strict |

**Risks and edge cases:**
- **R1 Contract drift.** The frontend parses loosely, so a renamed field fails silently. Mitigation: B7 moves the types, and each slice checks its JSON against the mock response for the same seed (record mock responses with a scratch script).
- **R2 Validation wording.** Pydantic messages differ from the mock's. Only `field` is load-bearing; keep the wording close through the label map.
- **R3 Collation and ordering.** See section 4.3. Also, JS `toISOString` vs Python `isoformat`: one serializer.
- **R4 Concurrency.** The mock serialized every request. Postgres does not. Use a per-term advisory lock for schedule mutations, `FOR UPDATE` on the admin row for auth counters, and unique constraints as the backstop.
- **R5 Idempotency.** Generate: same inputs, same result. Placement: clears then re-places. Bulk import: the re-check blocks duplicates. Assign: a double-submit creates a second locked row only if the user confirms twice; the 409 warnings catch clashes, so that is acceptable.
- **R6 Decimal output.** `hours_per_unit` and the timestamps (section 2.5).
- **R7 Dangling `entry_id`.** Re-Generate deletes vacated unlocked slots. `ON DELETE SET NULL` keeps the mock's fallback (the problem becomes "manual").
- **R8 Body size.** 2000 bulk rows exceed the mock's 10 KB limit. The backend uses 2 MB on `bulk/*`. **Verify in slice** how the in-browser mock handled this.
- **R9 Archived terms.** The mock guards only terms, batches and schedule writes. Global config tables are school-wide and stay editable while an archived term is in view. Keep this, and record it as intended.
- **R10 Performance.** The engine is O(items × times × rooms × teachers) in pure Python. That is fine for the seed. The stress school (≤ 60 s) is measured in Phase 9; if needed, pre-index the `Busy` lists by day.
- **R11 Event loop blocking.** argon2 and the engine are CPU-bound. Run them in the threadpool so `/health` and other requests stay responsive.
- **R12 Windows dev.** Use `127.0.0.1`, not `localhost` (see local env notes). `fastapi dev` reloads drop in-flight generates; that is acceptable.

---

## ADRs (proposed; save to `C:\Users\Admin\Documents\Neocortex\20_Semantic_Core\Decisions\` after the user approves)

Use the vault's decision frontmatter (`type: decision`, `status`, `domain: [Matrix, ...]`, `created/updated: 2026-11-30`) with Nygard sections.

**ADR-M01: Backend mirrors the mock API contract exactly**
- **Status:** proposed.
- **Context:** the frontend is finished against `mock-server/`.
- **Decision:** FastAPI serves byte-compatible paths, status codes and JSON keys. Switch-over is `API_URL` plus moving the types.
- **Alternatives:**
  - Redesign as REST v1 with `{data}` envelopes: cleaner, but it rewrites every client call and re-tests every screen.
  - Generate the client from OpenAPI: YAGNI for one consumer.
- **Consequences:**
  - Positive: zero UI work, and the mock stays usable as a reference.
  - Negative: inherited oddities (mixed snake/camel, 401 for verify failure).

**ADR-M02: Flat error envelope `{ok:false, message, field?, code?, ...extra}`**
- **Status:** proposed; supersedes the DEVELOPMENT_PLAN Phase 0 envelope.
- **Context:** `ApiError` reads `data.message`, `data.field` and `data.code`, and extras such as `missing`, `warnings`, `slotCount` and `open` are top-level.
- **Decision:** every error, including Pydantic validation errors, is sent as the flat shape. Validation errors become 400 with the first field. 422 is kept only for E3.1.
- **Alternatives:**
  - The nested `{error:{...}}`: needs client changes.
  - FastAPI's default `{detail}`: the client cannot read it.
- **Risk:** messages drift from the mock's. Mitigation: a label map.

**ADR-M03: UUID primary keys (UUIDv7, generated by the app)**
- **Status:** proposed.
- **Context:** the client treats ids as opaque strings, and the engine and bulk import create many cross-referencing rows in one go.
- **Decision:** `uuid` PKs. The app generates them with `uuid.uuid7()` (Python 3.14), and the DB default is `uuidv7()` for manual SQL.
- **Alternatives:**
  - `bigint identity`: smaller, but the engine would need DB round trips or RETURNING to get ids, and the ids are guessable.
  - Keep the mock's prefixed text ids: a home-grown scheme with no ordering guarantees.
- **Consequences:** the seed loader remaps ids; indexes are slightly larger; parity diffs use natural keys.

**ADR-M04: Server-side sessions and lockout in Postgres, argon2id everywhere**
- **Status:** proposed.
- **Context:** a single admin; a stateless service is required; SECURITY_FOLLOWUPS B2–B5 and B8.
- **Decision:**
  - An opaque 256-bit cookie (`matrix_session`, HttpOnly, SameSite=Strict, Secure set by config) with only its sha256 stored in `sessions`.
  - Recovery attempts, lock and login backoff are columns on the one `admin_account` row, updated under `FOR UPDATE`.
  - The password and the normalized answers are hashed with argon2id.
  - Reset tokens are hashed, last 10 min and work once.
  - A password reset deletes every session.
  - CSRF is covered by the Origin allow-list.
- **Alternatives:**
  - JWT: revocation and the "reset signs out everyone" rule get harder.
  - Process-memory sessions: break statelessness and are lost on reload.
  - Redis: an extra service for one user.
- **Risk:** guessable default questions (SECURITY B1). Mitigation: `init-admin` makes the admin set their own questions.

**ADR-M05: Bulk-upload staging lives in the client; the server stays stateless (resolves O-6)**
- **Status:** proposed.
- **Context:** the mock's `check` and `import` take the full row set on every call.
- **Decision:** no staging tables. `check` is a pure function over the DB. `import` re-checks inside one transaction and saves all or nothing.
- **Alternatives:** Postgres staging tables, which allow resuming but bring a lifecycle, clean-up and new contracts.
- **Consequences:** an unfinished upload is lost on reload (accepted for v1). OCR (O-3) later only has to produce the same row set.

**ADR-M06: A pure Python engine over an in-memory snapshot, with one transaction per run and TS parity verification**
- **Status:** proposed.
- **Context:** the engine behaviour is already defined in `engine.ts`, and placement, Auto-Fill and the validator reuse its rules.
- **Decision:**
  - `app/engine/` is a pure dataclass port of `engine.ts`.
  - The loader and diff-writer are the only DB code.
  - Each generate or placement takes an advisory lock and runs as one transaction.
  - Parity is checked by running both engines on an exported snapshot and diffing natural keys.
- **Alternatives:**
  - SQL-heavy placement: hard to test and to keep deterministic.
  - An OR-tools or constraint solver: a different behaviour from the one already approved in the mock.
  - Running the TS engine from Python: two runtimes in production.
- **Risk:** collation and float differences. Mitigation: a shared `cmpText`, and float `hours_per_unit`.

**ADR-M07: Archive instead of delete (no hard deletes in production)**
- **Status:** accepted (user rule, 2026-11-30).
- **Context:** the user wants the full data history kept in every system. A user's "delete" must never remove data.
- **Decision:**
  - Every business table has `archived_at`, and delete endpoints set it.
  - Uniqueness covers live rows only.
  - Link tables get surrogate ids, so replacing a set archives the old rows.
  - Regenerated schedules are archived, not removed.
  - Sessions and tokens are revoked, not deleted.
  - Logs are append-only.
  - Hard deletes happen only in development.
- **Alternatives:**
  - Hard delete plus an audit log: the data is gone from its table, so restoring means rebuilding rows from JSON.
  - Separate `*_archive` tables: doubles the schema and needs move logic.
- **Consequences:**
  - Every query has to filter `archived_at IS NULL`. This is centralized in the services, and live-row partial indexes keep it fast.
  - The tables grow over time; this is accepted.
  - A restore feature becomes cheap.

**Vault follow-ups once the ADRs are approved:**
- Add an entry to `MANIFEST.md` (canonical ADRs saved).
- Prepend a planning entry to `00_Thalamus\Project_Logs\Matrix_Changelog.md`.
- Push the `add_memory` episode.

I did not write any of these.

**Files that matter for implementation:**
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\mock-server\handler.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\mock-server\configRouter.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\mock-server\config.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\mock-server\bulk.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\mock-server\schedule.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\mock-server\engine.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\mock-server\problems.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\mock-server\tesda.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\mock-server\school.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\mock-server\schema.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\mock-server\seed.json`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\src\shared\api\errors.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\src\shared\api\http\httpApi.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\src\shared\api\config.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\src\shared\api\schedule.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\frontend\vite.config.ts`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\backend\app\config.py`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\backend\app\database.py`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\backend\main.py`
- `C:\Users\Admin\Documents\Projects\Programs\Matrix\run.bat`
