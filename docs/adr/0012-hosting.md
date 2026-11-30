# 0012 — Hosting & region
- Status: **Proposed** (decision needed from founder before S2)
- Date: 2026-11-10
- Spec refs: §9.11 ("container to a managed host in a UK or EU region, managed Postgres with PostGIS and PITR, managed Redis"), §11 (international transfers), §16.3 A8

## Context
Hosting was not researched in the Spec. Requirements: UK/EU region (UK GDPR, prefer UK), managed Postgres 16
with PostGIS + btree_gist + point-in-time recovery, managed Redis, container hosting for `api` + `worker`,
S3-compatible storage, static hosting for `apps/admin`, low ops burden for a solo founder, no lock-in.

## Options
| Option | Pros | Cons |
|---|---|---|
| **A. AWS eu-west-2 (London)**: ECS Fargate, RDS Postgres (PostGIS), ElastiCache Redis, S3, SES, Secrets Manager | UK data residency; mature PITR; full Floci parity for local/CI incl. IaC; scales far beyond pilot | More setup/IaC; more moving parts for one person |
| **B. PaaS in UK/EU** (e.g. Render, Railway, Fly.io) + managed Postgres with PostGIS + managed Redis + Cloudflare R2 | Fastest to ship; minimal ops | Check each provider for PostGIS/btree_gist support, PITR, UK/EU region, Redis persistence; less Floci relevance |
| C. Hybrid: PaaS for compute, Neon/Supabase-style Postgres, Upstash Redis | Cheap at low volume | More vendors, more DPAs, BullMQ + serverless Redis needs care |

## Recommendation (pending)
Keep the code **cloud-agnostic** (containers, Postgres, Redis, S3 API, SMTP/SES via adapter — ADR-0010) so this is
reversible. For the pilot, choose based on the founder's comfort with ops: **A** if you want UK residency and
production-grade foundations from day one (Floci then also covers IaC testing); **B** if speed to pilot matters most.
Verify before deciding: PostGIS + btree_gist availability, PITR retention, region, backups export, pricing at pilot scale.

## Consequences
Decide before S2 (payments/webhooks need a stable public staging URL).

