# Sched Matrix: frontend redesign onto the chosen design libraries

Status: **proposed** (2026-11-30). Waiting for the user's decisions in section 2.

**Gates for every slice:**
- `npm run lint` and `npm run build` (`tsc -b` + Vite/Rolldown) must pass.
- Then the user does a manual browser pass at 375, 768, 1024 and 1440 px.
- No test-writing steps.
- Each slice is built in its own worktree, committed per slice and merged separately.

## 1. Summary

Most of the spec fits a Vite web app: the blue/white/red palette, light mode only, the ACLC logo, the Funnel fonts, Heroicons and Tamagui (after a spike). The React Native libraries do not fit, and neither do the decorative ones.

What the code review found:
- **The ACLC picture is not used yet.** `shared/ui/Logo.tsx` draws its own 3x3 SVG mark. `.plans/References/ACLC Mandaue Logo.jpg` is a small JPG, about 200 px.
- **The brand colours are already right.** `--accent #1d3fa3` (blue), `--surface #fff` (white) and `--brand-red #d3263b` (red) already exist. Light-only only means deleting the dark block.
- **Most styling is in pages, not the kit.** About 520 of the 640 `className=` uses are in pages and widgets; only about 120 are in `shared/ui`. Rewriting pages in Tamagui would be a large rewrite that users would not notice, so Tamagui stays behind `shared/ui`.
- **Nothing needs a tree or a flow view today.** The only hierarchical choice is "pick one block" in `widgets/master-schedule/ui/MasterScheduleView.tsx` and `pages/archives/ui/ExportCard.tsx`. Both use a flat `<select>`, and blocks belong to department → course → year.

### Fit table

| Library | Verdict | Why | Packages |
|---|---|---|---|
| ACLC logo | Adopt | Replaces the SVG mark in `Logo.tsx` and the favicon. A higher-resolution PNG or SVG from the client would look sharper. | none (asset) |
| Light mode only | Adopt | Removes the theme context, the switcher, the inline script and the dark CSS. Removing the inline script also unblocks security follow-up B9 (CSP). | none |
| Funnel Sans + Funnel Display | Adopt | Funnel Sans for the UI, Funnel Display for headings. Package names are checked with `npm view` in R0; if they are missing, the woff2 files are self-hosted. | `@fontsource-variable/funnel-sans`, `@fontsource-variable/funnel-display` (unconfirmed) |
| Heroicons | Adopt | Swapped in behind the existing exports in `shared/ui/icons.tsx`, so no call site changes. | `@heroicons/react` |
| Tamagui | Adopt after spike | Supports React 19. Its compatibility with Tailwind v4 and Vite 8/Rolldown is not documented. Its runtime styles sit outside CSS layers, so they win over Tailwind's layered utilities. | `tamagui`, `@tamagui/vite-plugin` (+ `react-native-web` if required) |
| react-native-flow (`react-native-rnflow`) | Skip | iOS/Android only; needs React Native 0.83 and Reanimated 4. No screen needs a flow view. Web substitute if one is ever needed: `@xyflow/react` (MIT). | none |
| react-native-tree-multi-select | Substitute / defer | Needs react-native-web and FlashList, React 19 support is unstated, and Matrix has no use case for it. Use `<optgroup>` grouping in `SelectInput` instead (R6). | none |
| super-calendar (`@super-calendar/dom`) | Skip for now | Licence not found, which is a blocker. Its strengths (dates, drag, recurrence, time zones) are not Matrix's need: a dateless Mon–Sat grid with merged-class dedupe, colour tones and screen-reader labels. `Timetable.tsx` is 126 lines and works. | none |
| animmasterlib | Skip | A paid copy-paste zip, not on npm, licence unknown. Existing CSS transitions and `prefers-reduced-motion` cover motion. | none |
| three.js keyframes | Skip | No 3D use in Matrix, and it would add 150 KB or more gzipped. | none |

**API, database and backend:**
- No API change and no database migration.
- `PUT /api/preferences/theme` stays, as do the `theme` field in `GET /api/auth/session` and the `users.theme` column.
- On the client, `ThemePreference`, `Session.theme` and `Api.setThemePreference` stay for contract parity (ADR-M01) and are simply ignored.

## 2. Decisions for the user (recommendation first)

**D1. How far Tamagui goes.**
- **Recommended:** Tamagui only for the interactive primitives inside `shared/ui`:
  - Button and Spinner
  - Checkbox and CheckboxGroup
  - SegmentedChoice, rebuilt on ToggleGroup
  - Modal, FormModal and ConfirmDialog, rebuilt on Dialog and AlertDialog
  - a new Drawer (Sheet) for the mobile sidebar
- **Kept as they are:**
  - Native inputs: TextInput, TextArea, SelectInput, PasswordInput, SearchInput and TextField. 17 files read `e.target.value`, and the native `<select>` is the best picker on phones.
  - DataTable, because Tamagui has no table.
  - Card, Badge and Toast.
  - Tailwind for page layout.
- **Rules:**
  - Only `src/shared/ui/**` may import `tamagui`, `@tamagui/*` or `@heroicons/react`. ESLint enforces this.
  - Every *new* component comes from Tamagui first.
- **Alternative:** a full migration, with every page on Tamagui stacks. It costs about 5x more, and two styling systems would fight over the cascade during the transition.

**D2. If the R0 spike fails.**
- **Recommended:** keep the current Tailwind kit and add headless Radix primitives (MIT) only where behaviour is needed, such as Dialog and Popover.
- **Alternative:** a styled Tailwind kit, such as HeroUI v3.

**D3. Hierarchical list.**
- **Recommended:** `SelectInput` gets an optional `groups` prop that renders `<optgroup>`, one group per course. Use it in the block pickers. No new dependency, and it works natively on phones.
- **Alternative:** a Tamagui Accordion picker, or React Aria `Tree` if a real multi-select hierarchy appears later.
- **Not recommended:** react-native-tree-multi-select with react-native-web.

**D4. Tree or flow view.** Recommended: none for now. If one is needed later, use `@xyflow/react`.

**D5. Calendar.**
- **Recommended:** keep `Timetable.tsx` and restyle it in R5.
- Revisit super-calendar only if (a) its licence is OSI-approved and (b) the user wants drag-to-override in Problem Reports.
- If it is ever adopted:
  - Map Mon–Sat onto a fixed reference week.
  - The 6-day week, the dynamic time range, the merged-class dedupe, the colour tones and the screen-reader labels all have to be rebuilt in its renderer.
  - Drag would have to go through `OverrideWarningModal`.

**D6. Logo asset.** Ask the client for a higher-resolution PNG or SVG. Until then, use the JPG clipped to a circle at 36–48 px.

## 3. Slices

### R0: Tamagui + Vite 8 spike (throwaway branch `spike/tamagui-vite8`, never merged). Size: S–M.

**Steps:**
1. Run `npm view` for:
   - the two Fontsource packages
   - `@heroicons/react`
   - `tamagui` and `@tamagui/vite-plugin`
   - `@super-calendar/dom` (to read its licence)
2. Install Tamagui and add `tamaguiPlugin` (extraction off). Record the plugin order relative to `react()` and `tailwindcss()`.
3. Write a minimal config:
   - one `light` theme whose values are the existing CSS variables
   - fonts
   - media equal to Tailwind's breakpoints (sm 640, md 768, lg 1024, xl 1280)
4. Render Button, Dialog, AlertDialog, Checkbox, ToggleGroup and Sheet temporarily on `LoginPage`.

**What to check:**
- dev, lint and build are clean under TypeScript 6.
- No React 19 warnings.
- Whether `react-native-web` is required.
- No CSS-variable name collisions with Tailwind's `--color-*` or the app's `--bg`, `--fg`, `--line` and `--shadow`.
- Tailwind utilities on wrappers still apply.
- `var()` theme values work.
- Bundle size difference, in gzip.
- Behaviour under a strict CSP (`style-src 'self'`).

**Acceptance:** a written go/no-go note with these numbers. Delete the branch afterwards.

**Risk:** high. This slice exists to absorb that risk.

### R1: Light mode only. Size: S. Does not depend on R0.

**Delete:**
- `src/entities/theme/`
- `src/features/switch-theme/`
- `src/app/providers/SessionThemeSync.tsx`

**Edit:**
- `app/providers/AppProviders.tsx`: remove ThemeProvider and SessionThemeSync.
- `widgets/app-shell/ui/Topbar.tsx`: remove both `<ThemeSwitcher compact />` uses. The phone row keeps only TermSelector.
- `entities/session/model/SessionContext.ts` and `AuthProvider.tsx`: drop `savedTheme`.
- `index.html`: delete the pre-paint script and set `<meta name="color-scheme" content="light">`.
- `app/styles/index.css`: delete the `[data-theme='dark']` block.
- `shared/ui/icons.tsx` and `index.ts`: remove `SunIcon`, `MoonIcon` and `MonitorIcon`.
- `shared/lib/test/setup.ts`: remove the `data-theme` reset.
- `shared/api/types/api.ts`: add the comment "unused by the light-only UI; kept for contract parity".

**Acceptance:**
- Grep of `src/` finds no `data-theme`, `useTheme`, `ThemeSwitcher` or `SessionThemeSync`.
- Manual:
  - With the OS in dark mode, the app stays light.
  - The Topbar looks right at 375 px and 1440 px.
  - Login works with both the mock and the real API.

**Risk:** low.

### R2: Brand assets (fonts, Heroicons, ACLC logo). Size: S–M. Does not depend on R0.

**Fonts:**
- Import both Fontsource packages in `app/main.tsx`.
- In `index.css` `@theme inline`, set `--font-sans: 'Funnel Sans Variable', …` and add `--font-display: 'Funnel Display Variable', …`.
- Make `h1` and `h2` use `font-display` (`@layer base`). Use it explicitly on the Logo wordmark and the KPI numbers.

**Icons:**
- Rewrite `shared/ui/icons.tsx` with the same export names. Each export wraps a `@heroicons/react/24/outline` icon with a default size of 18×18, `aria-hidden`, and spread props. Heroicons sets no size of its own.
- Mapping:
  - Eye → EyeIcon; EyeOff → EyeSlashIcon
  - Grid → Squares2X2Icon; Sliders → AdjustmentsHorizontalIcon
  - Calendar → CalendarDaysIcon; Spark → SparklesIcon
  - AlertTriangle → ExclamationTriangleIcon; Archive → ArchiveBoxIcon
  - LogOut → ArrowRightStartOnRectangleIcon; Menu → Bars3Icon; X → XMarkIcon
  - Chevron, Check, Plus, Key, Clock, Briefcase and ArrowLeft keep their names
  - CircleX → XCircleIcon; Lock → LockClosedIcon; Users → UsersIcon
  - Building → BuildingOffice2Icon; Book → BookOpenIcon; Graduation → AcademicCapIcon
  - Layers → Square3Stack3DIcon; Boxes → CubeIcon
  - Upload → ArrowUpTrayIcon; Download → ArrowDownTrayIcon; ArrowUp → ChevronUpIcon
- **For the user to pick:**
  - Rooms (DoorIcon): HomeModernIcon or MapPinIcon.
  - Departments (NetworkIcon): BuildingLibraryIcon or RectangleGroupIcon.

**Logo:**
- Copy the JPG to `shared/ui/assets/aclc-mandaue-logo.jpg`.
- `Logo.tsx`: replace the SVG with `<img … class="rounded-full">` plus the "Sched Matrix" wordmark in Funnel Display. Add `size?: 'md' | 'lg'` for AuthLayout.
- Favicon: `public/favicon.png` made from the logo; update `index.html`.

**Acceptance:**
- Every icon shows at a consistent size.
- Decide by eye whether to keep Heroicons' 1.5 stroke or use 1.75.
- Time columns stay aligned. Check that Funnel Sans has `tnum` for `tabular-nums`.
- The 11 px captions are readable at 375 px.
- The logo is crisp.

**Risk:** low.

### R3: Tamagui foundation (only if R0 says go). Size: S.

**New files:**
- `shared/ui/tamagui/tamagui.config.ts`:
  - tokens (space, size, and radius matching the Tailwind lg, xl and 2xl values)
  - zIndex tokens ordered drawer < dialog < toast
  - `themes: { light }` mapped to the CSS variables, so `index.css` stays the single source of colour
  - fonts `body` and `heading`
  - media equal to Tailwind's breakpoints
  - no prefers-color-scheme theme
  - the `TamaguiCustomConfig` module declaration
- `shared/ui/UiProvider.tsx`: `<TamaguiProvider defaultTheme="light">`, as the outermost provider.

**Edit:**
- `vite.config.ts`: add the plugin, as proven in R0.
- `eslint.config.js`: `no-restricted-imports` for `tamagui`, `@tamagui/*` and `@heroicons/react/*`, allowed only in `src/shared/ui/**`.

**Acceptance:**
- Every page looks identical.
- The console is clean.
- The bundle difference is recorded.

### R4: Move shared/ui primitives to Tamagui, keeping their public props. Size: M–L. One commit per group.

- **4a. Button and Spinner.**
  - Keep `variant`, `loading`, `fullWidth`, `type`, `form` and `aria-busy`.
  - Add `size?: 'md' | 'lg'`, which replaces the `h-10!` hack in FormModal.
  - `buttonClassName` stays on Tailwind for router `Link`s. This is the documented exception.
- **4b. Checkbox and CheckboxGroup.** Rebuild on Tamagui Checkbox + Label behind the existing `checked`/`onChange` contract.
- **4c. SegmentedChoice → ToggleGroup** (`type="single"`). Keep the generic props and an accessible name through the legend.
- **4d. Modal, FormModal and ConfirmDialog → Dialog and AlertDialog.**
  - Keep the props.
  - While `busy`, ignore Escape and outside presses.
  - Return focus to the opener.
  - Keep the size and scroll rules.
  - Check that ResolveModal → OverrideWarningModal stacks correctly, and that Toast stays above the dialogs.
- **4e. New `shared/ui/Drawer.tsx`** (Sheet) for the mobile sidebar. The current drawer has no focus trap and no Escape, so this fixes accessibility.

**Acceptance:**
- No page changes, apart from the `h-10` hack.
- Manual at 375 and 1440 px:
  - every FormModal
  - ConfirmDialog for archive actions
  - Problem Reports resolve → override
  - the SegmentedChoice uses
  - the checkboxes
  - the mobile drawer
- New controls have touch targets of at least 44 px.

**Risk:** medium (event contracts, stacking, focus).

### R5: Consistency cleanup (no blanket Tailwind rewrite). Size: S–M.

- **New `shared/ui/IconButton`** (Tamagui), used for the close buttons in Modal, Sidebar and Toast, and for the Topbar menu button.
- **Light restyle of `Timetable.tsx` and its legend.** Heading font only, and keep the 6-column grid.
- **Remove dead tokens.** For example, `--accent-solid` duplicates `--accent` once there is no dark mode.
- **Keep the URL-driven `Link` tabs** in ConfigurationPage. Tamagui Tabs would duplicate router state.
- **Optional:** raise `RowButton` from 32 px to a 44 px touch target.

### R6: Grouped block picker (D3). Size: S.

- `SelectInput` gets `groups?: { label; options }[]`, which renders `<optgroup>`.
- Use it in MasterScheduleView (block mode) and ExportCard (block scope): one group per course, with options in year order.
- CSV file names stay the same.

### R7 (optional, only after D5 is approved): super-calendar spike. Same throwaway pattern as R0.

## 4. Mobile and accessibility notes

- Tamagui media equal the Tailwind breakpoints, hard-coded once in the config.
- At 375 px, Dialog stays centred; it is not adapted into a Sheet (KISS).
- Timetable keeps `min-w-[52rem]`, horizontal scroll and its sticky time column.
- `prefers-reduced-motion` must also reach Tamagui animations. Use no animation driver at first.

## 5. Risks, open questions, rollback

**Risks:**
- **Cascade conflict.** Tamagui's runtime CSS beats Tailwind's layered utilities. Rule: style Tamagui components only with Tamagui props, and put Tailwind on wrappers.
- **CSP (B9).** Runtime style injection may force `'unsafe-inline'` or a nonce. R0 measures this. If it is a blocker, use compiler extraction or D2.
- **Existing Vitest suites under jsdom may break.** They are not a gate. Ask the user before running `npm test`.
- **`react-native-web` bundle growth.** If it is required, set a budget with the user after R0.

**Open items:**
- Fontsource package names and `tnum` support.
- The Rooms and Departments icons.
- A higher-resolution logo.
- The super-calendar licence.
- `users.theme` stays (recommended).

**Rollback:**
- Each slice is its own merge commit, undone with `git revert -m 1 <merge>`.
- R1 and R2 do not depend on Tamagui.
- Tamagui is reached only through `shared/ui`, so removing it never touches pages.

## 6. ADR drafts (saved to the vault only after the user decides)

**ADR-M08: Light-only UI; theme field kept and ignored.**
- Remove all theme UI and code paths in the frontend.
- Keep the `theme` API field and the `users.theme` column, inert; no migration.
- Rejected alternatives:
  - Hide only the switcher: dead code stays.
  - Remove the field end to end: needs backend and migration work for no gain, and breaks parity with the mock.
- Consequence: less code, and no inline script, which unblocks CSP.

**ADR-M09: Tamagui for interactive primitives behind `shared/ui`.**
- After a passing spike, use Tamagui for Button, Spinner, Checkbox, ToggleGroup, Dialog/AlertDialog and Sheet, inside `shared/ui` only.
- Tailwind stays for layout and the other components.
- ESLint forbids importing Tamagui outside `shared/ui`.
- The CSS variables stay the single source of colour.
- New components come from Tamagui first.
- Rejected alternatives: full migration; Radix (kept as the fallback); no library.

**ADR-M10: Funnel typefaces, Heroicons and the ACLC logo.**
- Fontsource variable fonts, with self-hosting as the fallback.
- Heroicons 24/outline behind the same `icons.tsx` exports.
- The ACLC logo in `Logo.tsx` and as the favicon.
- Palette unchanged.
- Rejected alternatives: the Google Fonts CDN (third-party, and a CSP origin to allow); Lucide icons.

**ADR-M11: Web-only libraries; React Native and decorative libraries rejected.**
- No React Native-only library.
- `<optgroup>` for the block hierarchy.
- `@xyflow/react` only if a flow view is ever needed.
- Keep `Timetable`; revisit super-calendar for drag-to-override once its licence is confirmed.
- Skip animmasterlib and three.js.

---

## R0 result (2026-11-30): NO-GO on Tamagui as planned

The spike used branch `spike/tamagui-vite8` (commits 974e5ef and the CSP commit 8c40eac). Its base predates R1/R2, which does not change the findings. The branch is kept until the user decides; it is never merged.

| Check | Result |
|---|---|
| Versions | `tamagui`, `@tamagui/config` and `@tamagui/vite-plugin` 3.3.3. The plugin's peer is `vite ^8.0.3`, so it is OK for Vite 8. |
| TypeScript 6 / build | `tsc -b` and `vite build` pass with 0 errors. |
| Lint | 1 error: the empty `TamaguiCustomConfig` interface (no-empty-object-type). It is trivial to suppress. |
| Dependencies | The Vite plugin hard-depends on `react-native-web`. Install added **435 packages**, including `react-native`, `react-native-reanimated` and `react-native-worklets`. |
| Bundle (6 components on one page) | JS grew from 131.7 kB to **233.0 kB gzip (+101 kB, +77%)**; modules went from 169 to 683. Everything is in the main chunk. CSS is unchanged, because extraction is off. |
| CSS variables | Tamagui uses its own `--c-*`, `--t*` and `--f-*` names, so no clash with Tailwind. Its theme keys become global variables, though (`--background`, `--color`, `--accent`), so they must not share app variable names: mapping `accent` created a self-referencing `--accent` that would break the app's accent everywhere. It also adds a global `body{background,color}` rule. |
| CSP (security follow-up B9) | It injects styles at runtime: `insertRule` into a `<style id="_tamagui-styles">`, plus a React 19 inline `<style precedence>` holding the theme and token CSS. The inline block needs `style-src 'unsafe-inline'` or a nonce. |
| API drift | Docs mix versions 1.x, 2.x and 3.x, for example `Sheet.Frame` is gone and the config import is `@tamagui/config/v5`. |
| Not checked | No browser render (not needed for the decision). Untested whether compiler extraction would shrink the runtime and remove the inline `<style>`. |

**Verdict:** the cost is out of proportion for a web-only app: +101 kB gzip, a React Native dependency tree, and an inline-style CSP exception. These replace about six small hand-made components. **Recommendation: take D2.** Keep the Tailwind kit, and add **headless Radix primitives** (Dialog, AlertDialog, Checkbox, ToggleGroup, Popover, a Dialog-based Drawer) behind the same `shared/ui` props. That keeps the R4 scope (accessible focus trap, Escape, arrow keys, mobile drawer) at a fraction of the size, with no runtime style injection. Licences and React 19 / Tailwind v4 fit are checked first.

**User decision (2026-11-30): keep Tamagui anyway.** D1 goes ahead with Tamagui; D2 is not taken. R3 and R4 proceed with these mitigations:
- Theme keys never reuse app CSS variable names. Use Tamagui's standard keys plus `brand`/`brandRed`, mapped to `var(--accent)`/`var(--brand-red)`.
- Neutralise Tamagui's global `body{background,color}` rule so the app's own body colours stay.
- Pin the exact Tamagui 3.3.3 versions. Tamagui is imported only inside `src/shared/ui/**` (ESLint).
- CSP follow-up B9 must allow `style-src 'unsafe-inline'` (or a nonce) for Tamagui's runtime styles. Recorded in SECURITY_FOLLOWUPS.
- Bundle +~100 kB gzip accepted. Compiler extraction is left as a later optimisation.
