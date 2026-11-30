<p align="center">
  <img src="apps/mobile/assets/icons/store/play-feature-graphic-1024x500.png" alt="Rally — Book. Play. Repeat." width="100%" />
</p>

<h1 align="center">Rally</h1>
<p align="center">
  <strong>Court booking and skill-matched badminton for UK clubs — built from the ground up for players and club operators.</strong>
</p>
<p align="center">
  <em>Pilot Club: Wimbledon Racquets &amp; Fitness Club (WRFC) · London, UK</em>
</p>

---

## The Story: Why Rally Exists

If you play badminton regularly in the UK, you know the routine by heart:

1. You open a dated club booking portal designed in the early 2000s just to see if a court is free at 19:00.
2. You pay for the whole court upfront, then paste a message into three different WhatsApp groups: *"Anyone free Wednesday 7pm? Need 2 more for doubles."*
3. You spend the next 24 hours juggling half-commitments, chasing £6.50 bank transfers, wondering whether the new joiner is a beginner or a county-league player, and absorbing the cost yourself when someone drops out an hour before the first serve.

Badminton is one of the most played indoor racquet sports in Britain, yet players are still duct-taping together legacy booking tables, chat groups, and manual IOUs just to get a balanced game of four.

**Rally was built to fix that in one place.** Every open game on Rally is backed by a **real, confirmed court booking**. Players find games matched to their actual playing standard, pay their exact share in-app to lock in their spot, and turn up knowing the court is booked, the level is fair, and nobody is left chasing money afterwards.

---

## Why Wimbledon Racquets & Fitness Club (WRFC)?

Rather than launching as an empty marketplace across fifty venues with no liquidity, Rally is built around a focused, high-density pilot at **Wimbledon Racquets & Fitness Club (WRFC)** in South West London.

- **Dedicated Badminton Heartbeat:** WRFC runs **7 dedicated indoor badminton courts** with an active mix of club members and local players — the exact density needed for reliable, same-week matchmaking.
- **Real Club Economics:** WRFC operates member vs. non-member pricing, peak and off-peak tariffs, multi-duration slots (40, 60, 90, and 120 minutes), booking windows, and cancellation policies. Designing Rally directly around WRFC's real-world rules ensures the platform respects how British racquet clubs actually run.
- **Zero-Friction Club Transition:** Replacing legacy MyCourts workflows shouldn't force a club to give up control. With Rally, WRFC keeps **100% direct Stripe settlement** to its own club account, instant member verification via its existing membership roster, live court-block controls for league nights and maintenance, and full visibility over every court on its Day Sheet.

---

## How Rally Works — At a Glance

<p align="center">
  <table>
    <tr>
      <td align="center" width="33%">
        <img src="apps/mobile/assets/illustrations/onboarding-find-a-court.png" alt="Book a Court" width="180" /><br/>
        <strong>1. Book a Real Court</strong><br/>
        <sub>Pick a court &amp; time at WRFC with live member pricing and instant 10-minute checkout hold.</sub>
      </td>
      <td align="center" width="33%">
        <img src="apps/mobile/assets/illustrations/onboarding-join-a-game.png" alt="Open & Split" width="180" /><br/>
        <strong>2. Open to Players</strong><br/>
        <sub>Keep it private or open spare spots to skill-matched players. Joiners pay their share in-app.</sub>
      </td>
      <td align="center" width="33%">
        <img src="apps/mobile/assets/illustrations/onboarding-play-and-rate.png" alt="Play & Rate" width="180" /><br/>
        <strong>3. Play, Rate &amp; Repeat</strong><br/>
        <sub>Turn up with your court entry PIN, play a balanced match, and build your community skill &amp; reliability profile.</sub>
      </td>
    </tr>
  </table>
</p>

---

## Inside the App

### 1. Live Court Booking & Instant "Open to Players"
Browse WRFC's 7 courts by date and duration (40m, 60m, 90m, 120m) with live member rates automatically applied. A 10-minute checkout hold protects your slot while you review the cancellation policy — and with a single toggle, you can turn your booking into an open singles or doubles game before you even finish paying.

<p align="center">
  <table>
    <tr>
      <td align="center" width="33%">
        <img src="docs/assets/screenshots/01-wrfc-court-slots.png" alt="WRFC Live Court Availability" width="240" /><br/>
        <sub><strong>WRFC Live Court Grid</strong><br/>Member rates &amp; 40–120 min durations</sub>
      </td>
      <td align="center" width="33%">
        <img src="docs/assets/screenshots/02-checkout-open-to-players.png" alt="Checkout and Open to Players" width="240" /><br/>
        <sub><strong>10-Min Hold &amp; Open Toggle</strong><br/>Turn any court into a shared game</sub>
      </td>
      <td align="center" width="33%">
        <img src="docs/assets/screenshots/03-booking-confirmed.png" alt="Booking Confirmed with Entry PIN" width="240" /><br/>
        <sub><strong>Confirmed &amp; Live</strong><br/>Court entry PIN + shareable game link</sub>
      </td>
    </tr>
  </table>
</p>

### 2. Skill-Matched Discovery, Court Diagram & Safe Coordination
Players browse open games filtered by their skill band (Levels 1–7), format (singles or doubles), and join mode (**Instant Join** or **Host Approval**). Every game card shows the live court layout, confirmed players, host reliability score, and exact per-player share. Once confirmed, participants unlock a private **Game Message Board** that automatically strips personal contact details and closes 24 hours after the match.

<p align="center">
  <table>
    <tr>
      <td align="center" width="25%">
        <img src="docs/assets/screenshots/04-open-games-feed.png" alt="Open Games Feed" width="200" /><br/>
        <sub><strong>Open Games Feed</strong><br/>Level-matched &amp; transparent splits</sub>
      </td>
      <td align="center" width="25%">
        <img src="docs/assets/screenshots/05-game-detail-court-diagram.png" alt="Game Detail and Court Diagram" width="200" /><br/>
        <sub><strong>Live Court Diagram</strong><br/>See open spots &amp; share links</sub>
      </td>
      <td align="center" width="25%">
        <img src="docs/assets/screenshots/06-game-message-board.png" alt="Game Message Board" width="200" /><br/>
        <sub><strong>Participant-Only Chat</strong><br/>Safety-filtered shuttle coordination</sub>
      </td>
      <td align="center" width="25%">
        <img src="docs/assets/screenshots/07-wrfc-member-card.png" alt="WRFC Digital Member Card" width="200" /><br/>
        <sub><strong>WRFC Member Link</strong><br/>Verified club rate &amp; digital pass</sub>
      </td>
    </tr>
  </table>
</p>

---

## Core Product Workflows

### Workflow 1 — Court Booking, Double-Booking Protection & Opening a Game
No game can ever exist on Rally without a paid, confirmed court behind it. Concurrent booking attempts are serialised so two players can never double-book the same court slot.

```mermaid
flowchart LR
    A["Player selects WRFC court & slot"] --> B["10-minute atomic slot hold"]
    B --> C["Review club price & cancellation terms"]
    C --> D{"Open to players?"}
    D -- "Private booking" --> E["Pay 100% court fee via Stripe"]
    D -- "Open game" --> F["Choose Singles/Doubles, Level 1–7, Join Mode & Drop Cutoff"]
    F --> E
    E --> G["Stripe payment confirmed"]
    G --> H["Booking locked + Entry PIN issued"]
    H --> I["Open game goes live in Feed & /g/shortCode"]
```

---

### Workflow 2 — Fair Cost Splitting & Zero-Debt Reimbursements
Rally eliminates awkward bank transfers and unpaid IOUs. A spot is only confirmed once paid, and the booker is automatically reimbursed for every joiner's share at the host-selected drop-out cutoff (2, 6, 12, 24, or 48 hours before start).

```mermaid
sequenceDiagram
    participant Booker
    participant Rally as Rally Platform
    participant Joiner
    participant Club as WRFC (Stripe Connect)

    Booker->>Club: Pays 100% of court fee (e.g. £26.00)
    Rally->>Booker: Court confirmed & opened for 3 joiners (£6.50 each)
    Joiner->>Club: Pays £6.50 share in-app to lock spot
    Rally->>Joiner: Spot confirmed + Game Message Board unlocked
    Note over Rally: Drop-out cutoff reached (e.g. 24h before start)
    Rally->>Booker: Auto-reimburses collected joiner shares (£19.50) to original card
    Note over Booker,Joiner: Everyone pays exactly £6.50 — zero IOUs, club receives 100%
```

---

### Workflow 3 — Join Modes, Waitlists & Cancellation Protection
Whether a host wants an instant social hit or a curated competitive four, Rally handles approvals, automatic FIFO waitlists, and fair late-cancellation rules automatically.

```mermaid
flowchart TD
    A["Player discovers open game"] --> B{"Game status & Join Mode"}
    B -- "Open + Instant Join" --> C["Pay share immediately → Spot Confirmed"]
    B -- "Open + Host Approval" --> D["Submit join request → Host approves → 30-min payment window"]
    D --> C
    B -- "Game Full" --> E["Join FIFO Waitlist"]
    E --> F["Spot opens before cutoff → First waitlisted player gets 15-min offer"]
    F --> C
    C --> G{"Need to leave?"}
    G -- "Before drop-out cutoff" --> H["Full refund of share → Spot offered to waitlist"]
    G -- "After drop-out cutoff" --> I["Share forfeited to protect booker & court commitment"]
```

---

### Workflow 4 — Community Skill Level & Reliability (Kept Separate)
A friendly, punctual Level 3 player should never be penalised for not playing like a Level 6 county player — and a skilled player who regularly flakes shouldn't hide behind a high rating. Rally separates **Skill** from **Reliability**.

```mermaid
flowchart LR
    A["Match finishes"] --> B["Post-game check-in window opens"]
    B --> C["Peer Skill Rating (1–7)"]
    B --> D["Attendance Confirmation"]
    C --> E["Bayesian Skill Score activates after 3+ raters"]
    D --> F{"Majority confirmed no-show?"}
    F -- "Yes" --> G["Reliability % drops & no-show rater's ratings voided"]
    F -- "No" --> H["Reliability badge strengthens (Reliable / Very Reliable)"]
```

---

### Workflow 5 — Club Operations & Multi-Club Architecture
Alongside the player app, Rally includes a dedicated **Club & Platform Dashboard** built for WRFC receptionists, club managers, and future partner clubs across the UK:

- **Day Sheet & Court Control:** Real-time court grid across all 7 courts, instant court moves, and one-click maintenance or league-night court blocks (with automatic 100% refunds to affected players).
- **Pricing & Rules Engine:** Configurable peak/off-peak pricing, member vs. non-member tariffs, advance booking windows, daily quotas, and tiered cancellation policies — all in UK local time (`Europe/London`, DST-safe).
- **Member Roster Sync:** One-click CSV membership import so verified WRFC members automatically unlock member court rates and digital club passes.
- **Direct Financial Settlement:** Built on Stripe Connect Standard so court revenue settles directly to the club's own bank account with full reconciliation reports.

---

## Trust, Safety & UK Compliance by Design

| Pillar | How Rally Protects Players & Clubs |
|---|---|
| **18+ Adult Platform** | Strict 18+ eligibility enforcement at sign-up with a 30-day block on underage attempts. |
| **Privacy-First Public Profiles** | Public profiles display only first name and last initial (e.g. *Priya P.*); phone numbers, emails, and links are automatically blocked in game notes and chat. |
| **Participant-Only Chat** | Game Message Boards are locked exclusively to confirmed players and close automatically 24 hours after the match ends. |
| **Player Blocking & Safeguarding** | Instant player blocking hides profiles and games mutually; safeguarding reports trigger immediate priority alerts to platform moderators. |
| **UK GDPR Controls** | Self-service personal data export and in-app account deletion with scheduled PII erasure directly from Settings. |
| **Multi-Provider Sign-In** | Supports Apple, Google, and UK mobile OTP sign-in with verified-email account linking. |

---

## Platform Architecture Overview

Rally is engineered as a multi-tenant UK sports platform ready to expand from WRFC to clubs nationwide:

- **Player Mobile App (iOS & Android):** Built for fast one-handed court booking, live availability, open game discovery, interactive court maps, push notifications, and in-app checkout.
- **Club & Platform Web Dashboard:** Role-scoped web console for club staff, club admins, and platform operators.
- **Core Booking & Matchmaking API + Background Worker:** Strictly isolated per-club tenancy, atomic slot-hold locking, webhook-verified Stripe payments, automated cutoff reimbursements, and UK timezone-safe scheduling.

---

<p align="center">
  <strong>Rally</strong> · Built for UK Badminton · Starting at Wimbledon Racquets &amp; Fitness Club
</p>
