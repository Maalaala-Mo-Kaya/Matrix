# Sched Matrix: Project Audit and Clean-up (2026-12-01)

This report covers three things:

- the repository audit and clean-up
- the new simulation data tools
- the database reset and load

The frontend test results are in [FUNCTIONAL_TEST_REPORT.md](FUNCTIONAL_TEST_REPORT.md).

## 1. Audit findings

The audit was a read-only sweep of the whole repository. I then checked each deletion candidate with `git` and `grep` before removing it.

| # | Finding | Action | Commit |
|---|---|---|---|
| 1 | `scripts/ascii.bat` and `scripts/arts/ascii.txt` were empty (0 bytes), and nothing used them. | Deleted | 5797104 |
| 2 | Nothing referenced `frontend/public/icons.svg` (5 KB). | Deleted | 5797104 |
| 3 | Nothing imported `backend/app/core/types.py`. | Deleted | 5797104 |
| 4 | The root `README.md` was empty. | Replaced with a short project README that points to SETUP.md | 5797104 |
| 5 | The frontend mock server (`frontend/mock-server/`, about 300 KB) duplicated the real backend: a TypeScript engine copy, a Vite plugin and a mock API mode. Its committed `seed.json` held the dev admin password and recovery answers. | Retired fully. The frontend now always calls the FastAPI backend. Dev credentials moved to the gitignored `backend/seed/dev_admin.local.json` (a `.sample` is committed). | bec5c67, 04a69be |
| 6 | The TS-vs-Python parity tool and the snapshot round-trip check depended on the mock. | Deleted | bec5c67 |
| 7 | The phase smoke scripts (`smoke_b1/b2/b4.py`), the superseded `DEVELOPMENT_PLAN.md` and `PHASE1_FRONTEND_AUTH_SPEC.md` are historical, not current. | Moved to `.plans/archive/` | 5797104 |
| 8 | An old agent worktree (`agent-acaf38…`) held 2 unmerged commits: tests for the removed theme switcher, and a README edit that has since been rewritten. | Worktree and branch removed | (no commit, git housekeeping) |
| 9 | The leftover runtime `frontend/mock-server/db.json` (gitignored, with plaintext dev credentials) was still on disk. | Deleted | (untracked file) |

### Kept on purpose

- **The SQL files in `backend/sql/`:** setup.ps1 and SETUP.md use them.
- **`frontend/src/shared/lib/test/*`:** the Vitest setup uses them.
- **`.plans/References/*` and the ERD generator:** the plans reference them.

### Open items, not changed (your decision needed)

- **Theme column:** `users.theme` and `PUT /preferences/theme` remain from the old Day/Night theme. The app is now light-only. Removing them needs a migration.
- **Git history:** the old dev password stays in git history from earlier commits. It is a dev-only value. If the repo is ever made public, rotate it. Never use it in production.
- **Bundle size:** the production JS bundle is 740 kB (218 kB gzip). Vite warns about chunks over 500 kB. Splitting the code by route would fix this.
- **Old databases:** the `matrix_smoke` and `matrix_sample` databases still exist from earlier test runs.

## 2. Simulation data tools

There are two new dev-only commands (merge commit 1a9db02):

- **`simulate`** generates a realistic, fictional campus modelled on ACLC College of Mandaue and loads it. It reuses the existing seed mapper.
  - Options: `--rooms` (default 60), `--faculty` (120), `--students` (3200) and `--seed` (2026, so runs are reproducible). `--json-out` and `--sql-out` write files without touching a database; `--load` writes to the database.
  - It refuses unless `ENV=dev` and the school tables are empty.
- **`reset-data`** empties every school and schedule table in one transaction. It keeps the schema, the admin login, the security questions and the reference data (`programs`, `semester_types`, `unit_rules`, `alembic_version`).
  - It needs `--yes`. `--dry-run` only prints the SQL.
  - It refuses outside `ENV=dev`. Production never hard-deletes; it archives.

Wrappers:

- `scripts\sim_inject.bat` runs `simulate --load`.
- `scripts\sim_reset.bat` shows the dry run, asks you to type `RESET`, then resets.

### Generated campus (seed 2026, defaults)

```
departments 6 · courses 12 · blocks 93 · students 3,280 · buildings 4
rooms 60 · subjects 301 · curriculum rows 405 · curriculum versions 12
faculty 120 · TESDA batches 2 · room priority rules 10
```

Students are split across BSIT, BSCS, BSIS, BSBA, BSHM, ACT, the SHS strands (ICT, ABM, HUMSS, STEM) and TESDA courses. Early years have bigger intakes. Blocks hold 30–45 students each.

### Capacity check (current term)

| Resource | Needed (h/week) | Available | Use |
|---|---|---|---|
| Lecture rooms | 1,608 | 2,673 | 60% |
| Computer labs | 201 | 668 | 30% |
| Workshops | 90 | 182 | 49% |
| Teachers, all departments | 1,899 | 2,448 | 78% |

No block's weekly hours exceed its shift. Every subject has at least 2 qualified teachers. This is a plausibility estimate, not a guarantee. Part-time teachers' narrow time windows are where Generate is most likely to leave gaps.

## 3. Database reset and load (`matrix`, with your approval)

The SQL that ran:

```sql
TRUNCATE TABLE "buildings", "departments", "employment_types", "reset_tokens", "room_types",
  "sessions", "time_shifts", "academic_terms", "courses", "faculties", "rooms", "subjects",
  "app_state", "blocks", "curriculum_versions", "faculty_levels", "faculty_subjects",
  "faculty_time_windows", "room_priority_rules", "subject_semesters", "subject_teacher_priority",
  "tesda_batches", "curriculum", "schedule_entries", "schedule_exceptions"
  RESTART IDENTITY CASCADE;
```

Kept: `admin_account`, `security_questions`, `programs`, `semester_types`, `unit_rules`, `alembic_version`.

Then `simulate --load` inserted 2,743 statements. A read-only check afterwards confirmed:

```
rooms 60 | faculties 120 | blocks 93 | students 3280 | subjects 301 | admin 1 | schedule 0
```
