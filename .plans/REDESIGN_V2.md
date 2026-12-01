# Sched Matrix: Redesign v2, "Timetable board"

This is a fresh design, approached as a new project. It does **not** follow the earlier reference photos (Dashboard Design Reference, LoginReference) or the v1 sidebar layout.

The client's identity stays the same:
- the ACLC logo (`shared/ui/Logo.tsx`)
- royal blue as the accent
- ACLC red used sparingly (the logo mark and destructive actions only)
- light mode only
- Funnel Display + Funnel Sans (the only 2 families)
- Heroicons
- Tamagui behind `shared/ui`

## Point of view

A registrar's scheduling office runs on **weekly grids**: periods down the side, days across the top, and classes as solid blocks of colour. Make the product feel like that board:
- crisp hairline rules
- an ink-navy masthead that frames a bright white working surface
- royal-blue blocks for the things you act on

Data and controls carry the screen. There are no decorative photos.

## Tokens (replace `app/styles/index.css` values and mirror them in the Tamagui theme)

| Token | Value | Use |
|---|---|---|
| `--ink` | `#0b1a3f` | masthead, login backdrop, toasts |
| `--ink-2` | `#132a5e` | masthead hover, inner grid lines on ink |
| `--bg` | `#f4f6fb` | page background (cool, never beige) |
| `--surface` | `#ffffff` | sections, tables, dialogs |
| `--surface-2` | `#eef2f9` | row hover, secondary fills, segmented-control track |
| `--fg` | `#0f1b3d` | primary text |
| `--muted` | `#55607a` | secondary text (at least 4.5:1 on white and on `--bg`) |
| `--line` | `#dde3ee` | hairlines, borders |
| `--accent` | `#1d3fa3` | primary actions, active nav, focus, selected |
| `--accent-soft` | `#e6ecfb` | selected rows, active sub-nav |
| `--accent-on-ink` | `#8fb0ff` | active nav underline and links on ink |
| `--brand-red` | `#d3263b` | logo mark and destructive only |
| `--ok` / `--warn` / `--danger` (+ `-soft`) | keep the current values | genuine status only |

- Radius: 8 px for controls, 12 px for surfaces.
- No drop shadows on surfaces. Dialogs and menus get one soft shadow.
- Keep the Tamagui rule: theme keys never reuse an app CSS variable name, and the kebab-case keys stay in the theme.

## Typography

- **Families:** Funnel Display for the wordmark, page `<h1>`, section `<h2>` and big figures. Funnel Sans for everything else.
- **Body scale, 3 steps plus 1 for dense data:**
  - `--text-sm` 13 px: meta, table secondary lines, helper text
  - `--text-body` 15 px: body, inputs, buttons, table cells
  - `--text-lg` 18 px: `<h2>` section titles
  - `--text-figure` 28 px: dashboard figures only (dense-dashboard allowance)
- **Page `<h1>`:** 32 px desktop, 26 px mobile, Funnel Display 700, tracking -0.02em.
- **Login wordmark:** `clamp(3.5rem, 8vw, 6.5rem)`, line-height 0.95, tracking -0.04em.
- **Case and weight:**
  - Sentence case everywhere.
  - **No ALL-CAPS micro labels.** That includes "WORKSPACE TERM", "MENU" and uppercase table headers; remove them all.
  - Hierarchy comes from weight and colour, not extra sizes.
- **Numbers:** `font-variant-numeric: tabular-nums` on times, counts and tables.

## Motion

- Use 160–200 ms with `cubic-bezier(0.22, 1, 0.36, 1)`.
- Animate only `transform`, `opacity` and `background-color` / `color`. Never `transition: all`.
- Honour `prefers-reduced-motion: reduce`, with no motion at all.
- The only flourish is the login board's staggered block fade-in (about 600 ms total). It must render fully at rest.

## Layout: app shell (replaces the sidebar)

### Masthead (desktop, ≥ 1024 px)
- A single line, 64 px high, ink background, sticky.
  - At scroll 0 it has no border.
  - Once scrolled it gets a 1 px `--ink-2` bottom line.
- **Left:** the ACLC logo (32 px) and the wordmark "Sched Matrix" in Funnel Display 20 px 700, white. The wordmark is visibly stronger than the nav links.
- **Centre-left:** nav links on one line: **Dashboard, Configuration, Generate Schedule, Problem Reports, Archives** (keep the labels).
  - Links are white at 75 % opacity, and full white on hover.
  - The active link is white with a 2 px `--accent-on-ink` underline bar flush to the masthead bottom, plus `aria-current="page"`.
- **Right:**
  - The term selector: a compact button on ink showing "AY 2026-2027 · 1st Semester" with a chevron, and a lock icon when archived. Keep its accessible name and listbox behaviour.
  - Then an account button: the initial "A" in a circle. It opens a small menu with "Administrator · Scheduling office", **Password & Security** (a link to that tab) and **Log out**. Keep the "Log out" text.
- **Archived-term notice:** when the workspace term is archived, show a full-width slim bar under the masthead (`--warn-soft`, 40 px): "You are viewing an archived term. It is read-only." with a text button "Switch to the current term".

### Masthead (mobile and tablet, < 1024 px)
- Logo, wordmark and a menu button. The menu button opens the existing `Drawer`, with links listed vertically, the term selector and Log out.
- Keep the drawer's Escape and focus-return behaviour.

### Page header
- Sits on `--bg`, above the content.
- `<h1>` with at most one muted description line under it (≤ 65ch). Primary page actions go on the right, wrapping under on mobile.
- No eyebrow above the `<h1>`.

### Content and footer
- **Content:** a max-width of 1280 px, centred, 24/32 px gutters.
- **Sections:** white surfaces with a 1 px line and radius 12, separated by 24 px.
- **Never nest a bordered box inside another bordered box.** Inside a section, group with hairline dividers or whitespace.
- **Footer:** one quiet line with the same text as now.

### Skip link
Keep "Skip to content" as the first focus stop.

## Login and forgot password

- **Backdrop:** a full-bleed ink page (`min-height: 100dvh`).
- **The board:** a bespoke CSS/SVG composition, with no images. It is a faint timetable grid of hairlines (`--ink-2`): 6 day columns and about 12 period rows filling the viewport.
  - About 14 class blocks sit on the grid in royal blue, `#2f5bd3`, `#8fb0ff` at 30 % opacity, and one ACLC-red block.
  - The blocks fade in, staggered. They are static at rest and decorative (`aria-hidden`).
  - The composition keeps a clear centre so text stays readable.
- **Centre column:**
  - the ACLC logo
  - the monumental white wordmark "Sched Matrix"
  - one line: "Class scheduling for ACLC College of Mandaue."
  - below that, a white sign-in surface (radius 12, max 400 px)
- **Sign-in surface:** contains the existing form, with every label, button text, error text and link kept exactly. That means **Sign in**, "Forgot your password?" and **Reset it**.
- **Forgot password:** same backdrop; the white surface holds the 3-step flow. The step indicator is a small text line, "Step 1 of 3", not chips.
- **Mobile:** the wordmark scales down, the board stays behind, and nothing overflows horizontally at 390 px.

## Components (`shared/ui`)

- **Button**
  - **primary:** solid `--accent`, white text, 40 px (lg 48).
  - **secondary:** white with a 1 px `--line` border and `--fg` text.
  - **danger:** `--danger` text on white with a danger border; solid danger only inside a confirm dialog.
  - **quiet:** text-only, for row actions.
  - A focus ring on all of them.
- **DataTable**
  - Sentence-case header text in `--muted` 13 px, weight 600, on `--surface`, sticky.
  - Rows 48 px with hairline separators and `--surface-2` hover.
  - Row actions are quiet text buttons (keep their aria-labels).
  - Status cells may use a small dot plus text (Active, Inactive, Draft, Finalized, Incomplete). This is the only badge-like element allowed.
  - The pager stays.
- **Section** (replaces Card)
  - A white surface with an optional `<h2>`, a muted description and a header action slot.
  - Only one level; never nested.
- **Fields**
  - Labels above in 13 px, weight 600, `--fg`. Inputs are 40 px, 1 px line, radius 8.
  - Focus is a 2 px accent ring. Errors are danger text under the field.
  - Keep every `label` text unchanged.
- **Segmented control:** for view or mode switches (By block / teacher / room, list views). Use a connected track on `--surface-2` with a white active segment. Never a cluster of separate bordered buttons.
- **Dialogs:** white, radius 12, title in Funnel Display 18 px. The footer has a right-aligned secondary action, then the primary.
- **Toasts:** ink background, white text, bottom-right, with a status icon.
- **Badges:** remove decorative ones. Keep semantic status only, as described under DataTable.

## Pages

- **Dashboard.** Open straight into content.
  - The `<h1>` is the workspace term ("AY 2026-2027 · 1st Semester"), with the description "Readiness, setup and counts for this term."
  - **Readiness:** a "N of 8 ready" line plus an 8-segment bar (filled segments in accent). The checklist sits beneath as a two-column list with check or warning icons, each item linking to its tab.
  - **Counts:** a typographic 4×2 grid of big figures (`--text-figure`, tabular-nums) with labels, divided by hairlines, not separate cards. Each figure links to its tab.
  - **Blocks per course:** horizontal bars.
  - **Term overview:** a plain definition list.
- **Configuration.**
  - **Desktop:** a two-column layout. On the left is a vertical sub-navigation list of the 10 tabs (keep labels and keys), with the active item on an `--accent-soft` fill and accent text. On the right is the active tab.
  - **Mobile:** the sub-navigation becomes a `<select>` labelled "Section".
  - Each tab is one Section, with the search and filters in the section header row and the table below.
  - Sub-views (Semester types, TESDA batches, All blocks, Priority rules, Unit rules, Teacher priority, uploads) keep their links. The link back to the parent is shown as a text link above the `<h2>`.
- **Generate Schedule.** One focused stage:
  - the term, last-generated time and class-meeting count as plain text;
  - one primary **Generate Master Schedule** / **Re-Generate** button;
  - the result banner as a status line;
  - the problems summary;
  - the master timetable.
- **Master timetable** (`widgets/master-schedule`). This is the product's signature view.
  - A week grid: days across, periods down, hairline rules.
  - Classes are solid blocks with code, block and room in two lines.
  - Colour comes from a deterministic per-department palette of blue/teal/indigo tints. Red is for conflicts only.
  - A segmented control switches By block, By teacher and By room. The CSV download is a secondary button.
- **Problem Reports.**
  - The header holds the Draft/Finalized status text and the three actions: **Auto-Fill Unassigned Slots**, **Re-Generate** and **Finalize**. Finalize is primary; the others are secondary.
  - Below is a reason filter (select) and the problems table.
  - "Resolve" and "Fix in …" are quiet row actions.
- **Archives.** A terms table (with View as a quiet action), then the export section.

## Must not change (tests and the manual depend on these)

- Every visible text on buttons, links, tabs, labels and toasts.
- Every `aria-label`, role, dialog title and route/query key.
- The behaviour of each page.

You may remove only:
- the uppercase eyebrow and micro labels ("MENU", "WORKSPACE TERM", uppercase table headers);
- decorative badges.

If a test helper relied on a removed label, update `frontend/e2e` accordingly.

## Checklist before merge

- Lint and build are clean.
- Zero Tamagui console warnings.
- No horizontal overflow at 390 px and at 1440 px.
- At most 2 families and the 3+1 size scale.
- No `transition: all`.
- Reduced motion is honoured.
- No em-dashes in new copy.
