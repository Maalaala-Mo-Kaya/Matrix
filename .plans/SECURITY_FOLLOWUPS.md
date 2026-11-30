# Security follow-ups

These come from the Phase 1 frontend audit on 2026-11-29: branch `worktree-agent-acaf38b072e5698f5`, diff `e55817a..2424236`.

## Fix in the frontend now

- [ ] **HIGH: mock fixtures ship in production, and the mock is the fail-open default.** The fixtures are the dev password, the answers and the question text.
  - **Where:**
    - `src/shared/api/index.ts:9`
    - `src/shared/config/index.ts:3`
    - `src/shared/api/mock/mockApi.ts:118`
  - **Fix:**
    1. Inline the env check in `api/index.ts`.
    2. Mark the instance as `/* @__PURE__ */ createMockApi()`.
    3. Fail closed: use the mock only when `import.meta.env.DEV || VITE_API_MODE === 'mock'`.
    4. Throw from the Vite config when a production build requests the mock, unless `ALLOW_MOCK_BUILD` is set.
    5. Add a CI check that fails if `dist/` contains `matrix.mock.` or any fixture string.
  - Steps 1 and 2 were tested by the auditor: the http build had 0 of the 10 fixture literals.
- [ ] **Low:** the `httpApi` stub should return a rejected promise rather than throw synchronously; the sync throw escapes `.catch` in `AuthProvider`.
- [ ] **Low:** add `spellCheck={false}`, `autoCapitalize="off"` and `autoCorrect="off"` to the answer fields, and consider `type="password"` for them.
- [ ] **Low:** the mock stores a user-chosen new password in plaintext in localStorage. Add a dev-only notice, or hash it.

## Backend phase (must be done server-side)

- **B1. Recovery questions:** the defaults are public facts (school name, city, founding year), so they are guessable. Decide on:
  - admin-defined questions at setup
  - longer or exponential lockouts
  - notifying the admin on recovery attempts
  - an optional second factor
- **B2. Lockout:** keep it in the DB as one account counter plus per-IP limits.
  - Increment atomically.
  - Check the lock before comparing answers.
  - Also check the lock in `reset`.
- **B3. Login throttling** with per-IP and global limits and backoff. Hash with argon2id and compare in constant time. Cap password length at about 256 characters.
- **B4. Session:**
  - an HttpOnly, Secure, SameSite cookie
  - CSRF protection on every POST/PUT (an Origin check plus a header or token)
  - regenerate the session ID on login
  - a password reset invalidates every session
  - `Cache-Control: no-store`
- **B5. Reset token:**
  - high-entropy, bound to the verified recovery
  - valid for about 10 minutes and usable once
  - stored hashed, and invalidated on a new verify or lock
  - rate-limited
  - a generic error, and the request body is never logged
- **B6.** Every non-public endpoint checks the session on the server; the route guards are only for UX.
- **B7.** Validate API responses at the `httpApi` boundary (`Session.theme`, the text fields).
- **B8.** Hash the answers with argon2id. Normalize with NFKC, collapse whitespace and lowercase, then compare in constant time. Check new passwords against a breached-password list.
- **B9.** Add CSP and security headers. (The inline theme script is gone since R1, light-only.) Tamagui (user decision 2026-11-30) injects runtime styles, including an inline `<style>`, so the CSP needs `style-src 'self' 'unsafe-inline'` or a nonce. Keep `script-src 'self'` strict.
- **Info:**
  - the logout failure is swallowed silently
  - the recovery questions are readable without auth, which is acceptable but should be recorded as intended
  - add a hidden `username` field for password managers

## What passed

- `npm audit`: 0 vulnerabilities.
- No XSS sinks.
- No open redirects.
- The reset token is held only in React state.
- Login and recovery errors don't reveal which part was wrong (no enumeration).
- The inline pre-paint script is static.
