# Codebase Concerns

## Tech Debt

None currently open.

## Known Bugs

None currently open. One class of bug worth flagging as a recurring risk, found and fixed twice
in the same week (`recurring.component.html`, issues #43/#44 follow-up):

**`min`/`max` native attributes on an `<input>` bound with `[formField]` break the production
build, undetected by `npm test`:**
- Risk: Angular's template compiler raises `NG8022` ("Setting the 'min'/'max' attribute is not
  allowed on nodes using the '[formField]' directive") only during AOT compilation (`ng build`/
  `ng serve`) — Karma's JIT-based test runner (`npm test`) never exercises this code path, so a
  reintroduction of this pattern passes the full test suite while breaking `npm start` and the
  production build.
- Files: any Signal Forms field (`[formField]="..."`) — don't add `min`/`max`/other native
  validation attributes alongside it; range validation belongs in the field's `validate()`/
  `min()`/`max()` Signal Forms functions instead (see `recurring.component.ts`'s `dueDay`
  handling for the correct pattern).
- Mitigation: the `build` job in `ci.yml` builds the production image on every PR, so this now
  fails in CI. Run `npm run build` locally to see it before pushing.

## Security Considerations

**JWT stored in localStorage:**
- Risk: `localStorage` is readable by any JS running on the page, so a single XSS vulnerability anywhere in the app (including a third-party dependency) can exfiltrate the auth token.
- Files: `src/app/core/auth/auth.service.ts` (`localStorage.getItem/setItem/removeItem(TOKEN_KEY)`)
- Current mitigation: Token expiry is checked client-side via JWT `exp` claim before treating the user as authenticated, and `auth.interceptor.ts` ends the session on 401/403 responses and tells the user on the login screen.
- Recommendations: Consider httpOnly cookie-based token storage (requires backend cookie support) if XSS surface grows; ensure no user-supplied content is rendered via `innerHTML`/`bypassSecurityTrust*` anywhere in the app (not currently observed).

**No client-side input sanitization layer beyond Angular defaults:**
- Risk: App relies entirely on Angular's built-in template sanitization; no explicit bypasses found.
- Recommendations: None needed unless a future feature introduces raw HTML rendering (e.g. markdown notes) — audit at that time.

## Performance Bottlenecks

None known. Filtering 500 transactions took 119 ms in a local Chromium run (2026-12-30).

## Fragile Areas

**Auth token expiry check via manual JWT decode:**
- Files: `src/app/core/auth/auth.service.ts`
- Why fragile: Manually splits and `atob()`-decodes the JWT payload without validating token structure beyond a try/catch; any change to token format (e.g. backend switching claim names) silently breaks `isAuthenticated` rather than failing loudly.
- Safe modification: If backend JWT shape changes, update the `payload.exp` access here; add a unit test asserting behavior for malformed tokens.

**401 vs 403 handling relies on a backend-specific undocumented convention:**
- Files: `src/app/core/auth/auth.interceptor.ts`
- Why fragile: Backend uses 401 only for a bad login credential; a missing/invalid/expired token on protected routes comes back as 403 (Spring Security). This couples frontend auth-failure handling to an implicit backend behavior contract not enforced by any shared type or cross-repo test — see the equivalent note in `aque-backend`'s architecture doc.
- Safe modification: Any change to `aque-backend`'s Spring Security exception handling (e.g. a custom `AuthenticationEntryPoint` returning 401 for expired tokens) would silently break logout-on-expiry here without a compile or runtime error on either side.

## Scaling Limits

Not applicable — SPA with no client-side data volume constraints observed (all lists rendered from filtered API responses, no unbounded in-memory collections).

## Dependencies at Risk

None flagged. Stack is current: Angular 21.2.x, RxJS 7.8, TypeScript 5.9, Tailwind 4.2, ApexCharts 5.10.

## Browser Support

- Firefox and desktop Safari have no `<input type="month">` picker: the header shows the month in
  words there, and the only way to change it is the previous/next/"Hoje" buttons.
- Safari has never been tested. No person has listened to the app with a screen reader yet; the
  script for that is in `docs/screen-reader-script.md`.

## Test Coverage Gaps

No spec file of their own: `layout.service.ts`, `goal.service.ts`, `person.service.ts` and the three
children of Metas (`monthly-availability`, `pending-assets`, `asset-picker`). The children and both
HTTP services are exercised through the page specs; `layout.service.ts` only through the app shell,
which never fires a real screen-width change.
