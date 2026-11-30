# 0008 — Club dashboard: Vite + React + Tailwind
- Status: Accepted
- Date: 2026-11-10
- Spec refs: §9.1 ("React with Vite or Next.js, Tailwind"), §4.2, §5.2

## Decision
`apps/admin` is a **Vite + React + TypeScript SPA with Tailwind**, served as static files. It hosts both the
club dashboard (A01–A15) and the platform admin area (A16, role-gated). Tailwind config consumes
`packages/ui-tokens`. Routing: React Router (or TanStack Router); server state: TanStack Query; forms validated
with the shared zod schemas. E2E with Playwright.

## Consequences
- No server rendering needed (authenticated, desktop-first tool); static hosting is cheap and simple.
- Auth is token-based against the API (audience `club`), same API conventions as mobile.

