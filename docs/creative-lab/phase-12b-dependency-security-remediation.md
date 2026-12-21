# Phase 12B Dependency Security Remediation

## Scope

This phase was performed locally on `main` without commit, push, deployment, dependency-force-fix, or payment orders. Existing dirty work was preserved.

## Baseline

- Node: `v22.23.2`
- npm: `11.10.0`
- Installed: React `18.3.1`, React DOM `18.3.1`, React Router DOM/Router `6.30.6`, Vite `4.5.14`, `@vitejs/plugin-react` `3.1.0`.
- `npm audit --omit=dev`: 2 vulnerabilities (1 high, 1 moderate), both through React Router 6; the available fix is the breaking `react-router-dom@7.18.8` migration.
- `npm audit`: 11 vulnerabilities (1 low, 8 moderate, 1 high, 1 critical), including the development Vite/esbuild chain and ESLint-era transitive packages.
- `npm outdated --json`: could not complete in the restricted/offline environment (`ENOTCACHED` while resolving `gsap`); no upgrade was inferred from that incomplete command.

The first JSON audit attempt was affected by the restricted npm cache; the authoritative rerun reproduced the advisories above. No Router or Vite migration was performed because both available fixes are breaking upgrades requiring compatibility work. `npm audit fix --force` was not run.

## Hardening verified

- Vite and Creative Lab local servers use loopback defaults (`127.0.0.1` in test/export servers; Vite's default localhost binding for the normal dev command).
- No `0.0.0.0`, public tunnel, disabled host validation, or wildcard filesystem setting was introduced.
- Existing CSP, Cashfree, AdSense, payment, token, ZIP, and customer-data protections were not changed by this phase.

## Verdict

Dependency security readiness: **NOT READY**. Production has unresolved high/moderate React Router advisories; development has one critical Vite/esbuild advisory. A tested migration is required before release.

