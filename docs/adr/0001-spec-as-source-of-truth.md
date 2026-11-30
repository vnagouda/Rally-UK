# 0001 — Spec v1.0 is the source of truth; record deviations
- Status: Accepted
- Date: 2026-11-10
- Spec refs: whole document

## Context
The repo started as a multi-sport "Playo for the UK" prototype with its own docs (`CLAUDE.md`,
`docs/ARCHITECTURE.md`, `docs/BUILD-PLAN.md`, a Prisma schema). The founder then produced the
*Rally Build Specification v1.0*, which is researched, testable (rule IDs) and contradicts the
earlier docs in many places. The product must stay maintainable for years by a solo founder plus AI agents,
so there must be one unambiguous source of truth and a visible trail for every change.

## Decision
1. The Spec v1.0 overrides every earlier document and the existing code.
2. Deviations from the Spec are allowed only through an ADR in `docs/adr/` **and** an entry in
   `docs/spec/AMENDMENTS.md`. Gaps/ambiguities found in the Spec are logged there too with a proposed resolution.
3. The Spec file itself is treated as immutable. A future v1.1/v2 is a new file; AMENDMENTS gets folded in at that point.
4. Living docs: `PRD.md` (requirements + gaps), `MEMORY.md` (one-page recall), `LOG.md` (append-only history), `AGENTS.md` (agent rules).

## Consequences
- Old docs rewritten; old Prisma schema and shared enums are legacy and will be deleted in S0.
- Every agent session starts from `MEMORY.md` and ends with a `LOG.md` entry.
- Small overhead per decision, large saving in "why is it like this?" questions later.

