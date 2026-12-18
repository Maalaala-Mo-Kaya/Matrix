---
name: flowchart-editing
description: Use whenever someone edits, adds to, or reviews the Sched Matrix process flowcharts (Sched_Matrix_Process_Flowcharts.drawio in .plans/ and .docs/Flowchart/). Covers the drawing rules (no diagonals, Yes/No diamonds, straight database arrows, merged error loop-backs, spacing), the safe way to change the file, and the check script that must pass before commit. Also use for "add a page/step to the flowchart", "fix this arrow", "the flowchart looks broken".
---

# Editing the Sched Matrix flowcharts

The flowchart file is large (29 pages, ~1.7 MB, one line of XML) and was tuned by hand and by script for a long time. A careless save in draw.io, or a regex over the file, can quietly wreck it. Follow this skill and run the check before every commit.

## The files

| File | Role |
|---|---|
| `.plans/Sched_Matrix_Process_Flowcharts.drawio` | **MASTER.** Edit this one only. |
| `.docs/Flowchart/Sched_Matrix_Process_Flowcharts.drawio` | Byte-identical copy for the docs. Never edit by hand. Refresh with `python .plans/skills/flowchart-editing/scripts/sync.py`. |
| `MANUAL.md`, `README.md` | Describe the same screens. If a flowchart step is added or removed because the UI changed, update them too. |

## Before you touch anything

1. Work on a branch. Never commit to `main`.
2. `git status` must be clean for the flowchart files, so you can always `git checkout -- <file>` to undo.
3. Run `python .plans/skills/flowchart-editing/scripts/check.py --list` to see the page number, page id and name table.
4. In draw.io desktop: **File > Properties > untick "Compressed"**. A compressed file cannot be read by the tools and the check will fail on it.

## Two ways to edit

**A. By hand in draw.io (most changes).** Open the master, edit, save in place (same path). Keep to the rules below. Then run the check.

**B. By script (moving many shapes, fixing DB arrows).** Use the tools in `scripts/`:

| Need | Command (from the repo root) |
|---|---|
| Open up space (push everything below/right of a line) | `python .plans/skills/flowchart-editing/scripts/shift.py --page page14 --axis y --from-cell x_db2 --by 20` (add `--dry-run` first) |
| Re-straighten every database arrow after moving a box or cylinder | `python .plans/skills/flowchart-editing/scripts/dbfix.py` (or `--page page6`) |
| Copy master to `.docs` | `python .plans/skills/flowchart-editing/scripts/sync.py` |

All scripts write through a safety net: they build the whole result in memory, refuse if it is empty / loses pages / is not valid XML, keep a backup in your temp folder, and swap the file atomically. If you write your own script, copy that pattern (`fclib.safe_write`). Never open the master with `open(path,'w')` before you have computed the new text; that once left a 0-byte master.

Shifting tip: when you make several shifts on one page, do the **lowest** one first, then work upwards, so the Y values you read for the upper ones are still true.

## Drawing rules (all checked or reviewed)

1. **No diagonal lines.** Arrows are straight, or have exactly **one** bend (an L-shape). Z-shapes (two bends) are not allowed. Move a shape so the arrow becomes straight instead of adding bends.
2. **Arrows never cross a shape** that is not their source or target, and never lie along a shape's border.
3. **Every diamond (decision) has exactly two exits, labelled `Yes` and `No`.** No third exit, no unlabelled exit. If there are three outcomes, chain two diamonds.
4. **Database arrows** go between a process box and a cylinder (`shape=cylinder3`) as a **straight, parallel REQUEST / RESPONSE pair**, side to side. Write-only steps may have the REQUEST arrow alone. After moving a box or cylinder, run `dbfix.py`.
5. **Error loop-backs keep the merged style.** The "error, go back to the input" lines are *junction groups*: several dangling edges whose ids contain `lp` (for example `a_derr_lp`, `a_derr_lp_p1`). They look like many lines merging into one. Do not replace them with long single arrows, and do not rename these ids. The checker deliberately ignores them.
6. **Arrows that go to the same shape merge in a T** (one shared final segment), as on page 06 BUILDINGS for the delete notice.
7. **Labels (Yes/No, REQUEST/RESPONSE, notes on arrows) must not be touched by any line** and must not sit on top of another label.
8. **Text fits inside its shape.** Make the shape bigger or shorten the text. Do not shrink the font below the page's usual size.
9. **Spacing.** The last segment of any arrow is at least **30 px** (so the arrowhead and a bit of line are visible). Neighbouring shapes are at least **22 px** apart. Do not stack shapes so they touch or overlap.
10. **Style is black and white**, same as the existing shapes. Copy an existing shape of the right kind instead of drawing a new one:
    - start/end: rounded `arcSize=50`, `strokeWidth=2`, bold
    - process: plain rectangle `rounded=0`
    - decision: `rhombus`
    - input/output: `shape=parallelogram`
    - database: `shape=cylinder3`
    - link to another page: `shape=offPageConnector`
    - arrows: `edgeStyle=orthogonalEdgeStyle;endArrow=block;endFill=1;strokeColor=#000000;strokeWidth=1.5`
11. **Keep ids.** Existing cell ids are used by scripts and by the loop-back logic. Don't rename or delete cells unless you really mean to (see the removal guard below). New cells: pick a short unique prefix per section, never reuse an id on the same page.
12. **Page ids and order.** Don't rename page ids (`page1`...). A new page gets a new id, and the Master Overview (page 1) and the manual must list it.
13. **Legend.** Each page has a legend/notes box (ids start with `lg`). Keep it; update it if you add a new kind of shape.

## The check (run before every commit)

```
python .plans/skills/flowchart-editing/scripts/check.py
```

It needs Node, Chrome, `npm install` done once in `frontend/` (for Playwright), and internet (it loads the draw.io viewer from `viewer.diagrams.net`). It takes about 1-2 minutes.

What it does:

- **Structure guards (fail loudly):** the file is valid XML; no page is compressed; no duplicate page ids; `.docs` copy equals the master; **no page or cell id has disappeared** compared with git `HEAD` (use `--allow-removal` only when you deliberately deleted things).
- **Visual checks** on all 29 pages, in the real draw.io viewer: arrows through shapes, diagonals, overlaps, labels touched by lines, text not fitting, crowded labels, arrows with too-short last segment, shapes too close, decisions without Yes/No labels, edges running along a shape, empty shapes, and more.
- **Baseline diff:** `baseline.txt` lists the few findings that are known and intentional (currently 3). The check fails **only on findings that are not in the baseline**. Fix the new ones.

Useful options: `--quick` (guards only, no browser), `--pages 6 7` (only those page numbers), `--shots 6` (also writes a screenshot `p06.png`, the folder is printed at the end; open it and look at it).

Do **not** run `--update-baseline` to make a red check go green. Only use it after you have looked at the page and decided the finding is intentional, and say so in the commit message.

## Finishing

1. `python .plans/skills/flowchart-editing/scripts/check.py` passes.
2. Open the changed pages as screenshots (`--shots N`) and look at them. The script cannot judge everything (for example, whether the step order still matches the UI).
3. `python .plans/skills/flowchart-editing/scripts/sync.py`
4. Commit the master, the `.docs` copy and (if you changed screens) `MANUAL.md`, on your branch.
5. The check runs in the draw.io *viewer*. The desktop app can draw parallelograms and text slightly differently, so open the changed page in the desktop app once too.

## If something goes wrong

- Broke the file: `git checkout -- .plans/Sched_Matrix_Process_Flowcharts.drawio .docs/Flowchart/Sched_Matrix_Process_Flowcharts.drawio`. Script backups are in your temp folder under `flowchart-backups/`.
- Check says "COMPRESSED": see "Before you touch anything", step 4, save again.
- Check says a cell id was lost: undo that delete, or if intended, add `--allow-removal`.
- Not sure why a finding appears: see `NOTES.md` in this folder for what each check means and how the chart was built.

More background (how the chart was made, history of the decisions): `NOTES.md`.

## Installing this skill for Claude Code

`.claude/` is not committed in this repo, so copy this folder into your own skills folder once:

```
mkdir -p .claude/skills && cp -r .plans/skills/flowchart-editing .claude/skills/
```

(On Windows PowerShell: `Copy-Item -Recurse .plans\skills\flowchart-editing .claude\skills\`.) The copy under `.plans/skills/` stays the shared source; re-copy it after pulling changes.
