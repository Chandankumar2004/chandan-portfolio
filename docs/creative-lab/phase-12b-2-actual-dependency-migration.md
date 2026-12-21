# Phase 12B-2 Actual Dependency Migration

## Migration implemented

Official npm registry access was verified and the approved migration was executed locally:

```text
npm install --save-exact react-router-dom@7.18.8 vite@8.4.5 @vitejs/plugin-react@6.3.1
```

Before: React Router DOM/Router `6.30.6`, Vite `4.5.14`, plugin-react `3.1.0`.

After: React Router DOM/Router `7.18.8`, Vite `8.4.5`, plugin-react `6.3.1`.

React and React DOM remain `18.3.1`; Node `22.23.2` satisfies all selected package engines. The SPA `BrowserRouter` architecture and every public route contract remain unchanged.

## Compatibility repairs

Vite 8 emits base-36/mixed-case asset hashes and may add `crossorigin` to stylesheet links. The gift metadata regression assertion was made format-compatible without weakening its requirement that compiled JS/CSS assets are referenced. The custom notification browser harness now includes the official React Refresh preamble required by the upgraded Vite React plugin.

## Security results

- Before production audit: 2 vulnerabilities (1 high, 1 moderate), through React Router 6.
- Before full audit: 11 vulnerabilities (1 critical, 1 high, 8 moderate, 1 low).
- After `npm audit --omit=dev`: **0 vulnerabilities**.
- After `npm audit`: **0 vulnerabilities**.
- Resolved advisory paths: React Router open redirect/constructor injection/ReDoS findings; Vite/esbuild development-server finding; related glob/rimraf/semver toolchain findings.
- `npm ls react react-dom react-router react-router-dom vite @vitejs/plugin-react`: valid, compatible tree.

## Verification

- `npm run lint`: passed.
- `npm run build`: passed; `dist/gift.html` generated successfully.
- `npm run test:lab`: 274 passed, 0 failed, 1 documented Windows symlink skip; notification rendering 15/15 passed.
- `node --test scripts/gift-html.test.mjs`: 15/15 passed.
- `git diff --check`: passed.
- Existing build warnings remain limited to the known `three-stdlib` direct-eval warning and large bundle warning.

## Not performed / remaining blockers

No hosted browser acceptance, Cashfree orders, commit, push, or deployment was performed. The seven owner/legal fields remain unfilled for Phase 12C. Existing video evidence remains valid because renderer/encoder source was unchanged; no payment orders were created.

Final verdict: dependency migration **implemented and locally verified**; local functional readiness **pass**; overall release readiness remains **blocked by legal and hosted/gateway acceptance prerequisites**.

