# 0011 — API & schema evolution / backward compatibility
- Status: Accepted
- Date: 2026-11-10
- Spec refs: §8.1, §9.11, §5.0 (forced update), §12

## Context
Mobile apps in the wild lag behind the API by weeks or months; the DB is shared by API versions during rolling
deploys. A long-lived product must evolve without breaking installed apps or corrupting data.

## Decision
**API**
- URL-versioned (`/v1`). Within a version, changes are **additive only**: new optional fields, new endpoints, new enum values.
- Clients must tolerate unknown fields and unknown enum values (render a safe fallback).
- Breaking change → new endpoint or `/v2` for that resource; old one kept until the minimum supported app version no longer uses it.
- Support at least the **current and previous store release (N-1) for ≥ 90 days**. `min_supported_version`
  (remote config, forced update screen) is a last resort, not a migration tool.
- Contracts are zod schemas in `packages/shared`; OpenAPI is generated from them; CI fails on unintended breaking diffs.

**Database**
- Forward-only SQL migrations; never edit an applied migration.
- **Expand → migrate → contract** across at least two deploys for renames/removals/type changes.
- Migrations run before app rollout and must be compatible with the currently running app version.
- Status enums: adding values is fine; removing requires a contract phase.

**Jobs & events**
- Job payloads and outbox events are versioned (`type`, `v`); consumers handle the previous version during rollout.

## Consequences
- Slightly more ceremony on renames; no "update the app or it breaks" incidents.

