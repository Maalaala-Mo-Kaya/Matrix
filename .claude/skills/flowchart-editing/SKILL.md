---
name: flowchart-editing
description: Use whenever someone edits, adds to, or reviews the Sched Matrix process flowcharts (Sched_Matrix_Process_Flowcharts.drawio in .plans/ and .docs/Flowchart/). Gives the Matrix-specific rules and how to run the shared draw.io flowchart tool (check, shift, dbfix, sync) so the chart is not broken. Also use for "add a step/page to the flowchart", "fix this arrow", "the flowchart looks broken".
---

# Sched Matrix flowcharts

The checking and edit scripts are **not in this repo**. They are the shared, public tool
`https://github.com/AvanirOmitsumete/ACLC-Draw.io-Flowchart-Skill`. This repo only holds the
settings (`flowchart.config.json`, `flowchart.baseline.txt`) and the Matrix-specific rules below.

## One-time setup (per machine)

```
git clone --branch v1.5 https://github.com/AvanirOmitsumete/ACLC-Draw.io-Flowchart-Skill.git ~/.claude/skills/drawio-flowchart
cd ~/.claude/skills/drawio-flowchart && npm install
```

Pinned to release `v1.5` so the check does not change under you. Needs Python 3, Node, a Chromium browser (Chrome, Brave or Edge) and internet. Below, `<tool>` = `~/.claude/skills/drawio-flowchart`. Run everything **from the repo root**. In draw.io desktop untick **File > Properties > Compressed** before saving.

Team how-to (setup, prompts for the AI, fixing a failed PR check, Brave): `docs/FLOWCHART_WORKFLOW.md`.

## Files

| File | Role |
|---|---|
| `.plans/Sched_Matrix_Process_Flowcharts.drawio` | **MASTER**, the only file you edit |
| `.docs/Flowchart/Sched_Matrix_Process_Flowcharts.drawio` | byte-identical copy; refresh with `python <tool>/scripts/sync.py` |
| `flowchart.config.json` | settings for the tool (paths, `lp` loop-back ids, `lg` legend ids, `frontend` for Playwright) |
| `flowchart.baseline.txt` | the 3 accepted findings (see NOTES.md) |
| `flowchart.map.json` | which source files each flowchart page describes (for the drift report) |
| `flowchart.synced.json` | per page, the commit at which it was last confirmed to match the code |
| `MANUAL.md`, `README.md` | describe the same screens; update when a step is added or removed |

## Workflow

1. Work on a branch, never `main`. Flowchart files clean in git so you can undo.
2. Edit the master (by hand, or `shift.py` / `dbfix.py` from the tool).
3. `python <tool>/scripts/check.py` must report **no new findings**. Use `--shots N` and look at the pages; use `--list` for the page table.
4. `python <tool>/scripts/sync.py`, then commit master + `.docs` copy (+ `MANUAL.md` if screens changed).
5. Never use `--update-baseline` to make the check pass. Only for findings you inspected and decided are intentional, and say so in the commit message.

## Has the system changed? (drift report)

Anyone, or any AI, may change the code without touching the flowchart. To find out, run from the repo root:

```
python <tool>/scripts/drift.py
```

It lists every page whose source files changed since the page was last confirmed, with the changed files and the commits (date, **author**, subject), plus changed source files that no page describes. `--json` is the same for an AI agent; `--fail` exits 1 for a hook or CI. On GitHub, `.github/workflows/flowchart-drift.yml` sends a non-blocking notice (a pull request comment, or an issue after a push to `main`).

For each page it lists: read the changes (`git diff <base>..HEAD -- <files>`), update the page by the rules below, run `check.py`, then `python <tool>/scripts/drift.py --mark <page>`. Never `--mark` a page you did not actually review. Commit `flowchart.synced.json` together with the chart. New files not in the map: add them to `flowchart.map.json` (then `--mark-unmapped`). The map is coarse (frontend tab files, backend services/engine); refine it when a page is flagged too often.

## Matrix-specific rules (on top of the tool's general rules)

- No diagonals; at most one bend (L-shape). Every diamond has exactly two exits, Yes and No.
- **Error loop-backs keep the merged junction style:** groups of dangling edges whose ids contain `lp` (for example `a_derr_lp`, `a_derr_lp_p1`). Never replace them with long single arrows and never rename those ids.
- **Database arrows** are straight, parallel REQUEST / RESPONSE pairs next to a cylinder. After moving a box or cylinder run `dbfix.py`.
- Arrows going to the same shape merge in a T (Buildings delete notice, page 06).
- Last arrow segment at least 30 px, shapes at least 22 px apart, text inside its shape, no line through a label.
- Black and white, copy an existing shape of the right kind. Keep every existing cell id and page id (`page1`..`page26`, `page5a`, `page15a`, `page17a`). Legend ids start with `lg`.
- A new page needs a new page id and an entry in the Master Overview (page 1) and `MANUAL.md`.

History, page map and what each finding means: `NOTES.md` in this folder.
