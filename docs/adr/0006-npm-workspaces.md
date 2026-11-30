# 0006 — Monorepo tooling: npm workspaces (deviation from Spec)
- Status: Accepted
- Date: 2026-11-10
- Spec refs: §9.1 ("pnpm workspaces and Turborepo") — **amended**, see AMENDMENTS A-001

## Context
The repo already uses npm workspaces with an installed lockfile. Expo + React Native have historically had
friction with pnpm's symlinked `node_modules` (needs `node-linker=hoisted`). The founder prefers not to switch now.

## Decision
- Keep **npm workspaces** (`apps/*`, `packages/*`), committed `package-lock.json`, `npm ci` in CI.
- Turborepo may be added later for task caching — it works with npm workspaces, so this is not a one-way door.
- Pin Node LTS via `.nvmrc` and `engines`.

## Consequences
- No migration work now. If install times or disk use become painful, revisit with a superseding ADR.

