# How the flowcharts were made, and what each check means

## What the file is

- One draw.io file, 29 pages, no compression, saved as UTF-8. It is a single line of XML. Tools read and write it with `newline=''` so line endings are not altered.
- Page ids: `page1`..`page5`, `page5a`, `page6`..`page15`, `page15a`, `page16`, `page17`, `page17a`, `page18`..`page26`. The checker prints **page ids** (`page5a`); some tools take the **page number** (file order, 1-based). Run `check.py --list` for the table (for example number 6 is `page5a`, number 29 is `page26`).
- Page 1 is the overview. Pages 2-3 are login and dashboard, 4 is the configuration menu, 5-17a are one page per configuration screen, 18-23 generation, engine, TESDA placement, reports and archives, 24 user settings, 25 users and roles, 26 the schedule viewer.

## How it was built

1. Each UI screen of the app was drawn as real steps: start, inputs (parallelograms), decisions (diamonds), processes, database reads/writes (cylinders), outputs, page links.
2. The flowcharts were compared against the UI and `MANUAL.md` page by page, tab by tab, and every small feature (change password, show/hide password, bulk upload, archive and so on) was added as a step.
3. Layout was then cleaned in rounds, each driven by review screenshots:
   - arrows that overlapped shapes were rerouted;
   - diagonals were turned into L-shapes;
   - labels were moved off lines;
   - decisions were reduced to two exits (Yes/No);
   - text was fitted into shapes;
   - the error loop-backs were put back to their original merged style after an attempt to replace them with long arrows;
   - short arrows were lengthened and close shapes spaced apart.
4. Because the file is huge, repeated fixes were done by small Python scripts plus a checker that renders every page in the real draw.io viewer (Playwright + Chrome) and measures the real arrow routes. Those tools were later published as the shared tool `ACLC-Draw.io-Flowchart-Skill` (GitHub, AvanirOmitsumete) and are no longer kept in this repo.

## Lessons that became rules

- Never trust a regex edit you have not rendered. Always render, then look.
- A script once truncated the master to 0 bytes because it opened the file for writing before it had computed the result. Build the whole string, assert it, write to a temp file, rename.
- Screenshot files can be stale. The check writes new ones every run into a fresh folder.
- When only one arrow looks odd, the cause is often a neighbour: moving one shape changes how every arrow into and out of it is routed. Run the check on the whole page.
- Fix one kind of problem for the whole chart, not only the screenshot you were sent; the same problem is usually on several pages.

## What each finding means

| Finding | Meaning | Typical fix |
|---|---|---|
| `EDGE a through b` | arrow `a` passes over shape `b` | move a shape, or anchor the arrow to a different side |
| `DIAG` | an arrow segment is diagonal | give it exact start/end sides so it is orthogonal, or align the shapes |
| `MANYBEND` | more than one bend (Z-shape) | align the two shapes so one bend or none is enough |
| `LBL` | a line runs through a label | move the label (drag it along the arrow) or the line |
| `SHP` | a label sits on a shape | move the label |
| `OVERLAP` | two shapes overlap | move one |
| `GAP` | two shapes are closer than 22 px | `shift.py` to open space |
| `SHORT` | the last (or first) piece of an arrow is under 30 px | `shift.py` to lengthen it |
| `JOG` | a tiny sideways step (under 26 px) in an arrow | align the shapes |
| `CROWD` | two labels stacked closer than 16 px | space the shapes apart |
| `FIT` | text does not fit in its shape | enlarge the shape or shorten the text |
| `NOLABEL` | a decision exit has no Yes/No label | label it |
| `EOVER` | two different arrows run on top of each other | separate them or merge them intentionally into a T |
| `GRAZE` | an arrow runs along a shape's border | move the arrow off the border |
| `EMPTY` | a shape has no text | add text or delete it |
| `DANGLING` | an arrow with a loose end (outside loop-back junctions) | connect it |
| `BIDIR` | two arrows between the same two shapes in opposite directions (not for databases) | use one arrow, unless you really mean a two-way flow |
| `DUP` | two identical arrows | delete one |

Ignored on purpose: junction edges whose ids contain `lp`; request/response arrow pairs around cylinders; the legend (`lg*` ids).

## What the baseline contains and why

- `BIDIR page2 c6>c5` and `MANYBEND page2 c_7`: the login page has one deliberate two-way retry arrow with one extra bend.
- `DANGLING page6 d_herr_e`: the Buildings delete notice, drawn as the T-merge the owner asked for.

## Not covered by the tool

- Whether the steps match what the app really does. Re-read the screen and `MANUAL.md`.
- How draw.io desktop renders the file. Open changed pages there once.
