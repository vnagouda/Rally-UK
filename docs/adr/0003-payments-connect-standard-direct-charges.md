# 0003 — Payments: Stripe Connect Standard, direct charges, split Model A
- Status: Accepted (supersedes "platform-as-merchant + Connect payouts to hosts")
- Date: 2026-11-10
- Spec refs: §10, §6.3, §6.7, R-PAY-*, R-SPLIT-*

## Context
At 0% commission, any model where the platform is merchant of record (destination charges, separate charges
and transfers) makes the founder pay every Stripe fee, refund and dispute. The earlier design also paid hosts
via Connect payouts, which requires KYC for every player who hosts.

## Decision
- **Stripe Connect Standard accounts** for clubs; **direct charges** created on the club's account.
  The club is merchant of record, pays Stripe fees, owns disputes, sees everything in its own Stripe dashboard.
- **Platform fee** = `round(amount × bps / 10000) + fixed_pence` per club, default 0, admin-only, audited, new PaymentIntents only.
- **Split Model A**: booker pays 100% at checkout; joiners pay their share at join; at the drop-out cutoff the
  booker's PaymentIntent is **partially refunded** by the sum of paid shares. No player ever receives a payout,
  so no player KYC.
- Every Stripe mutation uses a domain-derived idempotency key; confirmation only via webhook.

## Consequences
- Club bears ~1.5% + 20p per joiner charge plus non-returned fees on refunded portions (disclose in club agreement; optional per-club handling fee).
- Saved cards are per club (customers live on connected accounts) — MVP ships without saved cards.
- Express accounts + destination charges are a Phase 2 fallback for clubs without Stripe (requires a non-zero fee).
- Must verify V-PAY-1…5 (incl. Apple Pay on connected accounts in RN SDK) before pilot.

