# Phase 1 (Frontend): Authentication, Login and Themes

**Status:** spec, written 2026-11-29. This covers the **frontend only**. The backend (Phase 1 API) comes later, so every API call goes through one adapter with a **mock implementation**. When the API exists, swapping the mock for `fetch` should be a one-file change.

## Changes from the flowchart (decided by the user, 2026-11-29)

| Flowchart (pages 02–03) | Now |
|---|---|
| Username + password | **Password only.** There is a single administrator. |
| Recovery key / answer | **Security questions.** The system sets them by default, and the admin can edit them later in Configuration. That editor is out of scope here. |
| — | **Themes: Day / Night / System.** The default is System, which follows the OS. Only a logged-in user can change it. |

These rules from the flowchart stay:
- 3 wrong recovery attempts lock recovery for 5 minutes (D1.3, E1.2).
- A wrong password shows the error E1.1.
- The new password and its confirmation must be valid and must match.
- Log out ends the session and returns to Login.

## 1. Visual reference

`.plans/References/LoginReference.png` sets the **style only**. Do not copy its brand, logo or wording.

- **Layout:** a plain page background with no card and one centered column (max-width about 440 px). The logo and product name sit at the top, then a centered title (semibold, about 22 px) and a muted subtitle.
- **Form fields:** each label is semibold, about 14 px, and sits *above* its input. Inputs are full width, 48 px tall, with a 1 px light-gray border, 6–8 px radius and 16 px inner padding.
- **Password field:** has an **eye toggle** inside, on the right, with an aria-label of Show/Hide password.
- **Helper text:** small and muted. "Password strength: **Strong**" is colored green, amber or red.
- **Primary button:** full width, 48 px, indigo/violet (about `#4F46E5` by day), white medium text, 6–8 px radius.
- **Secondary link:** a centered line under the button, muted text plus an accent-colored link.
- **Font:** Inter or the system UI font. Generous vertical whitespace.

**Brand:** "Sched Matrix", with a simple inline-SVG logo mark (for example a 3×3 grid or calendar-matrix glyph) in the accent color.

## 2. Theme tokens

Use CSS variables on `:root` and override them with `[data-theme="dark"]`. Expose them to Tailwind v4 through `@theme inline`, so classes like `bg-surface`, `text-fg` and `border-line` work.

| Token | Day | Night |
|---|---|---|
| `--bg` page | `#FFFFFF` | `#0B1020` |
| `--surface` (inputs, panels) | `#FFFFFF` | `#121829` |
| `--fg` headings and body | `#1F2333` | `#E6E8F0` |
| `--muted` subtitles and helper text | `#6B7280` | `#9AA3B5` |
| `--line` borders | `#D1D5DB` | `#2A3249` |
| `--accent` button and links | `#4F46E5` | `#7C74FF` |
| `--accent-fg` text on the accent | `#FFFFFF` | `#FFFFFF` |
| `--focus` ring | accent at 40 % | accent at 50 % |
| `--danger`, `--warn`, `--ok` | `#DC2626`, `#D97706`, `#059669` | `#F87171`, `#FBBF24`, `#34D399` |

**Contrast:** text must meet WCAG AA in both themes.

## 3. Theme behaviour

- **Preference values:** `system`, `light` and `dark`, labelled **System**, **Day** and **Night**. It is stored in `localStorage["matrix.theme"]`, and the default is `system`.
- **Resolving the theme:**
  - `system` follows `matchMedia('(prefers-color-scheme: dark)')` and **updates live** when the OS theme changes.
  - The resolved value goes on `<html data-theme="light|dark">`, together with `style.colorScheme`.
- **No flash on load:** a tiny inline script in `index.html` applies the stored preference before React mounts.
- **Who can change it:** only a logged-in user. `ThemeSwitcher` (a segmented control: Day / Night / System, with icons) renders **only inside the authenticated layout**. Login and Forgot Password have no switcher; they use the saved preference, or System when there is none.
- **Saving:** call `api.setThemePreference(theme)`, which requires a session, *and* update localStorage. The backend will store it with the admin account later.

## 4. Routes

Add `react-router` (v7).

| Path | Who can open it | Content |
|---|---|---|
| `/login` | public; if already logged in, redirect to `/` | the password form |
| `/forgot-password` | public | the recovery flow (§6) |
| `/` | logged in only; otherwise redirect to `/login` | placeholder Dashboard (see below) |

**Placeholder Dashboard:**
- a top bar with the brand, `ThemeSwitcher` and a **Log out** button
- a heading "Dashboard", with the text "Dashboard Hub comes next"

**On startup**, `AuthProvider` calls `api.getSession()`. Show a minimal loading state until it answers, so the wrong screen never flashes.

## 5. Login screen (`/login`)

- **Title:** "Sign in to Sched Matrix". **Subtitle:** "Enter the administrator password."
- **Field:** a single **Password** field with the eye toggle and `autocomplete="current-password"`. It has autofocus.
- **Button:** "Sign in". It is disabled and shows a spinner while the request runs.
- **Errors:**
  - An empty submit shows an inline error: "Enter your password."
  - A wrong password shows E1.1: "Incorrect password." in `role="alert"`. The field is cleared and gets focus again.
- **Success:** go to `/`.
- **Link under the button:** "Forgot your password? **Reset it**" goes to `/forgot-password`.

## 6. Forgot Password (`/forgot-password`)

The flow is a 3-step wizard on the same centered layout. A small "Step N of 3" line sits under the title, and a "Back to sign in" link is on every step.

**Step 1: Answer the security questions**
1. On load, call `api.getRecoveryQuestions()`. It returns `{ questions: [{id, text}], lockedUntil: string|null }`.
2. If `lockedUntil` is in the future, show the **locked state** (below) and skip the form.
3. Otherwise show one text input per question. The label is the question text, the inputs use `autocomplete="off"`, and each must be filled in.
4. "Continue" calls `api.verifyRecoveryAnswers(answers)`. It returns `{ ok: true, resetToken }`, or `{ ok: false, attemptsLeft, lockedUntil }`.
5. On a wrong answer, show "One or more answers are incorrect. N attempts left." and clear the inputs.
6. **On the 3rd failure:** the recovery is locked for **5 minutes**, so show the locked state.

**Locked state (E1.2):** "Too many attempts. Try again in **mm:ss**." The countdown updates every second. At 0 the form reappears and the attempts reset; this matches the flowchart. The lock comes from the API (the mock persists it in localStorage), so **reloading the page does not reset it**.

**Step 2: Set a new password**
- Fields: **New password** and **Confirm password**, both with the eye toggle and `autocomplete="new-password"`.
- Show the strength line in the reference style:
  - **Weak:** under 8 characters
  - **Fair:** 8+ characters with letters and numbers
  - **Strong:** 12+ characters with letters, numbers and a symbol, or mixed case
- Rules: at least 8 characters, with at least one letter and one number, and the two fields must match. Errors are inline, and the field is linked to its error with `aria-describedby`.
- "Reset password" calls `api.resetPassword(resetToken, newPassword)`.

**Step 3: Done.** Show a success message, "Password reset. You can now sign in with your new password.", and a primary button "Back to sign in".

## 7. The API adapter (`src/shared/api/`)

```ts
export type ThemePreference = 'system' | 'light' | 'dark'
export interface Session { authenticated: boolean; theme: ThemePreference | null }
export interface AuthApi {
  getSession(): Promise<Session>
  login(password: string): Promise<{ ok: true } | { ok: false; code: 'E1.1' }>
  logout(): Promise<void>
  getRecoveryQuestions(): Promise<{ questions: { id: string; text: string }[]; lockedUntil: string | null }>
  verifyRecoveryAnswers(answers: { id: string; answer: string }[]):
    Promise<{ ok: true; resetToken: string } | { ok: false; attemptsLeft: number; lockedUntil: string | null }>
  resetPassword(resetToken: string, newPassword: string): Promise<{ ok: true } | { ok: false; message: string }>
  setThemePreference(theme: ThemePreference): Promise<void>   // rejects when no session
}
```

**Two implementations:**
- **`mock/mockApi.ts`** adds a 300–600 ms delay and keeps its state in localStorage under the `matrix.mock.*` keys: session flag, password hash or plain text (this is dev-only), recovery attempts, lock time and the issued reset token.
  - Answers are compared after trimming and lowercasing.
  - A reset token works once.
  - After a successful reset, the new password is the one that works.
  - The development password and the three default questions and answers live in `src/shared/api/mock/fixtures.ts`, together with a clear `// DEV ONLY` comment. Document where they are in `frontend/README.md`, but **don't print their values** in the README or in logs.
  - The default questions are: the name of the school, the city of the main campus, and the year the school was founded.
- **`http/httpApi.ts`** is a stub that throws "not implemented". It holds the planned REST paths as comments:
  - `GET /api/auth/session`
  - `POST /api/auth/login`
  - `POST /api/auth/logout`
  - `GET /api/auth/recovery/questions`
  - `POST /api/auth/recovery/verify`
  - `POST /api/auth/recovery/reset`
  - `PUT /api/preferences/theme`

`src/shared/api/index.ts` exports `api`, using the mock unless `import.meta.env.VITE_API_MODE === 'http'`.

## 8. Architecture: Feature-Sliced Design (FSD)

The user decided on 2026-11-29 that the frontend follows **Feature-Sliced Design v2** (feature-sliced.design). Every later phase uses the same structure.

**Layers, top to bottom.** A file may import only from layers **below** its own, never sideways into another slice of the same layer:

```
src/
  app/        providers (router, session, theme), global styles and tokens, entry wiring
  pages/      one slice per route: login/, forgot-password/, dashboard/
  widgets/    composed blocks: app-header/ (brand + theme switcher + logout), auth-layout/
  features/   user actions: auth-by-password/, logout/, password-recovery/, switch-theme/
  entities/   business models: session/ (current session state + getSession), theme/ (preference, resolve, apply to <html>)
  shared/     no business logic: ui/ (Button, TextField, PasswordInput, Spinner, Logo, StrengthMeter),
              api/ (AuthApi types, mock/, http/), lib/ (password rules, countdown hook), config/ (env)
```

**Slices and segments:**
- A slice is split into segments, using only the ones it needs: `ui/` (components), `model/` (state, hooks, types), `api/` (calls for this slice), `lib/` (helpers) and `config/`.
- Each slice has a **public API**, an `index.ts` at the slice root. Other code imports only that file, never paths deep inside the slice.
- `shared` and `app` have no slices; `shared` is split by segment instead.

**Rules:**
- Use the path alias `@/` → `src/`, set in both `tsconfig` and Vite. Imports look like `@/entities/session`, `@/shared/ui`, and so on.
- **Enforce the layer rules in lint.** Use `eslint-plugin-boundaries`, or the official `steiger` FSD linter as an `npm run lint:fsd` script, so that a forbidden import fails `npm run lint`.
- Tests sit next to the code they cover (`*.test.ts(x)`). Shared test helpers go in `src/shared/lib/test/`.
- In `frontend/README.md`, add a short "Project structure (FSD)" section covering the layers, the import rule and the public-API rule, plus the new `npm test` command.

## 9. Quality

- TypeScript is strict, and nothing gets an `any` type.
- Components are small and follow the FSD layout in §8.
- Remove the Vite boilerplate: `App.css`, the hero and logo assets, and the old `index.css` rules. `index.html` gets the title "Sched Matrix" and the theme pre-paint script.
- **Accessibility:**
  - every input has a `<label>`
  - errors use `role="alert"` or `aria-live`
  - focus rings are visible
  - keyboard-only use works
  - the eye toggle is a `<button type="button">`
- **Responsive:** no horizontal scroll at 375 px, and the layout looks right at 1440 px.
- **Tests:** Vitest + Testing Library + jsdom, run with `npm test` (that is, `vitest run`). Cover at least:
  1. theme resolution for system, light and dark, plus the live system change
  2. the switcher doesn't appear on `/login` and does appear after login
  3. a wrong password shows E1.1
  4. a correct password lands on the Dashboard
  5. logout returns to `/login`
  6. 3 wrong recovery attempts lock it with a countdown, and a reload stays locked
  7. the password rules and the mismatch error
  8. a full reset, after which the new password logs in and the old one fails
- **Must pass:** `npm run lint`, `npx tsc -b`, `npm test` and `npm run build`.
