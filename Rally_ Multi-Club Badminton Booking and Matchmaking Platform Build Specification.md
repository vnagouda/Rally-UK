# Rally: Multi-Club Badminton Booking and Matchmaking Platform - Research Findings and Build Specification (v1.0)

Build the platform around one rule set: the booker pays the full court fee at checkout, the game goes live as soon as Stripe confirms that payment, joiners pay their own share in the app, and the booker gets those shares back automatically at a drop-out cutoff. Run payments as Stripe Connect direct charges into each club's own Stripe account (Standard accounts), with a platform fee that defaults to 0 and can be changed per club. For the Wimbledon pilot, start with a block of courts carved out of MyCourts for the platform, because the club's current rules only let non-members book on the day.\[1\]

## TL;DR

- **Money and booking model.** The booker pays 100 percent of the court fee. The booking, and the game if one is opened, become confirmed when Stripe's webhook arrives. Each joiner pays only their share when they join. Those shares are refunded to the booker automatically at the game's drop-out cutoff. A shortfall never leaves anyone owing money: a spot only counts once it has been paid for. Payments are Stripe Connect direct charges into each club's Standard account, so the club is the merchant of record, pays its own Stripe fees, handles its own disputes, and the platform pays no Connect account fees while it charges no commission. The platform fee is a per-club setting (basis points plus fixed pence) that starts at 0.
- **Ratings and trust.** Skill is shown as two numbers: a self-declared level on a 1-7 club scale, and a community level built from anonymous peer ratings. The community level only appears after 3 distinct raters. It is weighted toward recent ratings, uses only the latest rating from each rater, discounts outliers, and is pulled toward the self level while there is little data. This is close to Playo's published method and avoids the volatility complaints that Playtomic's Elo-style system attracts. Reliability is a separate score, driven by no-shows that a majority of the other players confirm. At launch, accounts are adults (18+) only.
- **Pilot reality.** The Wimbledon Racquets and Fitness Club (WRFC) has 7 badminton courts. It takes bookings through MyCourts with member-first rules: members can book 14 days ahead from 11:00, non-members only on the day, guest fees apply, and cancellations need 48 hours' notice to be refunded.\[2\]\[3\] The platform therefore needs a configurable per-club rules engine. During the parallel run, the club also needs to block out a dedicated set of courts and hours in MyCourts, since MyCourts has no known integration path. Every pilot-specific rule in this document is marked as needing confirmation from the club.

---

## Table of Contents

1. Vision, problem, personas, pilot goals and scaling
2. Competitive analysis and ranked complaints
3. Feature inventory (MoSCoW)
4. Information architecture, navigation and user flows
5. Screen-by-screen specification (player app and club dashboard)
6. Business rules and edge cases (testable)
7. Data architecture
8. API specification
9. System architecture
10. Payments and finance design
11. Legal, compliance and app store checklist
12. Non-functional requirements
13. Design system summary
14. Testing and QA strategy
15. Delivery plan, risks, pilot checklist and adoption metrics
16. Ambiguities, assumptions, open questions, consistency self-check, verification checklist, glossary
17. Research traceability (decision to evidence)

"Rally" is a placeholder product name. Every amount is in GBP and every time is in Europe/London unless stated otherwise.

---

## 1. Vision, problem, personas, pilot goals and scaling

### 1.1 Vision
Rally is a UK app for booking courts and finding badminton games, run as a single platform that many clubs can join. A player can find a court at any participating club, pay for it, and open the booking to other players at their level in one checkout. A club gets bookings and payments straight into its own Stripe account and keeps its own membership rules.

### 1.2 Problem statement (from research)
- Players: reviews of every competitor keep returning to the same failures. Refunds get stuck between the app and the venue. Support is a chatbot.\[4\]\[5\] Confirmed bookings are not honoured. Players drop out late without consequence. Level systems are not trusted (Section 2).
- Clubs: tools such as MyCourts are member-centric and run on the web. Club records show split costs being handled through a manual "Transfer Credit" process in MyCourts, and visitor booking at WRFC is limited to on-the-day reception or Pay and Play.\[1\]\[2\]
- Matchmaking: Playo shows that combining booking with "host a game" works at scale. Its marketing claims 5M+ players.\[6\] Its weak points are still drop-outs and hosts having no control over drop-out cutoffs.\[7\]\[8\]

### 1.3 Personas

| Persona | Goals | Pain points today | What Rally must do |
|---|---|---|---|
| Player (joiner), 25-45, intermediate, new to the area | Find a game at their level near home this week | Does not know other players; WhatsApp groups are closed; drop-ins are fixed times | Browse games by level and distance; join with one payment; see the host's reliability |
| Booker / host, club member or regular | Fill a doubles court and split the cost fairly | Chasing friends for money; late drop-outs | Open a booking to players at checkout; get shares refunded automatically; set a drop-out cutoff |
| Club front desk (staff) | See the day's courts and handle walk-ins, cancellations and closures | Several systems; manual refunds | Day sheet; block a court with automatic refunds; mark no-shows |
| Club manager | Use more courts and earn more without upsetting members | Fears losing control to an aggregator | Per-club rules: member windows, peak pricing, guest fees, limits, platform inventory |
| Platform admin (founder) | Onboard clubs safely and moderate users | Solo operator with little time | Club approval, moderation queue, per-club platform fee, audit log |

### 1.4 Pilot goals and success metrics (targets are assumptions, to be agreed with WRFC)

| Goal | Metric | Target over 8 weeks of pilot |
|---|---|---|
| Correctness | Double bookings across Rally and MyCourts | 0 |
| Correctness | Payments captured without a confirmed booking, left unrefunded for over 1 hour | 0 |
| Adoption | Platform-allocated court-hours booked | 50 percent or more by weeks 5-8 |
| Matchmaking | Bookings opened to players | 25 percent or more |
| Matchmaking | Open games with at least 1 joiner | 50 percent or more |
| Reliability | Confirmed no-show rate among joiners | under 5 percent |
| Support | Refund or booking issues resolved | within 48 hours, 100 percent |
| Club satisfaction | Front desk minutes per day spent on Rally issues | under 10 |

### 1.5 What changes when scaling to many clubs
- Clubs onboard themselves through a wizard and Stripe-hosted onboarding, and a platform admin approves each club before it goes live (Phase 2). The pilot is onboarded by hand.
- Search ranking matters once several clubs fall inside a player's radius.
- Each club has different cancellation and member rules, so the checkout must show the rules of the club being booked.
- Commission may be switched on per club. VAT and terms change at that point (Section 10.9).
- Support volume grows. Refunds must be self-service and automatic, with a human escalation route promised within 48 hours.
- Clubs that use Rally as their only system need full inventory, not a carved-out block.
- Clubs without a Stripe account may need Express accounts (Phase 2 option).

---

## 2. Competitive analysis and ranked complaints

### 2.1 Method and honesty note
I collected and read roughly 45 user complaints from App Store pages, Google Play, Trustpilot (Playtomic, MATCHi, LTA/ClubSpark, Better/GLL venues), Capterra (ClubSpark) and AppBrain (Playfinder). I counted how many products each theme appeared for and how often it came up overall. This is a qualitative sample, not a statistically valid survey. The ranking tells us what to prioritise. It does not measure prevalence. I found no public user reviews of MyCourts itself, only vendor testimonials, so its weaknesses below come from its published rules and how it works, not from reviews. I did not research CourtReserve.

### 2.2 Ranked complaint themes

| Rank | Theme | Seen in | Representative evidence | Spec response |
|---|---|---|---|---|
| 1 | Refunds and cancellations fail or get bounced between app and venue | Playtomic, MATCHi, Playfinder, Better, Playo | Playtomic Trustpilot: "Refused refund, shifted blame to the club".\[4\]\[9\] MATCHi App Store: booking cancelled but the GBP 50 refund never arrived\[10\] | All refunds are automatic and rule-driven (R-CAN rules). The user sees the refund amount before confirming. Club cancellations always refund 100 percent to everyone |
| 2 | Support unreachable or AI-only | Playtomic, MATCHi, LTA/ClubSpark | Playtomic: "zero customer support... chatbot is absolutely useless".\[11\]\[12\] LTA support centre quotes 3-5 days\[13\] | In-app "Get help" creates a ticket with a human reply promised within 48 hours. Booking context is attached automatically |
| 3 | Confirmed bookings not honoured, double booked, or paid but not booked | ClubSpark Booker, Playfinder, Playo, Better, Places Leisure | ClubSpark: confirmation email received, then "someone else's name is in that slot".\[14\] Playfinder: "double booked our pitch".\[15\] Better: cancelled by email 2 hours before\[16\] | Postgres exclusion constraint plus Redis hold. Confirmation only after the webhook. Automatic refund if a payment arrives for a lost slot. Club blocks trigger immediate push and SMS |
| 4 | Payment failures, double charges, hidden fees | MATCHi, LTA/ClubSpark, Playtomic, Places Leisure | LTA: "Google Pay is effectively unusable, card payments randomly fail".\[17\] MATCHi: debited twice; "adding hidden fees"\[18\] | Idempotency keys on every payment call. One price breakdown shown before payment. No platform fee at launch. Apple Pay and Google Pay through Stripe PaymentSheet |
| 5 | No-shows and late drop-outs with no consequence | Playo, Playtomic | Playo Play Store: players "drop from games just 2-4 hours before the start... allow hosts to set their own cancellation/drop cutoff".\[7\]\[8\] Playtomic: "Can't report no show"\[5\] | Drop-out cutoff chosen by the host. After the cutoff, leaving forfeits the share. No-show marking confirmed by majority. Reliability score with penalties |
| 6 | Unstable app, poor mobile UX, logouts | ClubSpark Booker, MATCHi, YourCourts | ClubSpark Booker iOS "stone ages behind" the web;\[19\] MATCHi "logging out constantly"\[18\] | Native app, refresh-token sessions (30 days), crash budget in the NFRs |
| 7 | Level system distrust; level checks after payment | Playtomic | Trustpilot: level "dropped me from a 2.0 to a 0.9 in one week".\[20\] App Store: "If approval or a particular level is required, those checks should happen BEFORE payment is taken"\[21\] | Peer rating with shrinkage and outlier handling. Level and approval checks always happen before payment |
| 8 | Rigid cancellation windows | Playo, WRFC Pay and Play | Playo review: booked 7h before, could not cancel under an 8h policy.\[22\] WRFC Pay and Play: "non-refundable"\[23\] | Shows the policy and the exact refund deadline before payment. Optional per-club grace period after booking (R-CAN-6) |
| 9 | Split-payment state confusion | MATCHi | A player "joined the booking, taken the slot, but not yet paid", which blocks others\[24\] | A spot is only taken on payment. Approved requests get a payment window, then expire |
| 10 | Cannot see who booked; duplicate bookings by partners | ClubSpark Booker | "You have no idea if your playing partner has already booked a court"\[19\] | Players see their own bookings and games. Friends feature in Phase 2 |
| 11 | Notification spam | MATCHi | "Spamming unapproved marketing notifications"\[18\] | Marketing push is opt-in and off by default. Notification categories can be controlled |
| 12 | Fake games; no block option | Playo (third-party review summary, low confidence) | "Fake activities... lack of a spam or block/unblock option"\[25\] | A game cannot exist without a paid booking, which stops fake games by construction. Block and report included |

### 2.3 Feature comparison

| Capability | Playo | Playtomic | MATCHi | Playfinder | ClubSpark | MyCourts (WRFC) | Better app | Rally MVP |
|---|---|---|---|---|---|---|---|---|
| Multi-venue player marketplace | Yes | Yes | Yes | Yes | Per venue | No (per club site) | Own centres | Yes |
| Open game / matchmaking | Yes (host, join request) | Yes (open matches) | Limited | No | No | No (group sessions only) | No | Yes |
| Booking and game in one flow | Partial (host books venue) | Open match books court at player thresholds\[26\] | No | No | No | No | No | Yes (core rule) |
| Split payment | Pay and Join | Yes, organiser guarantees\[27\] | Yes, booker card hold\[28\] | PaySplit link | Not verified | Manual credit transfer\[2\] | No | Booker pays, auto-reimbursed |
| Skill level | Self plus peer ratings\[29\] | Elo-style 0-7 with reliability\[30\] | Self-selected 1-10\[31\] | No | No | Club grades offline | No | Self plus peer, 1-7 |
| No-show handling | Majority-confirmed marking\[29\] | Reporting (complaints it fails) | Not verified | No | No | Not verified | No-show fees (Trustpilot)\[32\] | Majority-confirmed plus reliability |
| Club member rules | Not verified | Club configurable | Club configurable | Venue configurable | Yes | Yes (rich) | n/a | Yes |
| Platform fee to player | Convenience fee (non-refundable)\[33\] | Service fee | Service fee for split\[28\] | Commission possible\[34\] | Transaction fees | None known | n/a | 0 at launch |

"Not verified" means I did not find evidence either way.

### 2.4 Playo in depth (what to copy, what to fix)
- Join flow: Play > Find Activities > Join, which sends "a request to join... to the host". Once accepted, the player can chat with the group and can leave by giving a reason.\[35\] **Copy:** optional host approval and per-game chat. **Fix:** do not take payment until approval (Playtomic complaint), and give approved users a payment window.
- Pay and Join: players can leave a pay-and-join game up to 2 hours before. Hosting is where venue booking happens ("only the host/co-host... can make the bookings"). Regular games settle money informally through an "expenses" section where players mark themselves paid.\[36\]\[37\]\[38\] **Fix:** in Rally, all shares go through Stripe.
- Ratings: peers rate on 5 categories (Beginner, Amateur, Intermediate, Advanced, Professional). Only each rater's latest rating counts. 90 percent of the weight goes to ratings from the last 25 games plus the self-rating, and 10 percent to older ratings. There is a 7-day rating window, edits within 3 hours, and ratings are fully anonymous.\[29\] **Copy** most of this (Section 6.9).
- No-shows: the host marks a no-show within 48 hours, and it affects the Reputation Score "only if most players from the same match mark them as absent".\[29\] **Copy.**
- Reputation badges (Punctual, Team Player, Particular on payments), activity levels and leaderboards:\[29\] **later (Could).**
- Karma: 50 points on registering, 25 for completing a profile, 1 per game, 50 per referral, redeemable for up to 2.5 percent of a booking.\[39\] **Won't at launch.** It is a discount mechanism and the platform has no margin.
- GameTime: games pre-organised by Playo with a confirmed venue.\[40\] **Later.** Clubs can do the equivalent through Events.
- Cancellations follow the venue's policy and the convenience fee is not refunded.\[33\]\[41\] **Fix:** Rally has no convenience fee.

### 2.5 Multi-club platforms: onboarding, admin, pricing, commission

| Platform | Club onboarding and admin | Money model | Notes for Rally |
|---|---|---|---|
| Playtomic | Club manager app; clubs configure open matches; private bookings take priority over unfilled open matches\[26\]\[42\] | Player service fee; Premium subscription; split payment with the organiser's card on file covering unpaid shares within 2 hours after the match\[27\]\[43\] | Organiser-guarantees model matches the founder's rule |
| MATCHi | Venue admin | Split payment reserves the full price on the booker's card; unpaid co-player shares are charged to the booker\[28\] | Same guarantee principle |
| Playfinder / Bookteq | Venue software (GLL, Powerleague, councils as clients);\[44\] "Your venue receives full payment before the booking takes place"\[45\] | PaySplit link; possible commission on cancellation; bookers must be 18+\[34\]\[46\]\[47\] | Adult-only booking precedent |
| ClubSpark (LTA) | Pushed to LTA clubs; reviews cite bugs and inflexibility\[48\]\[49\] | "They say it's free but it's not, you pay transaction fees"\[49\] | Flexibility and reliability are the gaps |
| MyCourts | Per-club site (wrfc.mycourts.co.uk); 131 clubs claimed; credit wallet topped up with at least GBP 30 via Stripe\[2\]\[50\] | Member credit account | WRFC already processes through Stripe (to verify whose account) |

---

## 3. Feature inventory (MoSCoW)

| ID | Feature | Priority | Phase | Rationale |
|---|---|---|---|---|
| F1 | Phone OTP sign-up and login (Twilio) | Must | 1 | Founder decision; verified phone identity |
| F2 | Profile with DOB (18+ gate), name, photo optional | Must | 1 | Safeguarding; Playfinder precedent |
| F3 | Self-declared badminton level (1-7) with descriptors | Must | 1 | Matching |
| F4 | Venue search by device location, UK postcode, map | Must | 1 | Scope item 3 |
| F5 | Venue detail with courts, rules, prices | Must | 1 | |
| F6 | Slot selection with real-time availability (polling) | Must | 1 | |
| F7 | Checkout with Stripe PaymentSheet, Apple Pay, Google Pay, 3DS | Must | 1 | |
| F8 | "Open to players" section in checkout | Must | 1 | Core rule |
| F9 | Open a confirmed booking to players later from My Bookings | Must | 1 | Core rule |
| F10 | Browse and filter games (level, distance, date, time, club) | Must | 1 | |
| F11 | Instant join and request-to-join (host approval) | Must | 1 | Playo parity, fixed |
| F12 | Joiner pays share; automatic reimbursement to booker | Must | 1 | Split model A |
| F13 | Waitlist for full games | Should | 1 | Scope |
| F14 | Leave game, cancel booking, automatic refunds | Must | 1 | Complaint 1 |
| F15 | Post-game peer rating and no-show marking | Must | 1 | Scope 4, 7 |
| F16 | Reliability score and penalties | Must | 1 | Complaint 5 |
| F17 | Report and block users | Must | 1 | Trust |
| F18 | Notifications (push, SMS for critical, email receipts) | Must | 1 | |
| F19 | Account deletion in app; data export on request | Must | 1 | Apple 5.1.1(v), UK GDPR |
| F20 | Club dashboard: day sheet, booking detail, cancel, refund, block court | Must | 1 | |
| F21 | Club config: courts, hours, slot length, pricing, rules, cancellation policy | Must | 1 | |
| F22 | Club membership link (member verification) | Must | 1 | Member pricing and windows |
| F23 | Stripe Connect onboarding (Standard, OAuth or account link) | Must | 1 | |
| F24 | Platform admin: clubs, platform fee, moderation queue, audit log | Must | 1 | |
| F25 | Per-game message board | Should | 1 | Coordination; Playo parity |
| F26 | In-app help ticket with human SLA | Should | 1 | Complaint 2 |
| F27 | Re-booked slot refund (WRFC rule) | Should | 1 | Pilot fidelity |
| F28 | Events and tournaments (browse, register, pay) | Should | 2 | Designed screens exist; not needed to prove the core loop |
| F29 | Self-serve club onboarding wizard with approval | Should | 2 | Scale |
| F30 | Express accounts for clubs without Stripe | Could | 2 | |
| F31 | Friends, favourite players, invite links | Could | 2 | |
| F32 | Results-based rating (Glicko-2) as optional layer | Could | 3 | |
| F33 | Reputation badges, leaderboards | Could | 3 | |
| F34 | Junior accounts linked to a parent | Could | 3 | Safeguarding work needed first |
| F35 | Loyalty points / Karma | Won't (now) | - | No margin |
| F36 | Wallet / stored credit | Won't (now) | - | Regulatory and refund complexity |
| F37 | Other sports | Won't (now), config-ready | - | Sport config built in |

---

## 4. Information architecture, navigation and user flows

### 4.1 Player app navigation map
Bottom tabs (5):
1. **Book** (Home and venue search) > Venue detail > Slot selection > Checkout > Payment processing > Booking confirmation
2. **Play** (Browse games) > Filters sheet > Game detail > Join payment sheet / Request to join > Joined confirmation
3. **My Games** (My bookings and games: Upcoming, Past) > Booking detail > Open to players sheet / Cancel flow / Game messages / Rate players
4. **Inbox** (notifications)
5. **Profile** > Edit profile, Level, Club memberships, Payment receipts, Settings (notifications, privacy, blocked users, help, legal, delete account)

Events (Phase 2) is shown as a card on the Book tab, behind feature flag `events_enabled`.

Deep links: `rally://game/{id}`, `rally://booking/{id}`, `https://rally.example/g/{shortCode}`. Universal links and App Links are used so shared game links open the app.

### 4.2 Club dashboard navigation (web, responsive, desktop-first)
Left nav: Today (Day sheet), Bookings (search), Blocks and closures, Courts, Hours and slots, Pricing, Booking rules, Cancellation policy, Members, Payments, Reports, Staff, Club profile, Help. Platform admin has an extra section: Clubs, Users and moderation, Reports queue, Platform settings, Audit log, Feature flags.

### 4.3 User flows (numbered steps; the screen IDs refer to Section 5)

**UF1 Sign up.** P01 Splash > P02 Phone (UK +44 default) > Twilio Verify sends the SMS > P03 OTP (6 digits, 10-minute validity) > new user > P04 Profile (first name, last name, DOB, accept Terms and Privacy) > P05 Level > P06 Permissions primer (location, then notifications) > Book tab. A returning user goes from P03 straight to the Book tab.

**UF2 Book a court.** Book tab > search by location or postcode > P08 Venue > P09 pick date, court-agnostic or a specific court, start time, duration > tap Continue > API creates the hold (Redis lock plus pending booking row) > P10 Checkout shows the price breakdown, club rules, cancellation deadline and the Open to players toggle > Pay > PaymentSheet (card, Apple Pay, Google Pay, 3DS) > P11 Processing (waits for the webhook result by polling the booking status) > P12 Confirmation.

**UF3 Open a booking to players.** Either (a) in P10, switch "Open to players" on, set level range, players wanted, cost split, join mode and drop-out cutoff, and the game is published when the booking is confirmed; or (b) P17 > P18 Booking detail > "Open to players" (one tap opens the P19 sheet pre-filled with defaults) > Publish. Conditions: the booking is confirmed, the booking start is more than 2 hours away (R-GAME-3), and the booking has no game yet.

**UF4 Pay.** Covered in UF2 and UF6. Each payment uses a PaymentIntent created server-side on the club's connected account with an idempotency key.

**UF5 Split cost.** The booker picks "Split equally" (share = court fee / total players, rounded down to the penny; the booker absorbs the remainder) or "I'm covering it" (joiners pay 0, or only the club guest fee if one applies). Joiners pay at join. At the drop-out cutoff the system refunds the sum of confirmed shares to the booker's original payment.

**UF6 Find and join a game.** Play tab > filters (level "fits me" on by default, radius, dates) > P15 Game detail > "Join for GBP X.XX" (instant) or "Request to join" (approval) > instant: PaymentSheet > confirmed; approval: request sent > host approves > push "You're approved, pay within 2h to secure your spot" > pay > confirmed. If the game is full: "Join waitlist".

**UF7 Leave a game.** P18 / P15 > Leave > P21 shows the refund (full before the cutoff, none after) > pick a reason > confirm > the spot reopens and the waitlist offer starts.

**UF8 Cancel and refund (booker).** P18 > Cancel booking > P20 shows the booker's refund under the club policy and states that "All N joiners will be refunded in full" > confirm > booking and game cancelled > refunds issued > everyone notified.

**UF9 Rate players after a game.** Game end + 15 min > push "How did it go?" > P22 lists each other attendee: "Played at level?" (1-7 or "Not sure"), optional "Didn't show up" toggle > submit. Window: 7 days. Edit: within 3 hours.

**UF10 Club onboarding (pilot: assisted; Phase 2: self-serve).** A01 staff invite > A02 wizard: club details and address (postcode lookup) > courts > opening hours and slot templates > pricing rules > booking rules > cancellation policy > Connect Stripe (Standard OAuth or create via account link) > review > submit > platform admin approves > club goes live.

**UF11 Club admin manages courts, pricing and bookings.** A03 Day sheet > click a booking > A04 actions (cancel with refund, move to another court at the same time, mark check-in or no-show, add note). A05 Block court (reason: maintenance, weather/leak, event, MyCourts) > preview affected bookings > confirm > automatic full refunds and notifications. A08 Pricing > add rule > preview the price calendar > save (applies to new bookings only).

---

## 5. Screen-by-screen specification

### 5.0 Universal state rules (apply to every screen unless overridden)

| State | Behaviour |
|---|---|
| Loading | Skeleton placeholders that match the layout, shown for at least 300 ms to avoid flicker. After 10 s show "Still loading..." with a Retry button |
| Empty | Illustration, one-line explanation and a primary action |
| Partial data | Render what loaded; failed sections show an inline "Couldn't load this part. Retry" |
| Network error | Banner "You're offline" if no connectivity (NetInfo); otherwise "Something went wrong. Retry". Cached data stays visible with a "Last updated HH:MM" label |
| Offline | Read-only cached views of My Games, upcoming bookings and profile. Every mutation button is disabled with the tooltip "You're offline". Mutations are never queued offline (a payment or join must not run later without the user present) |
| Session expired | Silent refresh. If the refresh fails, a modal "Please sign in again" leads to phone entry; after login the user returns to the original route |
| Permission denied (location) | Postcode search becomes the default and a "Use my location" chip opens the OS settings |
| Permission denied (notifications) | A banner on Inbox and My Games: "Turn on notifications so you don't miss game changes" > OS settings. SMS fallback for critical events (R-NOT-2) |
| Server validation error | Inline field messages from the API error `details[]` |
| Rate limited (429) | "Too many attempts. Try again in N seconds" |
| Maintenance (503 with flag) | Full-screen "We'll be right back" |
| Forced update | If the app version is below `min_supported_version`, a blocking screen links to the store |

Microcopy tone: en-GB, plain, friendly, no blame. Use "court", "game", "booking" and "joiners" consistently. Prices always have 2 decimals ("GBP 6.50" in this document; the UI shows the pound sign, an approved non-ASCII exception in the app, not in this doc).

### 5.1 Player app screens

**P01 Splash.** Default: logo on teal. Loads the remote config and checks the session. Errors: config fails, so cached config is used; if there is none, defaults are used. Forced update check happens here.

**P02 Phone entry.** Fields: country fixed at +44 for the pilot (others in Phase 2); phone input normalised to E.164. Validation: UK mobile pattern (07 followed by 9 digits, or +447 followed by 9 digits). Error copy: "Enter a UK mobile number". CTA: "Send code". Legal line: "By continuing you agree to our Terms and Privacy Policy" with links. States: sending (button spinner); 429 shows "Too many codes requested. Try again in 10 minutes"; SMS provider down shows "We couldn't send a code. Try again shortly." Edge cases: a VoIP number may be rejected by the Twilio Lookup line type check (Should); a number that belongs to a deleted account within its 30-day grace period shows "Restore your account?".

**P03 OTP.** Six input boxes with OTP autofill (iOS one-time-code, Android SMS Retriever). Resend becomes available after 30 s; at most 5 sends per hour per number and 10 per day per device. Wrong code: "That code isn't right. N tries left" (5 attempts, then a 15-minute lockout). Expired: "This code has expired. Send a new one". Success: new users go to P04, existing users go to their destination.

**P04 Create profile.** Fields: first name (1-40 characters), last name (1-40, shown to others as an initial only: "Priya S."), DOB (date picker). Under 18: block with "Rally is for players aged 18 and over for now." No data is stored apart from a hashed phone and a blocked-until date (so a different DOB cannot be retried for 30 days). Optional photo (camera or library permission requested only when tapped). Terms checkbox is required. Email is optional, used for receipts.

**P05 Level self-assessment.** Seven cards with descriptors (Section 6.9.1). Helper text: "Pick where you'd fit at a typical club night. Other players will help calibrate this after you play." Also asks "Usual format?" (Singles, Doubles, Both). Can be changed later in P27 (at most once every 14 days, R-RAT-11).

**P06 Permissions primer.** Explains why location is used ("to show courts and games near you"), then the OS prompt. Then notifications ("game changes, joins, refunds"), then the OS prompt. Both can be skipped.

**P07 Book (Home and venue search).** Header: search field "Postcode or area" (postcodes.io autocomplete for postcodes; outcode such as "SW19" accepted). Chips: date (Today, Tomorrow, picker), time window (Morning, Afternoon, Evening, Any), radius (1, 3, 5, 10, 15, 25 miles; default 5). List and map toggle. Venue card: photo, club name, distance in miles (1 decimal), "from GBP X/hr" for this user's member status, next 3 available start times as chips. Sort: Nearest (default), Earliest available, Price. Empty: "No courts free near SW19 on Sat. Try a wider radius or another day" with buttons. Location denied: postcode mode. Invalid postcode: "We can't find that postcode". Partial: venues load but the availability chips fail, so the card shows "See times".

**P08 Venue detail.** Photos carousel, name, address, map snippet, "Directions" (opens Maps). Sections: Courts (count, surface, notes), Prices (peak and off-peak, member and visitor, guest fees), Rules (booking window for you, limits, shoes rule, shuttles provided yes/no), Cancellation policy (plain-language tiers), Facilities. CTA "See available times". For non-members at a club with same-day-only rules: banner "Visitors can book on the day only. Members book up to 14 days ahead." plus "I'm a member" (opens P30 membership link).

**P09 Slot selection.** Date strip (only days within the user's booking window are enabled; disabled days show a tooltip giving the reason). Duration selector from the club's allowed lengths (WRFC assumption: 60 min only). Grid: start times x court, or "Any court" mode (the system assigns the lowest-numbered free court). Each cell shows the price for this user. Availability refreshes every 20 s while the screen is visible and on focus. Tap a time, then "Continue" calls POST /holds. Errors: 409 SLOT_TAKEN shows "Someone just booked that court. Here are the nearest free times" (scrolls to alternatives); 422 RULE_VIOLATION shows the reason (for example "You already have 2 advance bookings that day"). Loading: grid skeleton. Empty: "Fully booked on this day" plus next available day.

**P10 Checkout.** A hold countdown at the top ("Court held for 9:42"). At 0 a modal appears: "Your hold expired" with "Try again" (re-requests a hold if still free). Summary: club, court, date, time with timezone label only on DST ambiguity days, duration. Price breakdown: court fee; guest fees if applicable; platform fee line shown only if above 0; total. Cancellation: "Free cancellation until Thu 12 Jun, 19:00. After that, no refund."

**Open to players section (replaces the previous standalone "Host a game" screen; see the design change note):**
- Toggle "Open to players" (default off).
- When on, the following fields appear: Format (Doubles 4 / Singles 2, default from the court's sport config); Players wanted (number of joiners, 1 to capacity minus 1, default capacity minus 1); Minimum players to play (default = capacity); Level range (dual slider 1-7, default the booker's effective level plus or minus 1, clamped); Cost split ("Split equally: joiners pay GBP 6.50 each" / "I'm covering the court"); Join mode ("Instant join" / "I'll approve requests", default Instant); Drop-out cutoff ("Players can leave with a refund until": 2h, 6h, 12h, 24h, 48h before start, limited by the club's maximum, default 24h); Note to players (0-280 characters, profanity filter, no phone numbers or URLs by regex, R-SAF-4); Visibility (Public / Link only).
- Validation: range minimum must not exceed maximum; the booker's own effective level must fall inside the range (warn, do not block: "Your level is outside this range. You'll still play, but others will see it"); players wanted must be at least 1.
- Copy beneath: "Your game goes live as soon as your payment is confirmed. We'll refund joiners' shares to you automatically at the cutoff."

Pay button: "Pay GBP 26.00". Opens PaymentSheet (Apple Pay / Google Pay / card). Payment declined: "Your card was declined. Try another card or payment method." The hold is kept for the remaining time. 3DS cancelled: "Payment not completed". Network lost during payment: go to P11, which resolves the true status from the server.

**Design change note:** The previously designed "Host a game" screen let users create a game and choose a venue later. That violates the rule that a game requires a confirmed booking (booking_id NOT NULL). It is removed as a standalone entry point. Its fields move into (a) the "Open to players" section of P10 and (b) the P19 sheet reached from Booking detail. Any "Host" button elsewhere now opens the Book tab with the helper text "Book a court, then open it to players".

**P11 Payment processing.** Spinner with "Confirming with the club...". Polls GET /bookings/{id} every 1.5 s for up to 60 s. Outcomes: confirmed goes to P12; failed shows "Payment didn't go through. You haven't been charged" and returns to P10 if the hold is still valid; still pending after 60 s shows "This is taking longer than usual. We'll notify you the moment it's confirmed" and goes to My Games with the booking in state "Confirming". Slot lost after payment (R-HOLD-6) shows "Sorry, that court was taken while your payment was processing. You've been refunded in full."

**P12 Booking confirmation.** Success animation, booking summary, "Add to calendar", "Share game link" (if open), "Open to players" button (if not opened), "View booking". Receipt email sent if an email is on file.

**P13 Play (Browse games).** Header: location or postcode, date chips, "Fits my level" toggle (default on), Filters button with a count badge. Cards: date and time, club, distance, level range pill, spots ("2 of 3 spots left"), price per player, host first name, initial and reliability percentage, join mode icon. Sort: Recommended (default), Soonest, Nearest, Cheapest. Empty: "No open games near you yet. Book a court and open it to players" plus button. Map view: pins with a spot count.

**P14 Filters sheet.** Level range (defaults to the user's effective level plus or minus 1), radius, date range (up to 14 days), time windows, format (Singles/Doubles), club multi-select, price max, "Instant join only". Reset and Apply.

**P15 Game detail.** Club, court, date and time, duration, level range, format, price for this user (includes a guest fee line if applicable), cutoff ("Leave with refund until Fri 18:00"), participants list (avatar, first name and initial, self level, community level or "New", reliability), host note, club rules summary, message board link (participants only). CTAs by state: eligible and spot open: "Join for GBP 6.50" or "Request to join"; outside level: disabled "Outside level range (you: 3, game: 4-6)", with "Request anyway" only if the game is in approval mode; full: "Join waitlist"; already joined: "Leave game"; requested: "Request pending" plus "Withdraw"; approved awaiting payment: "Pay GBP 6.50 to confirm (expires 19:42)"; blocked relationship: the game is hidden in lists and a direct link shows "This game isn't available". Errors: 409 GAME_FULL shows "The last spot was just taken. Join the waitlist?"; 422 LEVEL_OUT_OF_RANGE; 422 RELIABILITY_RESTRICTED shows "Your reliability is below 70 percent, so you can only request to join for now"; 422 TIME_CONFLICT shows "You already have a game at that time".

**P16 Join payment.** PaymentSheet for the share amount. Join confirmed only after the webhook (same P11 pattern, inline). Declined copy as in P10. There is no hold timer: the spot is reserved for 10 minutes while PaymentSheet is open (R-JOIN-3).

**P17 My Games.** Segments: Upcoming, Past. Items: bookings (booker role) and games joined. Status chips: Confirming, Confirmed, Open (n/m), Full, Cancelled by club, Cancelled, Completed, Rate players. Empty upcoming: "Nothing booked yet" plus "Find a court" and "Find a game". Offline: cached list with banner.

**P18 Booking detail (booker).** Summary, status, payment breakdown including reimbursements ("Refunded to you: GBP 13.00 (2 joiners)"), participants with pending requests (Approve / Decline buttons, approval deadline), waitlist count, actions: Open to players (if no game), Edit game settings (level range, players wanted, note; only before the cutoff; cannot drop players wanted below current joiners), Close game to new players, Cancel booking, Message board, Get help. If the club has cancelled: red banner "Cancelled by the club: court maintenance. Everyone has been refunded in full."

**P19 Open to players sheet.** Same fields and validation as the P10 section. CTA "Publish game". Errors: 409 GAME_EXISTS; 422 TOO_LATE ("Games must be opened at least 2 hours before start").

**P20 Cancel booking.** Shows: "You'll get GBP X back" (computed by the server under the policy), "N joiners will be refunded in full and notified". Reason (optional). Confirm. Success: "Booking cancelled. Refunds can take 5-10 working days to appear" (refund timing depends on the card issuer; Stripe processes it at once).

**P21 Leave game.** Before cutoff: "You'll be refunded GBP 6.50". After cutoff: "It's past the cutoff, so your GBP 6.50 won't be refunded. The host is relying on you." plus "Leave anyway" (counts as a late drop, R-REL-3). Reason picker is required.

**P22 Rate players.** For each other attendee: avatar, name, their self level; "What level did they play at?" 1-7 buttons with short labels, "Not sure" (default). Toggle "Didn't turn up". Optional private feedback to Rally (not shown to the player). Submit enabled when at least one item is answered. After submit: "Thanks. Ratings are anonymous and shown only as an average." Edge: a game with only 2 attendees shows the note "With two players, your rating is shown only once they have 3 raters overall", which keeps anonymity.

**P23 No-show marking.** Built into P22 (toggle). Also available to the booker from P18 between game end and 48h after.

**P24 Inbox.** Notification list grouped by day. Tapping one deep-links. Empty: "No notifications yet".

**P25 Profile (own).** Avatar, name, levels (Self: 4; Community: 4.3 from 7 players, or "Not enough ratings yet"), reliability ("98 percent from 23 games", or "New" if fewer than 3 games), games played, member clubs, edit, settings.

**P26 Public profile.** First name and initial, photo, levels, reliability, games played, "Member since", Report, Block. No phone, no surname, no DOB, no exact age.

**P27 Edit profile and level.** Validation as P04. Level change limited to once every 14 days. If the community level is established, show "Your community level is 3.4. Consider choosing 3".

**P28 Settings.** Notifications (categories: game activity, booking changes [cannot be disabled; push or SMS], ratings reminders, marketing [off by default]); Privacy (show my photo; who can see my games: everyone / players I've played with); Blocked users; Payment receipts; Help and contact; Legal; Delete account (two-step, R-ACC-2).

**P29 Report.** Categories: no-show, abusive behaviour, harassment, unsafe or underage player, fake profile, payment issue, other. Free text (10-1000 characters). Optional "Also block this person". Confirmation: "Thanks. Our team reviews reports within 48 hours. If anyone is in danger, call 999."

**P30 Club membership link.** Choose club > enter membership number and surname as held by the club > submit > status "Pending club approval". The club approves in A11. Error: "Club didn't recognise those details" (after club rejection).

**P31 Game message board (Should).** Participants only. Text only, 500 characters, no links or phone numbers (R-SAF-4). Refreshes on open and on push. Report message. Closed 24h after the game.

**P32-P33 Events list and detail (Phase 2, feature-flagged).** Event types: club tournament, social, coaching session. Registration with payment uses the same PaymentIntent pattern. These screens keep the existing designs.

### 5.2 Club dashboard screens

| ID | Screen | Key elements | States and edge cases |
|---|---|---|---|
| A01 | Staff login | Email + password + TOTP (manager) or email magic link (staff); session 12h | Locked after 10 failures; expired link |
| A02 | Onboarding wizard | 7 steps (Section 4.3 UF10), progress saved per step | Stripe returns incomplete, so the status is "Action needed in Stripe"; cannot publish until `charges_enabled` |
| A03 | Day sheet | Grid courts x time (slot length granularity); colour by type: Rally booking, open game, block, MyCourts block; click for detail; date picker; "Now" line | Refresh every 30 s; empty day; partial (one court fails to load); DST days show both 01:00 rows labelled GMT/BST |
| A04 | Booking detail | Booker, participants, payments and refunds timeline, notes, actions (cancel with full refund, move court, mark checked-in, mark no-show, resend confirmation) | Move only to a free court at the same time; refund amounts previewed |
| A05 | Blocks and closures | Create a block: courts, start and end, reason, recurring (weekly) option; preview the affected bookings | Confirm cancels and refunds the affected bookings (R-CLUB-2); cannot block in the past |
| A06 | Courts | List, add or edit (name, number, sport, capacity, surface, active) | Deactivating a court with future bookings is blocked until those are moved or cancelled |
| A07 | Hours and slots | Weekly opening hours per court group; slot length (30/40/45/60/90/120); allowed durations; start alignment (on the hour, half hour) | Changes apply to future slots only; existing bookings are kept |
| A08 | Pricing | Rules: name, days, time range, audience (member tier / visitor), price per slot length, guest fee per extra non-member; priority order; preview calendar | Overlapping rules resolved by priority; a gap (no price) blocks publish |
| A09 | Booking rules | Advance window per audience (days, release time), max advance bookings per user per day, max per week, first-hour release limit, non-member same-day only, platform-allocated inventory, member must attend | Validation: release time HH:MM; window 0-60 days |
| A10 | Cancellation policy | Tiers (hours before start, refund percent), grace period after booking (minutes), re-booked slot refund on/off, max game drop-out cutoff | Preview example |
| A11 | Members | Import CSV (membership_no, first, last, email, phone, tier, expiry); link requests queue (approve/reject); search | Duplicate rows; mismatched names flagged |
| A12 | Payments | Stripe status, link to the Stripe dashboard, transaction list from the Rally DB, refunds, disputes notices | Disconnected account shows a red banner and pauses bookings |
| A13 | Reports | Utilisation by court and hour, revenue, open-game fill rate, no-shows, CSV export | |
| A14 | Staff | Invite, role (staff/manager), deactivate | Last manager cannot be removed |
| A15 | Club profile | Name, description, photos (max 10, 5 MB), amenities, address, contact | |
| A16 | Platform admin | Clubs (approve, suspend, platform fee bps and fixed pence), users (search, suspend, ban), reports queue, audit log, feature flags, remote config | Every action audited |

---

## 6. Business rules and edge cases (testable)

### 6.1 Constants (single source of truth, stored in `platform_settings`, overridable per club where marked)

| Constant | Default | Club override |
|---|---|---|
| HOLD_TTL | 10 min | No |
| HOLD_EXTENSION (once, while 3DS in progress) | 5 min | No |
| PAYMENT_PENDING_GIVE_UP | 30 min after hold expiry | No |
| JOIN_RESERVE_TTL | 10 min | No |
| APPROVAL_PAY_WINDOW | 2 h or until cutoff, whichever is sooner | No |
| APPROVAL_DECISION_DEADLINE | Request auto-expires at cutoff | No |
| WAITLIST_OFFER_WINDOW | 15 min (broadcast mode if less than 2 h to start) | No |
| DROP_CUTOFF options | 2, 6, 12, 24, 48 h | Club sets max allowed |
| DEFAULT_DROP_CUTOFF | 24 h | Yes |
| MIN_GAME_OPEN_LEAD | 2 h before start | No |
| RATING_WINDOW | 7 days after end | No |
| RATING_EDIT_WINDOW | 3 h after submit | No |
| NO_SHOW_WINDOW | 48 h after end | No |
| MIN_RATERS_FOR_COMMUNITY | 3 distinct raters | No |
| RELIABILITY_MIN_GAMES | 3 | No |
| LEVEL_CHANGE_COOLDOWN | 14 days | No |
| PLATFORM_FEE | 0 bps + 0 pence | Yes (platform admin only) |

### 6.2 Holds and double-booking prevention
- **R-HOLD-1** POST /holds acquires the Redis key `hold:{facility_id}:{start_utc_iso}:{end_utc_iso}` with SET NX PX 600000 and a random token. It then inserts a `bookings` row with status `pending_payment` and `hold_expires_at = now + 10 min` in the same request. If either step fails, nothing persists and the API returns 409 SLOT_TAKEN.
- **R-HOLD-2** The exclusion constraint `EXCLUDE USING gist (facility_id WITH =, during WITH &&) WHERE (status IN ('pending_payment','confirmed') )` on `bookings`, plus the same constraint on `court_blocks` checked by trigger, guarantees no two active bookings overlap even if Redis fails.\[51\]\[52\] Test: 200 concurrent hold requests for the same court and time produce exactly 1 success and 199 SLOT_TAKEN.
- **R-HOLD-3** Overlap is half-open `[start, end)`, so back-to-back bookings are allowed.\[53\]\[54\]
- **R-HOLD-4** A user may hold at most 2 active holds at once (429 HOLD_LIMIT).
- **R-HOLD-5** Hold expiry: a sweeper job every 30 s sets expired `pending_payment` rows (no succeeded payment) to `expired` and deletes their Redis keys. The hold-insert transaction also expires stale holds on the same facility and range before inserting.
- **R-HOLD-6** A payment succeeds after the hold expired: the webhook handler tries to set the booking to `confirmed`. If the row is `expired` and the slot is free, it reactivates the booking (constraint check) and confirms it. If the slot is taken, the booking is set to `failed_slot_lost`, the PaymentIntent is fully refunded, and push and SMS are sent. Test: simulate a webhook at T+11 min with and without a competing booking.
- **R-HOLD-7** HOLD_EXTENSION: the client calls POST /holds/{id}/extend once when PaymentSheet reports that authentication is required. The server extends to at most 15 minutes in total.

### 6.3 Payment confirmation and webhooks
- **R-PAY-1** A booking becomes `confirmed` only through the `payment_intent.succeeded` webhook (Connect endpoint) whose `metadata.booking_id` matches and whose amount equals the booking total. A client-side success never confirms.
- **R-PAY-2** Webhooks are stored first in `stripe_events` (unique on `event.id`), then processed by a queue worker. A duplicate delivery returns 200 and does nothing. Processing is idempotent by checking the current state (state machine transitions only from allowed states).
- **R-PAY-3** Events can arrive out of order. If `payment_intent.payment_failed` arrives after `succeeded`, it is ignored. Every mutating Stripe API call uses an `Idempotency-Key` derived from a domain id (for example `pi:booking:{id}`, `refund:split:{id}`, `reimb:split:{id}`).
- **R-PAY-4** Reconciliation job every 10 min: for `pending_payment` bookings older than 15 min, fetch the PaymentIntent from Stripe and apply its state (covers lost webhooks).
- **R-PAY-5** Amount tampering: the server computes all prices. The client never sends amounts.

### 6.4 Booking rules engine (per club)
- **R-RULE-1** Booking window: for audience A (member tier or visitor), a start time is bookable if `start_local_date <= today_local + advance_days(A)` and, for the furthest day, `now_local >= release_time(A)`. WRFC assumption: members 14 days from 11:00; visitors 0 days (same day only).\[1\]\[2\]
- **R-RULE-2** Limits: max advance bookings per user per club per local day of play (WRFC: 2);\[2\] bookings on the same day as play are excluded from the limit if the club enables "unlimited same-day".
- **R-RULE-3** First-hour release limit: within 60 min after release_time, at most 1 peak booking per user per release day (WRFC rule).\[2\]
- **R-RULE-4** Platform inventory: if the club enables `platform_inventory_only`, only facilities and times inside `platform_allocations` are offered (pilot carve-out, Section 15.4).
- **R-RULE-5** Member-only facilities or times: rules can restrict audience = members.
- **R-RULE-6** Booker must attend: the booker is always participant 1 and cannot leave their own game, only cancel the booking.
- **R-RULE-7** Time conflict: a user cannot hold, book or join two overlapping activities (422 TIME_CONFLICT).

### 6.5 Pricing
- **R-PRICE-1** Price for a booking = sum over the slot units of the matching price rule (highest priority) for the booker's audience. A booking that spans a peak boundary is priced per slot unit.
- **R-PRICE-2** Guest fees: if club setting `guest_fee_per_non_member` is on, each participant who is not a linked member pays the guest fee for the period (peak or off-peak by start time) on top of their share. A non-member booker's court fee already uses the visitor price, so the guest fee does not apply to the booker. Guest fees go to the club and are not reimbursed to the booker.
- **R-PRICE-3** Share = floor(court_fee_pence / total_players). Booker remainder = court_fee - share x joiners_wanted.
- **R-PRICE-4** Prices are snapshotted on the booking and the split rows. Later rule changes do not alter existing bookings.

### 6.6 Games: creation, joining, leaving, waitlist
- **R-GAME-1** A game requires `booking_id` (NOT NULL, UNIQUE). A booking has 0 or 1 games.
- **R-GAME-2** Created at checkout: the game row is inserted with status `draft` alongside the pending booking and becomes `open` in the same transaction that confirms the booking. If the booking fails or expires, the game is deleted.
- **R-GAME-3** Opened later: allowed only if the booking is `confirmed`, start minus now is at least 2 h, and no game exists.
- **R-GAME-4** Capacity: `max_players` = court capacity (sport config: doubles 4, singles 2). Joiners allowed = max_players - 1.
- **R-JOIN-1** Instant join requires: game `open`; spots available; effective level within range; reliability gate passed; no block between the user and any participant; no time conflict; age 18+.
- **R-JOIN-2** Request mode: the request is free. The host approves or declines. Approval reserves a spot for APPROVAL_PAY_WINDOW. Unpaid expiry releases the spot, with no penalty the first time and a soft warning on repeats (3 expiries in 30 days counts as 1 late drop).
- **R-JOIN-3** Payment: a spot is reserved for JOIN_RESERVE_TTL when PaymentSheet opens (Redis `gamespot:{game_id}` counter plus a DB `pending_payment` participant row). Confirmed on the webhook. If the game filled meanwhile (reservation expired), the payment is refunded in full automatically.
- **R-JOIN-4** Full game: when confirmed joiners equal the joiners allowed, status becomes `full`. The waitlist opens (max 10).
- **R-WAIT-1** When a spot frees: if more than 2 h before start, the first waitlisted user gets an exclusive offer for 15 min, then the next. If less than 2 h, all waitlisted users are notified at once and the first to pay wins. Waitlisted users never pay before the offer.
- **R-LEAVE-1** Before the cutoff, a joiner leaving is refunded the share plus any guest fee in full.
- **R-LEAVE-2** After the cutoff, a joiner may leave with no refund; their share still reimburses the booker; it counts as a late drop.
- **R-LEAVE-3** The host may remove a joiner before the cutoff with a reason; the joiner is refunded in full and there is no reliability impact on the joiner. If a host removes more than 3 joiners in 30 days, it is flagged for review.

### 6.7 Reimbursement (split model A)
- **R-SPLIT-1** At the game cutoff (`booking.start - drop_cutoff`), a job refunds the booker's PaymentIntent by the sum of confirmed joiner shares (one refund per split row, idempotent `reimb:split:{id}`).
- **R-SPLIT-2** Joiners who join after the cutoff (allowed until start minus 30 min) trigger an immediate reimbursement refund to the booker after their payment is confirmed.
- **R-SPLIT-3** A refund can never exceed the original charge minus earlier refunds. With R-PRICE-3, the maximum total reimbursement equals court_fee minus the booker's share, so this holds by construction.
- **R-SPLIT-4** "Some players do not pay" cannot leave a debt. Unpaid people are never participants. The booker's worst case is having paid the full court fee, which they knowingly paid at checkout.
- **R-SPLIT-5** Below minimum players at the cutoff: the cutoff is deferred to start minus 2 h. Joiners are notified ("Only 2 of 4 so far, you can still leave with a full refund until 18:00"). At the deferred cutoff, reimbursement runs as normal. The booking is never auto-cancelled, because the court is paid and the booker may still play.

### 6.8 Cancellations, changes, no-shows
- **R-CAN-1** Booker cancels: booker refund = policy_percent(hours_before_start) x (booker charge - reimbursements already made). Every confirmed joiner is refunded 100 percent (share plus guest fee). Pending requests are cancelled. Waitlist is cleared. Everyone gets a push, and SMS if within 24 h of start.
- **R-CAN-2** Club cancels or blocks a court: every payer gets 100 percent of what they paid (booker net and all joiners). The booking becomes `cancelled_by_club` with a reason code. Push plus SMS goes to everyone. If before start, the app suggests "Same time, other courts" if any are free. The platform fee (if any) is refunded in full (`refund_application_fee=true`).
- **R-CAN-3** Club moves a booking to another court at the same time: the game continues, everyone is notified, nobody is charged.
- **R-CAN-4** Club changes the time (rare; for example a hall overrun): treated as a move with consent. Participants get 12 h (or until 1 h before the new start) to leave with a full refund regardless of the cutoff. The booker may cancel with a full refund.
- **R-CAN-5** Booker-initiated reschedule: not supported in MVP. Cancel and rebook under policy. Phase 2: reschedule allowed if no joiners and the club allows it.
- **R-CAN-6** Grace period: if the club sets `grace_minutes` (proposed 15), cancelling within that time of booking gives a full refund, provided start is more than 2 h away. This addresses the Playo complaint about booking 7 h ahead under an 8 h policy.\[22\]
- **R-CAN-7** Re-booked slot refund (WRFC rule, Should): if a cancelled-without-refund slot is booked again for the same court and start, the original booker gets their forfeited amount back,\[2\] up to the new booking's court fee.
- **R-NOSHOW-1** Within 48 h after the end, any attendee may flag another as a no-show. A no-show is confirmed if strictly more than half of the other confirmed participants flag them, or the club marks them in A04. A booker marked no-show by the club counts the same.
- **R-NOSHOW-2** A confirmed no-show gets no refund (already paid), loses the right to rate that game, and is counted in reliability.
- **R-NOSHOW-3** Booker no-show with joiners present: the game goes ahead; the joiners' shares already reimbursed the booker; nothing changes financially.

### 6.9 Skill rating system

#### 6.9.1 Level scale (Rally club scale; an assumption not endorsed by Badminton England, to be checked with the WRFC head coach)

| Level | Name | Plain-language descriptor | WRFC grade mapping (assumption) |
|---|---|---|---|
| 1 | New | New to badminton or returning after years; learning grips and serves | Sunday beginners |
| 2 | Beginner | Can rally gently; serves mostly in; learning scoring and positions | Sunday beginners / improvers |
| 3 | Improver | Consistent clears from midcourt; knows doubles rotation basics | C |
| 4 | Intermediate | Reaches the baseline with clears; smashes and drop shots; understands attack and defence formations | C+ / B |
| 5 | Strong intermediate | Plays club-night graded sessions comfortably; deceptive shots; good defence | B+ |
| 6 | Advanced | League or county team level; fast, consistent and tactical | A |
| 7 | Elite | National-ranked or ex-county first team | A exclusive / elite squad |

Sport config stores the scale (`sport_levels`), so other sports can define their own.

#### 6.9.2 Display and combination
- Shown side by side: "Self 4 | Community 4.3 (7)". Before 3 raters: "Self 4 | Community: new".
- **Effective level** (used for filters and range checks) = community level rounded to 0.5 if the rater count is at least 3; otherwise the self level.
- Community level (Bayesian-shrunk weighted mean): `C = (k x S + sum(w_i x r_i)) / (k + sum(w_i))`, with S = self level, k = 2, r_i = each rater's latest rating, w_i = recency weight x rater trust x outlier factor.
- Recency weight = 0.5 ^ (age_days / 120), floor 0.1. This keeps most weight on recent games, which follows Playo's 90/10 recent-weighting principle.
- Rater trust = 0.5 if the rater has fewer than 3 completed games or the account is under 14 days old; 1.0 otherwise; 0 if the rater is suspended.
- Outlier factor: if n is at least 5 and |r_i - median| > 2, then 0.25.
- Pair cap: only each rater's latest rating counts (Playo). If a rater and ratee have played together in more than 50 percent of the ratee's last 10 games, that rater's weight is multiplied by 0.5 (anti-clique).

#### 6.9.3 Eligibility and anti-abuse rules
- **R-RAT-1** A rating is accepted only if both users were confirmed participants, the game is `completed`, neither was confirmed as a no-show, and it is within 7 days of the end.
- **R-RAT-2** Unique (game_id, rater_id, ratee_id). One edit within 3 h.
- **R-RAT-3** Anonymity: raters are never shown. The community level is displayed only once there are 3 distinct raters. Rating counts are shown as totals.
- **R-RAT-4** Revenge guard: if either user reported the other for that game, or blocked them, the rating is held (weight 0) pending moderation.
- **R-RAT-5** Inflation detection: nightly job flags reciprocal pairs (A rates B and B rates A both 2 or more levels above their own self levels, three or more times) and rings (3 or more users rating each other at least 2 above the rest of their raters). Flagged ratings go to weight 0 and admin review.
- **R-RAT-6** The self level remains editable but is limited by LEVEL_CHANGE_COOLDOWN. Self changes do not erase community ratings.
- **R-RAT-7** Drift and recalibration: if |C - S| is at least 1.5 with 5 or more raters, the app prompts the user "Players rate you around 3.5. Update your level?" (non-blocking). Inactivity of more than 180 days: the community level shows "(last rated in Mar)" and stays as is.
- **R-RAT-8** Range enforcement: the join check uses the effective level. If self and community differ by 1 or more and community is established, community wins. Hosts in approval mode can accept anyone.
- **R-RAT-9** Ratings are about skill only. Behaviour goes to reports and reliability, so the two signals stay separate.
- **R-RAT-10** Admin can void ratings (audited).
- **R-RAT-11** Self-level changes are limited to once every 14 days.

#### 6.9.4 Comparison and recommendation

| Approach | How it works | Pros | Cons for Rally |
|---|---|---|---|
| Peer rating average (Playo) | Peers rate level; weighted toward recent ratings; anonymous | Works for social doubles with no recorded scores; simple; explainable | Subjective; collusion risk (mitigated above) |
| Elo-style results (Playtomic 0-7 with reliability) | Level moves on competitive results relative to expected | Objective once there is volume | Needs score entry, mixed-partner doubles attribution, and enough matches (Padeli's Playtomic guide says swings of 0.5 to 1.0 are normal in the first 15 to 20 rated matches); visible user anger at swings ("2.0 to 0.9 in one week") |
| Glicko-2 | Elo plus a rating deviation (uncertainty) | Handles new players and inactivity better | More complex; same data needs |
| Self-selected only (MATCHi 1-10) | User picks | Zero friction | Inflation, mismatches |

**Recommendation:** launch with the peer-rating model in 6.9.2 (Must). Record optional game scores from Phase 3. Run Glicko-2 in shadow mode for a few months and only show it if it predicts results better than the peer level (Could).

### 6.10 Reliability, penalties, bans
- **R-REL-1** Reliability percent = attended / (attended + confirmed no-shows + late drops) over the last 20 committed games. Shown after 3 games, otherwise "New".
- **R-REL-2** Gates: under 70 percent means request-to-join only (no instant join) and no hosting of instant-join games. Under 50 percent means joining is suspended for 14 days. 2 confirmed no-shows in 30 days means joining is suspended for 7 days. Bookings are unaffected (the club is paid).
- **R-REL-3** A late drop is leaving after the cutoff, or not paying within the approval window 3 times in 30 days.
- **R-REL-4** Club-cancelled and host-removed events never affect reliability.
- **R-BAN-1** Admin actions: warn, suspend (1-90 days), ban. A ban cancels future joins (full refunds) and future bookings (full refunds as goodwill). It blocks re-registration by phone hash and device id.
- **R-REP-1** Reports create a moderation ticket. Target first response is 48 h. Safeguarding-category reports (underage, threats) page the admin by SMS and email immediately.

### 6.11 Safety and abuse prevention
- **R-SAF-1** All users are 18+ at launch (DOB gate plus Terms). Any underage report suspends the account pending ID check.
- **R-SAF-2** Phone verified by OTP. One account per phone. VoIP numbers can be blocked (Twilio Lookup, Should).
- **R-SAF-3** Public profile shows only first name and initial. No contact details are exchanged by the app.
- **R-SAF-4** Free text (game note, messages) is filtered for phone numbers, emails, URLs and a profanity list. Matches are rejected with "Please keep contact details out of notes".
- **R-SAF-5** Blocking: hides each user from the other in games and lists. Neither can join a game the other is in (the joiner gets "This game isn't available"). It does not cancel existing joint games, but the blocker can leave with a full refund at any time.
- **R-SAF-6** Velocity limits: max 5 game joins per 24 h, 3 open games hosted at once, 10 reports per day.

### 6.12 Time and DST
- **R-TIME-1** All timestamps are stored as `timestamptz` (UTC). Club timezone is `Europe/London` (per-club column for future expansion).
- **R-TIME-2** Slot templates are in local wall-clock time. Generation converts each local start to UTC with a tz database (Luxon or Temporal polyfill). Spring-forward non-existent local times (01:00-01:59 on the last Sunday of March) are skipped. Autumn repeated hour (01:00-01:59 on the last Sunday of October) generates two distinct UTC slots labelled "01:00 GMT" and "01:00 BST" in the UI. Test fixtures cover both 2027 transitions.
- **R-TIME-3** Durations are computed in UTC, so a 60-minute booking is always 60 real minutes.
- **R-TIME-4** "Today" for booking windows means the local date in Europe/London, not UTC.

### 6.13 Notifications
- **R-NOT-1** Events and channels:

| Event | Push | SMS | Email |
|---|---|---|---|
| Booking confirmed | Yes | No | Receipt |
| Booking cancelled by club | Yes | Yes | Yes |
| Game: someone joined / left | Booker | No | No |
| Join request / approved / declined | Yes | No | No |
| Waitlist offer | Yes | Yes if less than 2 h | No |
| Cutoff reminder (2 h before cutoff) | Yes | No | No |
| Game reminder (3 h before start) | Yes | No | No |
| Below minimum at cutoff | Yes | No | No |
| Refund issued | Yes | No | Yes |
| Rate players | Yes | No | No |
| Account or safety action | Yes | Yes | Yes |

- **R-NOT-2** Critical events (club cancellation, waitlist offer under 2 h, account action) fall back to SMS if push is disabled or delivery fails.
- **R-NOT-3** Quiet hours 22:00-07:00 for non-critical pushes (queued until 07:00).

### 6.14 Account deletion and data
- **R-ACC-1** Delete account is available in the app (Settings).
- **R-ACC-2** Deletion is blocked while the user has upcoming confirmed bookings or games ("Cancel or finish these first"), which avoids orphaning joiners. Otherwise the account is soft-deleted at once (hidden), and personal data is erased or pseudonymised after 30 days. Financial records (payments, refunds) are kept for 6 years with the user reference pseudonymised (assumed accounting basis; confirm with an accountant).
- **R-ACC-3** Ratings given stay in aggregates (anonymous). Ratings received are deleted with the account.

---

## 7. Data architecture

### 7.1 Conventions
- PostgreSQL 16 with extensions `postgis`, `btree_gist`, `pgcrypto`, `citext`.
- PK: `id uuid DEFAULT gen_random_uuid()`. Every table has `created_at timestamptz NOT NULL DEFAULT now()` and `updated_at timestamptz NOT NULL DEFAULT now()` (trigger). Soft delete: `deleted_at timestamptz NULL` where noted.
- Money: `integer` pence plus `currency char(3) NOT NULL DEFAULT 'GBP'`.
- Tenant scoping: every club-owned table has `club_id uuid NOT NULL` with FK and index. API repositories require the club scope (Section 9.4). Postgres row-level security on club tables is Should (Phase 2), with `SET app.club_id` per request for dashboard queries.
- Migrations: Prisma Migrate or TypeORM migrations are not used for constraints they cannot express; use **plain SQL migrations with node-pg-migrate** (or Drizzle with custom SQL), forward-only, reviewed in PRs, run in CI against a disposable PostGIS container, applied to staging before prod. Exclusion constraints and PostGIS columns need raw SQL in any ORM.

### 7.2 Corrections to the existing model

| Existing entity | Change | Reason |
|---|---|---|
| USERS | Keep. Add DOB, phone_hash, status, deletion fields | Safeguarding, deletion |
| SPORTS | Keep. Add config JSON (capacities, slot lengths, scoring) | Config-only expansion |
| VENUES | Rename the tenant to CLUBS; VENUES = physical sites of a club (1..n) | Multi-club tenancy; one club may have several sites |
| FACILITIES | Keep as courts (facility_type per sport) | |
| SLOTS | **Replace** materialised slots with `slot_templates` plus computed availability | Avoids regeneration on rule changes and DST bugs; the exclusion constraint lives on bookings |
| BOOKINGS | Add `during tstzrange`, status machine, hold fields, price snapshot | Overlap prevention |
| GAMES | Add `booking_id NOT NULL UNIQUE` | Core rule |
| GAME_PARTICIPANTS | Add status machine, payment link | |
| EVENTS / EVENT_REGISTRATIONS | Keep for Phase 2 | |
| PAYMENTS | Keep; one row per PaymentIntent; add `refunds` table | |
| booking_payment_splits | Keep; one row per joiner share (and the booker share) with reimbursement status | Split model A |
| New | clubs, club_settings, club_staff, memberships, membership_tiers, price_rules, booking_rules, cancellation_policies, court_blocks, platform_allocations, user_sport_profiles, peer_ratings, no_show_flags, reports, user_blocks, game_waitlist, notifications, devices, stripe_accounts, stripe_events, idempotency_keys, audit_log, platform_settings, support_tickets | |

### 7.3 Enums
```
user_status: active, suspended, banned, deleted
staff_role: club_staff, club_manager
platform_role: none, platform_support, platform_admin
booking_status: pending_payment, confirmed, expired, failed_slot_lost, cancelled_by_user, cancelled_by_club, completed
game_status: draft, open, full, closed, locked, in_progress, completed, cancelled
join_mode: instant, approval
visibility: public, link_only
participant_status: requested, approved_awaiting_payment, pending_payment, confirmed, left, removed, declined, expired, no_show, attended
split_mode: equal, host_covers
split_status: pending, paid, refunded_to_payer, reimbursed_to_booker, forfeited
payment_status: requires_payment_method, processing, succeeded, failed, canceled
payment_purpose: booking, game_share, event_registration
refund_reason: club_cancellation, user_cancellation_policy, joiner_leave, reimbursement, slot_lost, game_full_race, admin_goodwill, rebooked_slot
block_reason: maintenance, weather_or_leak, club_event, external_system, other
membership_status: pending, active, rejected, expired
report_category: no_show, abuse, harassment, underage_or_safeguarding, fake_profile, payment, other
report_status: open, in_review, actioned, dismissed
stripe_account_type: standard, express
```

### 7.4 Tables (columns, types, constraints, indexes)

**users**: id; phone_e164 citext UNIQUE NOT NULL (nullable after deletion); phone_hash bytea UNIQUE NOT NULL (HMAC, kept after deletion for ban enforcement); first_name varchar(40); last_name varchar(40); email citext NULL; dob date NOT NULL CHECK (dob <= current_date - interval '18 years') (enforced by the app at insert; the constraint is a CHECK on insert via trigger since current_date is not immutable); photo_url text; status user_status DEFAULT 'active'; platform_role platform_role DEFAULT 'none'; marketing_opt_in bool DEFAULT false; last_login_at; deleted_at; erase_after timestamptz. Indexes: status.

**devices**: id; user_id FK; expo_push_token text UNIQUE; platform (ios/android); app_version; last_seen_at. Index user_id.

**refresh_tokens**: id; user_id; token_hash bytea UNIQUE; family_id uuid; expires_at; revoked_at; replaced_by uuid; device_id. Index (user_id), (family_id).

**sports**: id; code varchar(30) UNIQUE ('badminton'); name; is_active bool; config jsonb NOT NULL (example: `{"formats":[{"code":"singles","players":2},{"code":"doubles","players":4}],"default_format":"doubles","slot_lengths":[30,40,45,60,90,120],"rating_scale":"club_1_7"}`).

**sport_levels**: id; sport_id FK; level smallint; name; descriptor text; UNIQUE (sport_id, level).

**user_sport_profiles**: id; user_id; sport_id; self_level smallint NOT NULL; self_level_updated_at; preferred_format; community_level numeric(3,2) NULL; community_rater_count int DEFAULT 0; reliability_pct numeric(5,2) NULL; committed_games int DEFAULT 0; games_completed int DEFAULT 0; UNIQUE (user_id, sport_id).

**clubs** (tenant): id; name; slug UNIQUE; status (draft, pending_approval, live, suspended); timezone text DEFAULT 'Europe/London'; contact_email; phone; description; amenities jsonb; photos jsonb; is_not_for_profit bool (VAT info, assumption); deleted_at.

**club_settings** (1:1 club): club_id PK/FK; platform_fee_bps int DEFAULT 0 CHECK (0..3000); platform_fee_fixed_pence int DEFAULT 0; max_drop_cutoff_hours int DEFAULT 48; default_drop_cutoff_hours int DEFAULT 24; guest_fee_enabled bool; allow_open_games bool DEFAULT true; allow_non_member_joiners bool DEFAULT true; platform_inventory_only bool DEFAULT false; grace_minutes int DEFAULT 0; rebooked_slot_refund bool DEFAULT false; updated_by.

**venues**: id; club_id; name; address_line1; address_line2; town; postcode varchar(8); location geography(Point,4326) NOT NULL; is_active. Index GIST(location), (club_id).

**facilities** (courts): id; club_id; venue_id; sport_id; name; number smallint; capacity smallint NOT NULL; surface text; is_active; sort_order. UNIQUE (venue_id, sport_id, number).

**slot_templates**: id; club_id; facility_id NULL (null = all courts of the venue and sport); venue_id; sport_id; day_of_week smallint (1-7); open_local time; close_local time; slot_length_min smallint; allowed_durations smallint[]; start_alignment_min smallint; valid_from date; valid_to date NULL.

**membership_tiers**: id; club_id; name ('Full', 'Off-peak', 'Junior', 'Corporate off-peak'); allowed_time_rule jsonb (for example off-peak only).

**memberships**: id; club_id; user_id NULL; tier_id; membership_no varchar(40); first_name; last_name; status membership_status; expires_on date; source (csv_import, link_request); UNIQUE (club_id, membership_no). Index (user_id, club_id).

**price_rules**: id; club_id; venue_id; sport_id; name; days smallint[]; start_local time; end_local time; audience ('visitor' or tier_id); price_pence_per_60 int (normalised; pro rata for other lengths, rounded to the penny); guest_fee_pence int NULL; priority int; valid_from; valid_to.

**booking_rules**: id; club_id; audience; advance_days smallint; release_time_local time; max_advance_per_day smallint NULL; max_per_week smallint NULL; first_hour_peak_limit smallint NULL; same_day_unlimited bool.

**cancellation_policies**: id; club_id; tiers jsonb (sorted array of `{"min_hours_before": 48, "refund_pct": 100}`); version int; active bool. Bookings reference the version they were made under.

**platform_allocations**: id; club_id; facility_id; days smallint[]; start_local; end_local; valid_from; valid_to.

**court_blocks**: id; club_id; facility_id; during tstzrange NOT NULL; reason block_reason; note; recurring_rule text NULL; created_by. Constraint: `EXCLUDE USING gist (facility_id WITH =, during WITH &&)`. Trigger: on insert, cancel overlapping active bookings through the application service (not inside the trigger; the service runs it transactionally, R-CAN-2).

**bookings**: id; club_id; facility_id; booker_id; sport_id; during tstzrange NOT NULL CHECK (lower(during) < upper(during)); status booking_status; hold_expires_at; court_fee_pence; guest_fee_pence; platform_fee_pence; total_pence; audience_snapshot; price_breakdown jsonb; cancellation_policy_id; cancelled_at; cancelled_by; cancel_reason; source ('app','admin'). Constraint: `EXCLUDE USING gist (facility_id WITH =, during WITH &&) WHERE (status IN ('pending_payment','confirmed'))`. Indexes: (club_id, lower(during)), (booker_id, lower(during)), (status, hold_expires_at).

**games**: id; club_id; booking_id UNIQUE NOT NULL FK; host_id (= booker); status game_status; format; max_players; min_players; level_min numeric(2,1); level_max numeric(2,1); split_mode; share_pence; join_mode; visibility; short_code varchar(8) UNIQUE; drop_cutoff_hours; cutoff_at timestamptz; note varchar(280); location geography(Point,4326) (copied from the venue for search); starts_at timestamptz (copied); CHECK (level_min <= level_max). Indexes: GIST(location), (status, starts_at), (club_id).

**game_participants**: id; game_id; user_id; role ('host','joiner'); status participant_status; approved_at; pay_by; joined_at; left_at; leave_reason; attendance ('attended','no_show', null). UNIQUE (game_id, user_id). Partial index for counting confirmed.

**game_waitlist**: id; game_id; user_id; position int; offered_at; offer_expires_at; status ('waiting','offered','accepted','expired','removed'). UNIQUE (game_id, user_id).

**payments**: id; club_id; user_id; purpose payment_purpose; booking_id NULL; game_participant_id NULL; event_registration_id NULL; stripe_account_id text; stripe_payment_intent_id text UNIQUE; amount_pence; application_fee_pence; status payment_status; idempotency_key UNIQUE; failure_code.

**refunds**: id; payment_id; stripe_refund_id UNIQUE; amount_pence; reason refund_reason; status; idempotency_key UNIQUE; initiated_by.

**booking_payment_splits**: id; booking_id; game_id; participant_id; payer_user_id; share_pence; guest_fee_pence; payment_id; status split_status; reimbursed_refund_id NULL. UNIQUE (game_id, participant_id).

**peer_ratings**: id; game_id; rater_id; ratee_id; sport_id; level smallint CHECK (1..7); weight_override numeric NULL; held bool DEFAULT false; edited_at; UNIQUE (game_id, rater_id, ratee_id); CHECK (rater_id <> ratee_id). Index (ratee_id, created_at).

**no_show_flags**: id; game_id; flagger_id (or staff id); flagged_user_id; source ('player','club'); UNIQUE (game_id, flagger_id, flagged_user_id).

**reports**: id; reporter_id; reported_user_id; game_id NULL; category; text; status; assigned_to; resolution; resolved_at.

**user_blocks**: blocker_id; blocked_id; created_at; PK (blocker_id, blocked_id).

**notifications**: id; user_id; type; payload jsonb; channel; sent_at; read_at; status.

**stripe_accounts**: id; club_id UNIQUE; stripe_account_id UNIQUE; type stripe_account_type; charges_enabled; payouts_enabled; requirements jsonb; connected_at; disconnected_at.

**stripe_events**: id text PK (Stripe event id); type; account text; payload jsonb; received_at; processed_at; error.

**idempotency_keys**: key text; user_id; endpoint; request_hash; response jsonb; status_code; created_at; PK (user_id, key). TTL 24 h (purged nightly).

**audit_log**: id bigserial; actor_type ('user','staff','admin','system'); actor_id; club_id NULL; action; entity; entity_id; before jsonb; after jsonb; ip; created_at. Append-only (no UPDATE/DELETE grants).

**support_tickets**: id; user_id; club_id NULL; booking_id NULL; category; message; status; sla_due_at.

**events / event_registrations** (Phase 2): as the existing design, plus club_id, payments link, capacity, waitlist.

**platform_settings**: key PK; value jsonb; updated_by.

### 7.5 Retention (assumptions to confirm in the DPIA)

| Data | Retention |
|---|---|
| Account profile | Until deletion plus 30 days |
| Bookings, payments, refunds | 6 years (pseudonymised after deletion) |
| Peer ratings | 2 years, then aggregated only |
| Reports and moderation | 3 years, or longer for safeguarding |
| OTP and auth logs | 90 days |
| Push tokens | Until invalid or logout |
| Analytics events | 14 months, pseudonymous id |

---

## 8. API specification

### 8.1 Conventions
- Base `/v1`. JSON. Auth `Authorization: Bearer <access JWT>`. Club dashboard uses `/v1/club/{clubId}/...` with a staff JWT (audience `club`). Platform admin uses `/v1/admin/...`.
- Pagination: cursor based, `?limit=20&cursor=...`, with response `{data:[], next_cursor}`.
- Idempotency: `Idempotency-Key` header (UUID) is **required** on POST /holds, /bookings/*/pay, /games/*/join, /cancel, /leave, /refunds. Same key and body replay the stored response; same key with a different body returns 422 IDEMPOTENCY_MISMATCH.
- Errors: `{ "error": { "code": "SLOT_TAKEN", "message": "...", "details": [ {"field":"...","issue":"..."} ] } }`.
- Rate limits (Redis token bucket): OTP send 5/h per phone and 20/h per IP; auth verify 10/15 min; general 120/min per user; search 60/min; webhooks unlimited.
- Times: ISO 8601 with offset; the server returns `starts_at` UTC plus `local` strings.

### 8.2 Error codes
`VALIDATION_FAILED 400, UNAUTHENTICATED 401, TOKEN_EXPIRED 401, FORBIDDEN 403, NOT_FOUND 404, SLOT_TAKEN 409, GAME_FULL 409, GAME_EXISTS 409, ALREADY_JOINED 409, HOLD_EXPIRED 410, RULE_VIOLATION 422, LEVEL_OUT_OF_RANGE 422, RELIABILITY_RESTRICTED 422, TIME_CONFLICT 422, TOO_LATE 422, UNDERAGE 422, BLOCKED_RELATIONSHIP 422, CLUB_PAYMENTS_DISABLED 422, IDEMPOTENCY_MISMATCH 422, HOLD_LIMIT 429, RATE_LIMITED 429, PAYMENT_PROVIDER_ERROR 502, MAINTENANCE 503`.

### 8.3 Endpoints (player)

| Method | Path | Purpose | Request | Response |
|---|---|---|---|---|
| POST | /auth/otp/send | Send OTP | {phone} | 202 |
| POST | /auth/otp/verify | Verify | {phone, code, device} | {access, refresh, is_new_user} |
| POST | /auth/refresh | Rotate | {refresh} | {access, refresh} |
| POST | /auth/logout | Revoke family | {refresh} | 204 |
| GET/PATCH | /me | Profile | {first_name,...} | user |
| PUT | /me/sports/{sport}/level | Self level | {level, format} | profile |
| DELETE | /me | Delete account | - | 202 / 409 HAS_UPCOMING |
| POST | /me/devices | Register push token | {token, platform} | 204 |
| GET | /geo/postcode/{pc} | Proxy to postcodes.io with cache | - | {lat, lng, outcode} |
| GET | /venues | Search | lat,lng,radius_mi,date,time_window,sport,sort | venues with next_slots |
| GET | /venues/{id} | Detail | - | venue, courts, prices for me, rules for me |
| GET | /venues/{id}/availability | Slots | date, duration, sport | [{start, end, facility_id, price_pence, available}] |
| POST | /holds | Create hold | {facility_id or venue_id+any_court, start, duration, game?:{...}} | {booking_id, hold_expires_at, price_breakdown} |
| POST | /holds/{bookingId}/extend | 3DS extension | - | {hold_expires_at} |
| DELETE | /holds/{bookingId} | Release | - | 204 |
| POST | /bookings/{id}/pay | Create PaymentIntent | - | {client_secret, stripe_account_id, ephemeral_key?} |
| GET | /bookings/{id} | Status | - | booking with game |
| GET | /me/bookings | List | status, cursor | bookings |
| GET | /bookings/{id}/cancel-preview | Refund preview | - | {booker_refund_pence, joiner_count} |
| POST | /bookings/{id}/cancel | Cancel | {reason?} | booking |
| POST | /bookings/{id}/game | Open to players | game settings | game |
| PATCH | /games/{id} | Edit (host) | allowed fields | game |
| POST | /games/{id}/close | Close to new players | - | game |
| GET | /games | Browse | lat,lng,radius_mi,level_min,level_max,fits_me,date_from,date_to,time_windows,format,club_ids,max_price,instant_only,sort,cursor | games |
| GET | /games/{id} or /g/{shortCode} | Detail | - | game, participants, my_status, price_for_me |
| POST | /games/{id}/join | Instant join, creates PI | - | {participant_id, client_secret, stripe_account_id} |
| POST | /games/{id}/requests | Request | {message?} | participant |
| POST | /games/{id}/requests/{pid}/approve or /decline | Host | - | participant |
| POST | /games/{id}/participants/{pid}/pay | Pay after approval | - | {client_secret,...} |
| POST | /games/{id}/leave | Leave | {reason} | {refund_pence} |
| DELETE | /games/{id}/participants/{pid} | Host removes | {reason} | 204 |
| POST/DELETE | /games/{id}/waitlist | Join or leave waitlist | - | waitlist entry |
| GET/POST | /games/{id}/messages | Board | {text} | messages |
| GET | /games/{id}/rating-form | Rateable attendees | - | list |
| POST | /games/{id}/ratings | Submit | [{ratee_id, level or null, no_show:boolean}] | 201 |
| GET | /users/{id} | Public profile | - | public fields |
| POST/DELETE | /users/{id}/block | Block | - | 204 |
| POST | /reports | Report | {user_id, game_id?, category, text} | 201 |
| POST | /memberships/link | Link request | {club_id, membership_no, last_name} | membership |
| GET | /me/notifications | Inbox | cursor | list |
| POST | /support/tickets | Help | {...} | ticket |

### 8.4 Endpoints (club dashboard, prefix /v1/club/{clubId})
GET /day-sheet?date; GET /bookings (search); GET /bookings/{id}; POST /bookings/{id}/cancel {reason} (full refund); POST /bookings/{id}/move {facility_id}; POST /bookings/{id}/attendance {user_id, status}; CRUD /facilities, /slot-templates, /price-rules, /booking-rules, /cancellation-policies, /platform-allocations, /blocks (POST returns affected bookings when `?preview=true`); /membership-tiers, /memberships (POST /memberships/import multipart CSV), /memberships/{id}/approve or /reject; GET /reports/utilisation, /reports/revenue; /staff; GET /stripe/status; POST /stripe/connect-link (returns OAuth URL or Account Link URL).

### 8.5 Admin (prefix /v1/admin)
/clubs (approve, suspend, PATCH settings incl. platform_fee), /users (suspend, ban, void ratings), /reports queue, /audit-log, /feature-flags, /platform-settings.

### 8.6 Webhooks
- `POST /v1/webhooks/stripe/connect` (Connect endpoint, signature verified with the Connect signing secret). Events: payment_intent.succeeded, payment_intent.payment_failed, payment_intent.canceled, charge.refunded, refund.updated, charge.dispute.created, charge.dispute.closed, account.updated, account.application.deauthorized.
- `POST /v1/webhooks/stripe/platform` (platform events if any, for example Phase 2 platform fee invoicing).
- `POST /v1/webhooks/twilio/status` (SMS delivery receipts).
- Handler: verify signature > insert into stripe_events (ON CONFLICT DO NOTHING) > enqueue > return 200 within 2 s.

### 8.7 Real-time needs (justification)

| Need | Approach | Why |
|---|---|---|
| Slot availability freshness | Poll every 20 s on P09 plus 409 handling | The constraint guarantees correctness; polling is cheap and simple |
| Booking confirmation after payment | Poll 1.5 s for up to 60 s | Short-lived; avoids socket infrastructure |
| Game roster changes | Push notification plus refetch on focus | Low frequency |
| Day sheet | Poll 30 s | Desk staff tolerate 30 s |
| Messages (Should) | Refetch on open plus push; Phase 2 SSE | Low volume |

WebSockets are deliberately out of MVP scope to save cost and complexity. Revisit if messages become heavily used.

---

## 9. System architecture

### 9.1 Modules (NestJS)
`auth, users, sports, clubs (settings, staff), venues (search), facilities, availability (template engine), pricing, rules, holds, bookings, games, participants, waitlist, payments (Stripe service, webhooks, reconciliation), refunds, ratings, reliability, moderation (reports, blocks, bans), notifications (push, SMS, email), memberships, admin, audit, analytics, support`. Shared types and zod schemas live in `packages/shared` and are used by mobile, admin and API.

Monorepo: `apps/mobile` (Expo), `apps/api` (NestJS), **`apps/admin` (new: React with Vite or Next.js, Tailwind to share tokens with NativeWind)**, `packages/shared` (types, zod, constants from 6.1, pricing and policy pure functions with unit tests), `packages/ui-tokens`. Tooling: pnpm workspaces and Turborepo.

### 9.2 Auth
- Player: phone OTP through Twilio Verify. Access JWT (RS256, 15 min, claims sub, role, ver). Refresh token opaque, 30 days, rotating, stored hashed, reuse detection revokes the family. Stored on device in Expo SecureStore.
- Sign in with Apple: **not required** while phone OTP is the only login, because Apple guideline 4.8 applies when an app uses a third-party or social login for the primary account. If Google sign-in is ever added, Sign in with Apple must be added too. Recorded in 16.2.
- Staff: separate audience (`club`), email + password (argon2id) + TOTP for managers; magic link optional for staff. 12 h session.
- Platform admin: staff auth with TOTP mandatory, IP allow-list optional.

### 9.3 RBAC

| Permission | Player | Club staff | Club manager | Platform support | Platform admin |
|---|---|---|---|---|---|
| Book, join, rate | Yes | as player | as player | as player | as player |
| View own club day sheet and bookings | - | Yes | Yes | read | Yes |
| Cancel booking with full refund, block court, mark attendance | - | Yes | Yes | - | Yes |
| Edit courts, hours, pricing, rules, policies | - | - | Yes | - | Yes |
| Approve members, manage staff | - | Approve members | Yes | - | Yes |
| Stripe connect | - | - | Yes | - | - |
| Set platform fee | - | - | - | - | Yes |
| Moderate users, void ratings, ban | - | - | - | Yes (no ban) | Yes |

Enforcement: Nest guards check role plus `clubId` membership in `club_staff`. Every repository method on club data requires `clubId`. Integration tests assert cross-tenant access returns 404.

### 9.4 Redis lock design
- Hold: `SET hold:{facility}:{startUTC}:{endUTC} {token} NX PX 600000`. Release with a Lua compare-and-delete. Because of variable durations, also lock per unit slot (`slotunit:{facility}:{unitStartUTC}`) for each slot unit covered, acquired in ascending order to avoid deadlock. All or nothing.
- Join spot: `INCR gamespots:{game}` guarded by a Lua script comparing against available spots, with a TTL-tracked per-user reservation `gamespot:{game}:{user}`.
- Redis is the fast path and the DB constraint is the source of truth. If Redis is unavailable, holds fall back to DB-only (the constraint still prevents double booking), with an alert.

### 9.5 Queues and jobs (BullMQ on Redis)

| Job | Trigger | Notes |
|---|---|---|
| stripe-event-processor | Webhook enqueue | Retries 8 times with exponential backoff; dead-letter alert |
| hold-sweeper | Every 30 s | R-HOLD-5 |
| payment-reconciler | Every 10 min | R-PAY-4 |
| game-cutoff | Delayed job at cutoff_at | Reimbursement R-SPLIT-1, below-min R-SPLIT-5 |
| waitlist-offer | On spot free / offer expiry | R-WAIT-1 |
| approval-expiry | At pay_by | R-JOIN-2 |
| game-lifecycle | Start (in_progress), end (completed), end+15 min (rating prompt) | |
| no-show-finaliser | End + 48 h | R-NOSHOW-1, reliability recompute |
| rating-aggregator | On rating write plus nightly full recompute | 6.9.2 |
| abuse-detector | Nightly | R-RAT-5 |
| notifications | Fan-out | Push through Expo push API with receipts; SMS through Twilio; email through a transactional provider |
| erasure | Daily | R-ACC-2 |
| rebooked-slot-refund | On booking confirmed | R-CAN-7 |

Delayed jobs are re-derivable: a minute cron re-enqueues any game whose `cutoff_at` passed without processing (guards against Redis loss).

### 9.6 Notifications pipeline
Domain event (outbox table written in the same DB transaction) > outbox relay > notification job > user preferences and quiet hours > channel adapters > delivery receipt processing (Expo receipts remove DeviceNotRegistered tokens).

### 9.7 Storage
Club photos and avatars in S3-compatible storage (for example Cloudflare R2) with signed upload URLs, image resizing on upload, EXIF stripped (removes GPS metadata).

### 9.8 Search
PostGIS `ST_DWithin(games.location, ST_MakePoint(lng,lat)::geography, radius_m)` plus filters, with a GIST index. Distance is shown in miles (`ST_Distance / 1609.344`). "In the vicinity" means straight-line distance from the search origin (device GPS or postcode centroid from postcodes.io) to the venue point. Travel-time search is a later option. Recommended score = 0.35 x level_fit + 0.30 x (1 - d/radius) + 0.20 x time_score + 0.15 x social_score, where level_fit = 1 when the effective level is inside the range, otherwise 0.5 when within 0.5 of it (only shown if "Fits my level" is off), else excluded; time_score = 1 within 48 h, decaying linearly to 0 at 14 days; social_score = 0.5 x fill_ratio + 0.5 x host_reliability (0.8 if new). Ties broken by soonest.

Postcode handling: postcodes.io is free with no API key and offers lookup, autocomplete, outcode and reverse geocoding. Cache responses in Redis for 30 days. If it is down, the app falls back to "Use my location" and a cached outcode table (seeded).

### 9.9 Analytics event plan (PostHog EU or similar; pseudonymous user id; consent-gated where required)
`app_opened, signup_started, otp_sent, otp_verified, profile_completed, level_selected, venue_search, venue_viewed, slot_selected, hold_created, hold_expired, checkout_viewed, open_to_players_toggled, payment_started, payment_succeeded, payment_failed, booking_confirmed, game_published, games_browsed, game_viewed, join_clicked, join_requested, join_approved, join_paid, waitlist_joined, waitlist_offer_accepted, game_left, booking_cancelled, rating_submitted, no_show_flagged, report_submitted, account_deleted`. Each event carries club_id, game_id or booking_id, and app_version, and never phone or name.

### 9.10 Logging and monitoring
Structured JSON logs (pino) with request id and no PII (phone masked). Sentry for mobile, admin and API errors. Uptime checks on /health and /ready. Alerts: webhook backlog over 50 or older than 5 min; reconciler finds mismatches; any `failed_slot_lost`; refund API failures; Redis down; error rate over 2 percent.

### 9.11 Environments and CI/CD
- Envs: local (docker-compose: postgis, redis, stripe-cli), staging (Stripe test mode, Twilio test credentials, separate Expo channel), production. Data never copied from prod to staging.
- CI (GitHub Actions): lint, typecheck, unit tests, API integration tests against a PostGIS container, migration dry run, Playwright for admin, build.
- Mobile: EAS Build runs iOS builds in the cloud, so no Mac is required; EAS Submit sends them to App Store Connect and Play. EAS Update handles JS-only OTA fixes on channels staging and production with runtime versioning. Native changes require a store build.
- API deploy: container to a managed host in a UK or EU region, with a managed Postgres that supports PostGIS and point-in-time recovery, and managed Redis. Blue/green or rolling deploys; migrations run before the app rollout and must be backward compatible.

---

## 10. Payments and finance design

### 10.1 Stripe Connect research summary

| Topic | Finding |
|---|---|
| Account types | Standard: the club has a full Stripe dashboard and its own relationship with Stripe. Express: Stripe-hosted onboarding plus the Express dashboard; the platform controls payout schedules. Custom: the platform builds everything |
| Charge types | Direct charges: the charge is created on the connected account. Destination charges and separate charges and transfers: the charge is on the platform and funds transfer to the club |
| Who pays Stripe fees | Direct: the connected account (configurable). Destination / SCT: the platform's balance is debited for fees |
| Refunds | Direct: debited from the connected account's balance. Destination: debited from the platform balance (the platform recovers via transfer reversal) |
| Disputes | Direct: debited from the connected account. Destination / SCT: the platform is debited for the amount and the fee |
| Connect fees | Under "you handle pricing" (platform-controlled), Stripe charges GBP 2 per monthly active account and 0.25% + 10p per payout. Standard accounts where Stripe handles pricing incur no Connect fee |
| UK card pricing | 1.5% + 20p for standard UK cards; 2.5% + 20p for EU cards; 2.8% + 20p for premium UK cards and 3.15% + 20p for international cards (Stripe GB pricing page) |
| Payout timing (UK) | First payout typically 7-14 days after the first live payment; Stripe's Europe page says a "7 business days" initial delay, then a default of about 3 business days |
| Payment methods | Card, Apple Pay, Google Pay through PaymentSheet; 3DS/SCA handled by PaymentIntents |

### 10.2 Decision: Standard accounts with direct charges

Why this minimises friction and cost:
1. **WRFC already pays by card through Stripe in MyCourts** ("Your transaction will be securely processed by Stripe"). If that Stripe account belongs to the club (to verify), it can connect through OAuth in minutes with no new KYC.
2. With 0 percent commission, destination charges would make the founder pay every Stripe fee, refund and dispute out of their own pocket. Direct charges put fees, refunds and disputes on the club. That is where they sit today with any card terminal, and the club is the real merchant of record.
3. No GBP 2 per active account Connect fee under Standard with Stripe-handled pricing.
4. The club sees its money, payouts and disputes in its own full Stripe dashboard, so Rally does not need to build finance UI.

Trade-offs accepted: Rally cannot control the payout schedule. Saved cards are per club (customers live on the connected account). Branding on the statement is the club's. Refunds need the club to have a balance (usually true; if a refund fails with insufficient balance, Stripe may debit the club's bank; flagged in the club agreement).

**Fallback (Phase 2):** for clubs with no Stripe account that want a lighter dashboard, offer Express with destination charges and `on_behalf_of` (club as settlement merchant). This needs a platform fee at least equal to Stripe processing plus Connect fees, otherwise the platform loses money on every booking. This is why Express is not the launch default.

### 10.3 Money flows (worked example, WRFC visitor price assumption GBP 26 per 60 min)
1. Booker pays GBP 26.00 (direct charge on the WRFC account, `application_fee_amount` = 0). Stripe fee about GBP 0.59 (1.5% + 20p) paid by the club.
2. The game is open for 3 joiners at GBP 6.50 each. Joiner A pays GBP 6.50 (direct charge), and so does Joiner B. Each costs the club about GBP 0.30 in fees.
3. At cutoff: two refunds of GBP 6.50 each on the booker's PaymentIntent. The booker's net cost is GBP 13.00. Stripe does not return the original fee on the refunded portion (Stripe's refund documentation states that "Stripe's processing fees from the original transaction aren't returned"), so the club bears roughly GBP 0.60 extra in fees for the split. Include this in the club agreement. (Optional mitigation: a per-club setting adding a "split handling" fee of 0-30p per joiner.)
4. Club receives net GBP 39.00 minus fees, minus GBP 13.00 refunded, which is GBP 26.00 of court revenue less about GBP 1.19 in fees.

### 10.4 Split payment model decision

| Criterion | (A) Booker pays full, joiners reimburse in-app | (B) Each pays own share; court confirmed when enough pay or booker hold |
|---|---|---|
| Compatible with "game cannot exist without a confirmed booking" | Yes: confirmed at checkout | Only with a booker hold. Pure B (Playtomic open match) books the court later at player thresholds, which breaks the rule |
| Risk to booker | Pays full; recovers shares | Hold on card; charged for unpaid shares (MATCHi and Playtomic split both charge the booker for unpaid shares) |
| Partial payment | Impossible: a spot equals a payment | Debts and chasing; "joined but not paid" confusion (MATCHi complaint) |
| Refunds | Simple: joiner refunds before the cutoff, reimbursement at the cutoff | Card holds expire (MATCHi captures after 7 days for far-future bookings), adding complexity |
| No-shows | Joiner's money stays; booker unaffected | Same, plus collection risk |
| Club gets paid | Immediately, in full | Delayed or at risk |

**Decision: Model A** with automatic reimbursement at the cutoff (Sections 6.7, 10.3). It matches the founder's rule, gives the club certainty, removes debt collection, and the booker's exposure is no worse than the MATCHi and Playtomic guarantee models.

### 10.5 PaymentIntent details
- Created server-side with `stripeAccount` = the club's account, `amount`, `currency: gbp`, `automatic_payment_methods.enabled: true`, `application_fee_amount` computed from club_settings (omitted if 0), `metadata {booking_id | participant_id, club_id, purpose}`, `statement_descriptor_suffix` "RALLY" (Should; verify length limits), idempotency key as in R-PAY-3.
- Mobile: `initStripe({publishableKey, stripeAccountId})` per checkout, then PaymentSheet with Apple Pay (`merchantIdentifier`) and Google Pay. Verify that Apple Pay works for direct charges on connected accounts in the React Native SDK in staging before launch (V-PAY-3).
- Customer: an optional Customer on the connected account for saved cards (Should). MVP: no saved cards, Apple Pay and Google Pay cover speed.

### 10.6 Refunds and disputes
- Refunds are created on the connected account with `refund_application_fee: true` when a platform fee exists and the club cancelled. Joiner and booker refunds follow the rules in Section 6.
- Disputes: the club responds in its Stripe dashboard. Rally receives `charge.dispute.created`, flags the booking, and gives the club evidence (booking record, attendance) by CSV from A04 (Should).

### 10.7 Platform fee (configurable without rebuild)
`application_fee = round(amount x platform_fee_bps / 10000) + platform_fee_fixed_pence`, capped at amount minus 1p. It is set per club by a platform admin and audited. It applies to new PaymentIntents only. The player-facing breakdown shows a "Service fee" line only if the fee is passed to players (a future option: `fee_bearer = club | player`; default club, meaning it is taken from the club's proceeds and not added to the price).

### 10.8 SCA, Apple Pay, Google Pay
PaymentIntents handle SCA/3DS through PaymentSheet. Holds extend once for 3DS (R-HOLD-7). Apple Pay needs a merchant ID and certificate configured in EAS credentials. Google Pay needs `merchantCountryCode: 'GB'`.

### 10.9 VAT considerations (not verified; needs an accountant)
- Court hire VAT is the club's responsibility. Whether a members' club's sports facility hire is exempt or standard-rated depends on its status and the type of letting. Rally must display the club's prices as VAT-inclusive totals and must not compute VAT.
- Rally's own future commission is a service supplied to the club. Once Rally is VAT-registered (mandatory once taxable turnover exceeds GBP 90,000, the registration threshold given in House of Commons Library briefing SN00963), 20 percent VAT would be charged on the commission and invoiced to the club monthly. At 0 percent commission there is no VAT impact.
- The pilot club is described as a "not-for-profit community club" in a third-party article. Its VAT position is an open question.

### 10.10 What to confirm with WRFC (payments)
Whose Stripe account MyCourts uses (club's own or HBI/MyCourts'); whether the club will connect it to Rally; who at the club holds Stripe admin rights; the club's refund policy for Rally bookings (card refund versus MyCourts credit); acceptance of split fee costs; dispute handling owner; payout bank account.

---

## 11. Legal, compliance and app store checklist

| Item | Requirement | Owner and status |
|---|---|---|
| ICO registration | Data protection fee, tier 1 GBP 52 per year (reduced by GBP 5 for direct debit) for micro organisations (turnover up to GBP 632,000 or no more than 10 staff), under the Data Protection (Charges and Information) Regulations 2018 as amended from 17 February 2025. From 30 September 2026 the fee is paid to the Information Commission, which replaced the ICO under the Data (Use and Access) Act 2025 (reported by Lola Squared; confirm on gov.uk) | Founder, before launch |
| UK GDPR lawful bases | Contract (bookings), legitimate interests (safety, fraud, ratings), consent (marketing, non-essential analytics) | DPIA needed (ratings profiling, location) |
| Privacy notice | Plain English; ratings explained; retention table | Draft and legal review |
| Controller roles | Rally is controller for player accounts; club is controller for its member list and bookings data; data-sharing agreement with each club | Club agreement |
| Processors | Stripe (independent controller for payments), Twilio, hosting, Expo push, email, analytics | DPA list in the privacy notice |
| International transfers | Prefer UK or EU hosting; UK IDTA / adequacy for US processors | Check each vendor |
| Data subject rights | Access/export (in-app request, 30 days), erasure (R-ACC-2), rectification | Admin tooling |
| Children | 18+ only at launch; Terms forbid under-18 accounts; underage reports suspend | Avoids the ICO Children's Code scope for now (verify) |
| Safeguarding | Adult-only public games; reporting with a safeguarding category; club's own safeguarding policy applies on premises (WRFC has a safeguarding page; under-11s need a parent on site per the club) | Align with the club welfare officer |
| Terms of use | Marketplace terms: Rally is an agent and technology provider; the club is the supplier of court hire; cancellation policies per club; consumer rights for services (cancellation right exemption for leisure services on a specific date: verify) | Lawyer review |
| Club agreement | Fees, data sharing, refunds and disputes liability, inventory rules, SLA | Draft |
| Apple 3.1.3(e) | Physical services consumed outside the app must use non-IAP payment (Apple Pay or card) | Compliant |
| Apple 5.1.1(v) | Account creation means in-app deletion | P28 |
| Apple 4.8 | Sign in with Apple only if third-party login offered | Not required at launch |
| Apple review access | Demo account with OTP bypass number documented in review notes | Staging-like reviewer path on prod with test club |
| Google Play | Account deletion in app and through a web link; Data safety form (verify current policy) | Before submission |
| Accessibility | WCAG 2.2 AA target; Equality Act 2010 duty for service providers | Section 12 |
| Payments | PCI handled by Stripe (SAQ A-equivalent, no card data touches Rally) | |
| Cookies (admin web) | Strictly necessary only, or consent banner if analytics | |

---

## 12. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | API p95 under 300 ms for reads, under 800 ms for holds and payments (excluding Stripe latency); venue and game search p95 under 500 ms at 10k games; app cold start under 3 s on a mid-range Android |
| Availability | 99.5 percent monthly for the pilot (single region); webhook endpoint highest priority |
| Scalability | Stateless API; horizontal scale; Redis and Postgres managed |
| Security (OWASP Mobile Top 10 mapping) | M1 credential usage: no secrets in the app bundle; M2 supply chain: lockfile, Dependabot, EAS builds; M3 auth: short JWT plus rotating refresh, server-side authorisation; M4 input validation: zod on both sides; M5 insecure comms: TLS 1.2+, HSTS; M6 privacy: minimal PII, masked logs; M7 binary protections: Hermes, no debug in prod; M8 misconfiguration: env per stage; M9 insecure storage: SecureStore for tokens only; M10 crypto: platform libraries, argon2id |
| API security | OWASP API Top 10: object-level auth tests (BOLA), rate limits, mass assignment blocked by DTO whitelists |
| Abuse prevention | OTP rate limits and Twilio fraud controls (SMS pumping), device fingerprint for bans, velocity limits (R-SAF-6) |
| Backups | Managed PITR (7 days minimum) plus nightly logical dump to separate storage (30 days); restore drill before launch and quarterly |
| Accessibility | Dynamic type up to 200 percent without clipping; screen-reader labels on all controls; 44x44 pt minimum hit targets; colour contrast 4.5:1 for text (verify teal and coral pairs); no colour-only status; reduced motion respected |
| Localisation | en-GB copy, dates "Sat 14 Jun", 24-hour time, miles, GBP; i18n keys from day one |
| Offline | Section 5.0; cached reads through TanStack Query persistence; no offline mutations |
| Observability | See 9.10 |
| Privacy by design | Location used only in the foreground and never stored beyond the search query (coarse outcode kept for analytics only) |

---

## 13. Design system summary

- **Brand colours (proposed tokens; verify contrast):** primary teal 600 `#0F9D8F`, teal 700 `#0B7F74` (text on light), teal 50 `#E6F6F4`; accent coral 500 `#FF6F59`, coral 600 `#E85A45`; neutrals slate 900 `#1E293B` to slate 50 `#F8FAFC`; success `#16A34A`, warning `#D97706`, danger `#DC2626`. Coral is never used for body text on white below 18 pt.
- **Typography:** Barlow Condensed SemiBold for display and numbers (prices, times, levels); Barlow Regular, Medium and SemiBold for body and UI. Scale: 32/28/22/18/16/14/12. Loaded with expo-font; system fallback.
- **Claymorphism shape language:** large radii (cards 24, buttons 16, chips 999), soft double shadows (outer drop plus inner highlight), pastel fills on teal and coral tints, a slight 1 px top highlight. Keep depth to two layers so it stays clean and premium rather than toy-like.
- **Cross-platform shadows:** iOS uses `shadowColor`, `shadowOffset {0,8}`, `shadowOpacity 0.12`, `shadowRadius 16`, plus a second wrapper view for the inner highlight. Android `elevation` gives a grey, directional shadow and ignores colour on older versions. Use `elevation: 6` with a 1 px lighter top border to imitate the clay highlight. On React Native versions that support the `boxShadow` style prop (New Architecture), use one token-driven boxShadow on both platforms (verify on the Expo SDK version in use; V-UI-2). Encapsulate everything in a `<ClaySurface level={1|2|3}>` component so screens never set shadows directly.
- **Components:** Button (primary teal, secondary outline, destructive), Chip, SegmentedControl, LevelPill ("Lvl 4-6"), ReliabilityBadge, PriceTag, SlotCell (available, selected, unavailable, member-only), GameCard, VenueCard, BottomSheet, Toast, Banner (offline, info, error), Skeletons, EmptyState, CountdownBar (hold timer), Avatar with initials.
- **Motion:** 200-250 ms ease-out; success confetti only on booking confirmation, disabled under reduced motion.
- **Admin dashboard:** the same tokens through Tailwind config; flat surfaces with light shadows (claymorphism reserved for the consumer app).

---

## 14. Testing and QA strategy

### 14.1 Layers
- Unit (packages/shared): pricing, policy refund calculator, share rounding, rating aggregation, reliability, DST slot generation (fixtures for 28 Mar 2027 and 31 Oct 2027).
- Integration (API with real Postgres and Redis): state machines, constraints, RBAC and tenancy (BOLA tests on every club endpoint), webhook idempotency.
- Contract: zod schemas shared; mobile mocks generated from them.
- E2E mobile: Maestro flows on iOS simulator and Android emulator for UF1-UF9.
- Admin E2E: Playwright.

### 14.2 Concurrency and load tests (k6)
| Test | Pass criterion |
|---|---|
| 200 virtual users hold the same court and time at once | Exactly 1 hold; 199 SLOT_TAKEN; no 5xx |
| 50 users join the last spot of a game | Exactly 1 confirmed; others GAME_FULL or refunded automatically if their payment raced |
| Webhook storm: 1,000 duplicate events | Each processed once |
| Release-time rush: 300 users at 11:00 on the furthest day | p95 under 800 ms; rules (first-hour limit) enforced |
| Redis killed during holds | No double booking; alert fires |

### 14.3 Stripe test scenarios (test mode)
4242 4242 4242 4242 success; 4000 0025 0000 3155 3DS required; 4000 0000 0000 0002 declined; 4000 0000 0000 9995 insufficient funds; 3DS abandoned; webhook delayed past hold expiry (R-HOLD-6) with the slot free and the slot taken; duplicate webhook; out-of-order failed-after-succeeded; refund on the connected account with insufficient balance; dispute created (test card for disputes); account.updated with charges_enabled=false, so bookings are paused; Apple Pay sandbox; Google Pay test.

### 14.4 Rating abuse scenarios
Two friends rate each other 7 repeatedly (detector flags; weight 0). A new account rates harshly (trust 0.5; outlier factor). A revenge rating after a report (held). A ratee with 2 raters (no community level shown). A no-show tries to rate (rejected). Rating after 7 days (rejected). Edit after 3 h (rejected).

### 14.5 Device matrix
iPhone SE (2nd or 3rd gen, small screen), iPhone 13/14, iPhone 15/16 Pro (Dynamic Island), iPad (compatibility mode check), Samsung Galaxy A-series mid-range (Android 13/14), Google Pixel 7/8 (Android 14/15), one low-end Android 11 device with 3 GB RAM. Accessibility passes: VoiceOver, TalkBack, 200 percent font.

### 14.6 UAT with real club members
- 2 rounds with 10-15 WRFC members and 5 non-members (recruited through the club newsletter, which goes out via MyCourts).
- Scripted tasks: book, open to players, join, leave, cancel, rate, front desk block and refund.
- Measures: task success, time on task, SUS score of at least 75, every defect triaged within 24 h.
- A one-week "shadow" period on staging with real club staff using A03 alongside MyCourts.

---

## 15. Delivery plan

### 15.1 Vertical slices (top-down build order; durations are solo-founder estimates)

| Slice | Scope | Exit criteria | Estimate |
|---|---|---|---|
| S0 Foundations | Monorepo, CI, envs, shared tokens, DB with PostGIS and btree_gist, auth OTP plus JWT, P01-P06 | Sign up on device via EAS build | 2 weeks |
| S1 Club config and availability | Admin A01, A06-A10 (manual pilot onboarding), slot engine with DST, P07-P09 read-only | WRFC courts and prices visible in the app | 2.5 weeks |
| S2 Book and pay | Holds, Stripe Connect Standard onboarding, PaymentIntent, webhooks, reconciliation, P10-P12, P17-P18, P20, A03-A05 | k6 hold test passes; Stripe scenarios 14.3 pass | 3 weeks |
| S3 Open to players | Games, browse/filter/search, join instant and approval, waitlist, reimbursement at the cutoff, leave, P13-P16, P19, P21 | Full UF3-UF7 in staging with Stripe test mode | 3 weeks |
| S4 Trust | Ratings, no-shows, reliability, reports, blocks, bans, A16 moderation, P22-P29 | Abuse scenarios pass | 2 weeks |
| S5 Pilot hardening | Membership link and import (P30, A11), notifications SMS fallback, account deletion, legal pages, analytics, Sentry, accessibility pass | Store submissions approved | 2 weeks |
| S6 Pilot | UAT rounds, carve-out go-live, 8-week pilot | Metrics in 1.4 | 8 weeks |
| Phase 2 | Events, self-serve club onboarding, Express accounts, message board upgrade, friends | | after pilot |

Total build before pilot: about 14.5 weeks of focused work (estimate; add 30 percent contingency).

### 15.2 Milestones
M1 internal alpha (end S2): founder can book and pay in test mode. M2 closed beta (end S4): 10 club members on TestFlight and Play internal testing. M3 store approval (end S5). M4 pilot live. M5 pilot review and go/no-go for a second club.

### 15.3 Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| WRFC Stripe account belongs to MyCourts, not the club | Medium | High | Club creates a Standard account; budget 1-2 weeks of KYC; first payout delay of 7-14 days |
| Double booking between MyCourts and Rally | Medium | High | Carve-out inventory blocked in MyCourts as recurring bookings; daily reconciliation by staff in week 1 |
| Club refuses visitor advance booking | High | Medium | Open games run on member bookings; non-members join as guests (guest fee); same-day visitor booking |
| Low liquidity (few games) | High | High | Seed games with club ambassadors; club-run "Rally nights" as open games; focus on 1 club and 1 postcode area |
| App Store rejection | Medium | Medium | Deletion, demo account, physical-service payments; follow 11 |
| SMS pumping fraud costs | Medium | Medium | Rate limits, Twilio fraud guard, UK-only numbers |
| Solo founder bandwidth and support load | High | High | Automatic refunds; help tickets with templates; narrow scope |
| Rating disputes and toxicity | Medium | Medium | Anonymity, thresholds, moderation SLA |
| Stripe fee cost on refunds borne by club | Medium | Low | Disclose in the agreement; optional handling fee setting |
| Legal uncertainty (VAT, consumer cancellation rights) | Medium | Medium | Accountant and solicitor review before charging commission |

### 15.4 Pilot parallel-run design (no double booking without integration)
1. The club agrees a **platform allocation**: for example courts 6 and 7 on weekday evenings 19:00-22:00 and weekend afternoons (to be agreed).
2. Club staff create **recurring blocks in MyCourts** for exactly those court-hours, labelled "Rally".
3. Rally sets `platform_inventory_only = true` and loads `platform_allocations` with the same court-hours.
4. Any court-hour Rally does not sell by T minus 24 h can be **released back** to MyCourts: Rally creates a court_block "external_system" covering that unsold time, then staff remove the MyCourts block. This is a manual step with a daily checklist in week 1-2, automated reminder after that.
5. Rally's A03 day sheet shows MyCourts-held time as blocked, so the desk has one view.
6. Exit path: when the club is confident, Rally becomes the system of record. Members are imported (A11 CSV). Ask whether MyCourts can export members and future bookings (unknown).

### 15.5 Pilot launch checklist
Information Commission (formerly ICO) data protection fee paid; privacy notice and terms live; club agreement signed; Stripe account connected with `charges_enabled` and `payouts_enabled`; live-mode test booking made and refunded; courts, prices, rules and policy reviewed and signed off by the club manager; MyCourts blocks created; staff trained (30 min) with a printed one-pager; support inbox and on-call phone; Sentry alerts routed; backups and restore drill done; store listings live; launch email through the club newsletter; seed games scheduled; analytics dashboards ready.

### 15.6 Adoption metrics (weekly)
Activation (signup to first booking or join within 14 days); bookings per week; percent of bookings opened; joins per open game; fill rate; time to fill; repeat players (2 or more games in 30 days); no-show rate; refund ticket count; club staff minutes; utilisation of the carve-out.

---

## 16. Ambiguities, assumptions and open questions

### 16.1 Questions for the pilot club (WRFC)

| # | Question | Why it matters | Research basis |
|---|---|---|---|
| Q1 | Will the club allow non-members to book in advance through Rally, or only on the day? | Membership page: non-members "On the day only for courts not already reserved by members" | Booking window rules |
| Q2 | Exact prices: members GBP 10/hour (badminton page) vs Pay and Play GBP 26 per 60 min for 2 persons plus GBP 10 per extra guest vs guest fees GBP 9 off-peak / GBP 12 peak (booking rules). Which apply to Rally bookings? | Sources conflict | Pricing rules |
| Q3 | Cancellation: members get a refund as credit if cancelled more than 48 h ahead; Pay and Play is non-refundable. What applies on Rally, and will refunds go to card? | Policy and refunds | |
| Q4 | Can non-members join a member's open game, and at what guest fee? Does "member must be present" cover open games? | Guest fees | |
| Q5 | Court list: 7 courts, numbering, any courts unsuitable or reserved (sessions, academy) | Facilities | |
| Q6 | Slot length: 60 min only? Start alignment on the hour? | Templates | Booking sheet shows hourly starts |
| Q7 | Membership tiers (full, off-peak, junior, corporate off-peak, over-70s off-peak, trial) and their court access rules | Rules engine | |
| Q8 | Can MyCourts export members (CSV) and future bookings? Is there any API or iCal? | Migration | |
| Q9 | Whose Stripe account does MyCourts use? Will the club connect a Standard account to Rally? Who has admin access? | Payments | |
| Q10 | Which court-hours can be allocated to Rally for the pilot? | Carve-out | |
| Q11 | Grade mapping (C, C+, B, B+, A) to the Rally 1-7 scale: will the head coach validate it? | Level descriptors | |
| Q12 | Shuttles: provided for court bookings or only sessions? Racquet hire price? | Venue detail | Club says it "provides shuttles and hire racquets" |
| Q13 | Safeguarding officer contact; any rule on adults-only open play | Safety | |
| Q14 | VAT treatment of court hire | Price display | |
| Q15 | Who handles disputes and chargebacks at the club? | Finance | |

### 16.2 Consistency self-check (founder decisions vs best practice)

| # | Founder decision | Conflict or nuance | Resolution in this document |
|---|---|---|---|
| C1 | "Sign in with Apple requirement" | Only required if a third-party or social login is offered (Apple 4.8); phone OTP alone does not trigger it | Not built at launch; mandatory if Google login is added |
| C2 | Slot locked in Redis, confirmed after the webhook | Redis alone can lose locks; holds can expire before slow webhooks | Redis plus DB exclusion constraint; R-HOLD-6 late-payment handling |
| C3 | SLOTS entity | Materialised slots are fragile with DST and rule changes | Replaced with slot_templates plus computed availability |
| C4 | VENUES as the club entity | Multi-club tenancy needs a tenant above sites | CLUBS (tenant) plus VENUES (sites) |
| C5 | "Host a game" screen with venue later | Violates the game-requires-booking rule | Removed; fields moved to checkout and P19 |
| C6 | "Any user can book any club" | WRFC rules restrict non-members to same day | Per-club rules engine; pilot allocation; Q1 |
| C7 | Stripe Connect with 0 percent commission | Destination charges would make the platform pay all fees | Standard plus direct charges |
| C8 | Events in the 14 MVP screens | Scope risk for a solo founder | Phase 2 behind a feature flag |
| C9 | Expo managed workflow | Stripe, maps and SMS autofill need native modules | Expo dev client and config plugins (still managed and EAS compatible); verify each library's Expo support |
| C10 | Monorepo without an admin app | Club dashboard needed | apps/admin added |
| C11 | booking_payment_splits planned | Kept, with reimbursement semantics | Section 7.4 |
| C12 | Under-18s at the pilot club (strong junior section) | Public matchmaking with minors is a safeguarding risk | 18+ only at launch; juniors use club sessions; Phase 3 parent-linked accounts |

### 16.3 Assumptions (all need validation)
A1 Level scale and grade mapping (6.9.1). A2 Pilot targets (1.4). A3 Retention periods (7.5). A4 Stripe refund fee behaviour on direct charges (10.3) is now confirmed by Stripe's refund documentation (original processing fees are not returned); still record it in test mode (V-PAY-2). A5 Build estimates (15.1). A6 Color hex values. A7 DST transition dates for test fixtures (last Sunday of March and October). A8 Hosting choice and costs not researched. A9 WRFC described as not-for-profit (third-party source). A10 Google Play deletion policy specifics not re-verified in this research.

### 16.4 Verification checklist (must pass before pilot)
- V-PAY-1 Direct charge on a Standard connected account in test mode, including application_fee_amount = 0 omitted correctly.
- V-PAY-2 Refund on the connected account, with fee behaviour recorded.
- V-PAY-3 Apple Pay and Google Pay via PaymentSheet with `stripeAccountId` (direct charges).
- V-PAY-4 Late webhook (R-HOLD-6) both branches.
- V-PAY-5 Live-mode GBP 1 booking end-to-end and refund on the pilot account.
- V-DB-1 Exclusion constraint rejects overlap under k6 load.
- V-DB-2 DST fixture tests pass.
- V-RULE-1 Every WRFC rule in Q1-Q7 encoded and signed off by the club manager on a printed price and rule calendar.
- V-UI-1 Contrast audit of teal and coral pairs.
- V-UI-2 Shadow rendering on Android 11 and 14 and iOS.
- V-STORE-1 Apple review notes with demo login; deletion flow visible.
- V-LEGAL-1 Information Commission (formerly ICO) registration number in the privacy notice.
- V-OPS-1 Backup restore drill.
- V-UAT-1 Both UAT rounds complete with SUS of at least 75.
This document has been checked for internal consistency, but it is not guaranteed bug-free. Treat every rule as a test case, and expect UAT to surface changes.

### 16.5 Glossary
- **Booking:** a paid reservation of one court for a time range.
- **Game:** a booking opened to other players; exactly one per booking at most.
- **Booker / host:** the user who paid for the booking; participant 1.
- **Joiner:** a user who paid a share to play in a game.
- **Hold:** a temporary reservation (10 min) during checkout.
- **Drop-out cutoff:** the time before start after which leaving gives no refund and reimbursement to the booker runs.
- **Effective level:** the community level if 3 or more raters, else the self level.
- **Reliability:** percentage of committed games attended without late drops or no-shows (last 20).
- **Platform allocation:** court-hours the club lets Rally sell during the parallel run.
- **Direct charge:** a Stripe payment created on the club's connected account.
- **Connected account:** the club's Stripe account linked to Rally.
- **Guest fee:** club charge for a non-member playing.

---

## 17. Research traceability (decision to evidence)

| Decision | Evidence used |
|---|---|
| Direct charges on Standard accounts | Stripe Connect docs on charge types, fees, refunds and disputes; Stripe UK Connect pricing (GBP 2 per active account and 0.25% + 10p per payout only when the platform handles pricing); MyCourts WRFC booking rules stating Stripe processes member credit purchases |
| Payout expectations | Stripe support: first payout 7-14 days; Europe default speeds |
| UK card fees | Stripe UK pricing page (1.5% + 20p standard UK cards) |
| Split model A | Playtomic help centre (open match pays per spot, court booked at thresholds; split payment charges the organiser's card on file for unpaid shares within 2 h after the match); MATCHi split payment Q and A (reserves the full price on the booker's card; unpaid co-player shares charged to the booker; captures after 7 days for far-future bookings); Bookteq PaySplit (venue receives full payment before the booking); MATCHi App Store review on joined-but-unpaid slots |
| Peer rating design | Playo User Rating Graph guide (5 categories, latest rating per rater, 90 percent weight to last 25 games and self rating, 7-day window, 3-hour edit, anonymity, majority-confirmed no-shows within 48 h) |
| Not adopting Elo at launch | Playtomic level explainers (0-7, reliability, questionnaire start); Padeli's Playtomic guide (swings of 0.5 to 1.0 are normal in the first 15 to 20 rated matches); Trustpilot complaint about a level drop from 2.0 to 0.9 |
| Host-set drop-out cutoff | Playo Google Play review asking for host-set cutoffs; Playo help: leave Pay and Join games up to 2 h before |
| Level check before payment | Playtomic App Store review |
| Refund automation priority | Playtomic Trustpilot, MATCHi App Store, Playfinder AppBrain, Better Trustpilot, Playo App Store reviews |
| Overlap prevention | PostgreSQL exclusion constraint guides (tstzrange, btree_gist, half-open ranges, partial WHERE for active statuses) |
| UK postcode search | postcodes.io documentation (free, no key, lookup, reverse geocode, outcodes) |
| Pilot rules and prices | WRFC booking rules on MyCourts (14 days from 11 am, 2 advance bookings per day, first-hour rule, peak definitions, guest fees, 48 h credit refund, re-booked slot refund, credit transfer for cost sharing); WRFC badminton page (7 courts, GBP 10 per hour member court fee, visitor fees, shuttles provided, juniors, under-11 parent rule); WRFC membership page (non-members on the day only); WRFC Pay and Play terms (GBP 26 per 60 min for 2 persons, GBP 10 per extra guest, non-refundable) |
| 18+ only | Playfinder Google Play listing (bookers must be 18 or over); WRFC junior safeguarding practices |
| App store rules | Apple App Review Guidelines 3.1.3(e), 4.8, 5.1.1(v) |
| ICO fee | ICO registration FAQ (tier 1 GBP 52); Data Protection (Charges and Information) Regulations 2018 as amended; Lola Squared summary of the move to the Information Commission (30 September 2026) |
| Playo feature set | Playo App Store listing, Playo Karma guide, Playo Zendesk join flow, Playo rescheduling and cancellation guide |
| Club software weaknesses | ClubSpark Capterra and App Store reviews, LTA Trustpilot |

## Sources

1. [Membership - Wimbledon Racquets and Fitness Club](https://wimbledonclub.co.uk/membership/)
2. [Wimbledon Racquets and Fitness Club, court booking rules](https://wrfc.mycourts.co.uk/booking_rules.asp)
3. [Badminton Courts & Coaching in Wimbledon - Wimbledon Racquets and Fitness Club](https://wimbledonclub.co.uk/badminton/)
4. [playtomic.io Reviews](https://ie.trustpilot.com/review/www.playtomic.io)
5. [Playtomic - Padel & pickleball - Sports App](https://mwm.ai/apps/playtomic-padel-pickleball/1242321076)
6. [Playo - Sports Community App App - App Store](https://apps.apple.com/us/app/playo-sports-community-app/id1018786950)
7. [Playo: Sports Community App - Apps on Google Play](https://play.google.com/store/apps/details?id=com.techmash.playo&hl=en)
8. [Playo: Sports Community App - Apps on Google Play](https://play.google.com/store/apps/details?id=com.techmash.playo&hl=en_US)
9. [playtomic.io Reviews](https://uk.trustpilot.com/review/www.playtomic.io)
10. [MATCHi - Ratings & Reviews - App Store - Apple](https://apps.apple.com/gb/app/matchi/id720782039?see-all=reviews&platform=iphone)
11. [playtomic.io Reviews](https://nz.trustpilot.com/review/www.playtomic.io)
12. [Playtomic - Play padel - Ratings & Reviews - App Store - Apple](https://apps.apple.com/ae/app/playtomic-play-padel/id1242321076?see-all=reviews&platform=iphone)
13. [LTA Reviews](https://www.trustpilot.com/review/lta.org.uk?page=5)
14. [Clubspark Booker App - App Store](https://apps.apple.com/gb/app/clubspark-booker/id1028325841)
15. [Playfinder (formerly MyLocalPitch) - Free APK Download for Android](https://www.appbrain.com/app/playfinder-formerly-mylocalpitch/com.mylocalpitch)
16. [Better - Score Leisure Centre Reviews](https://www.trustpilot.com/review/www.better.org.uk/location/score-leisure-centre)
17. [LTA Reviews](https://www.trustpilot.com/review/lta.org.uk?page=2)
18. [MATCHi - Sports App](https://mwm.ai/apps/matchi/720782039)
19. [Clubspark Booker - Ratings & Reviews - App Store - Apple](https://apps.apple.com/gb/app/clubspark-booker/id1028325841?see-all=reviews&platform=iphone)
20. [App Playtomic Reviews](https://uk.trustpilot.com/review/app.playtomic.com)
21. [Playtomic - Padel & pickleball - Ratings & Reviews - App Store](https://apps.apple.com/us/app/playtomic/id1242321076?see-all=reviews)
22. [Playo - Sports Community App - App Store - Apple](https://apps.apple.com/qa/app/playo-sports-community-app/id1018786950)
23. [Pay & Play Booking System](https://wrfc.mycourts.co.uk/payplay_terms.asp)
24. [MATCHi - App Store - Apple](https://apps.apple.com/gb/app/matchi/id720782039)
25. [Playo Reviews - Read Customer Reviews of Playo.com.au](https://playo.tenereteam.com/)
26. [How to configure "Open Matches" at your Club](https://helpmanager.playtomic.com/hc/en-gb/articles/20535035123473-How-to-configure-Open-Matches-at-your-Club)
27. [Card on File (CoF): your guarantee for split payment bookings](https://helpmanager.playtomic.com/hc/en-gb/articles/46647891110673-Card-on-File-CoF-your-guarantee-for-split-payment-bookings)
28. [Split Payment Q&A](https://matchiplayers.zendesk.com/hc/en-gb/articles/14685446085661-Split-Payment-Q-A)
29. [What is Playo User Rating Graph? Ratings, Skill Levels, and Badges](https://blog.playo.co/playo-user-rating-graph/)
30. [Playtomic Reliability Score: What It Is, How to Raise It](https://getrivals.app/articles/padel-ratings/ratings-reliability-score)
31. [What is Playtomic, and how does it work — Padel Underground](https://padelunderground.co.uk/culture/playtomic-explained/)
32. [Better - Bedford International Athletic Stadium Reviews](https://www.trustpilot.com/review/www.better.org.uk/location/bedford-international-athletic-stadium)
33. [I am not able to cancel my booking 1-2 hours prior to a slot. : Playo Customer Support](https://playo.freshdesk.com/support/solutions/articles/1070000107645-i-am-not-able-to-cancel-my-booking-1-2-hours-prior-to-a-slot-)
34. [Terms and Conditions](https://www.playfinder.com/terms)
35. [How to Join an activity? - Playo - Zendesk](https://playo.zendesk.com/hc/en-us/articles/360018835974-How-to-Join-an-activity)
36. [Playo - Sports Community App - रेटिंग और समीक्षाएँ - App Store](https://apps.apple.com/in/app/playo-sports-community-app/id1018786950?l=hi&see-all=reviews&platform=watch)
37. [By when can I leave the activity? - Playo - Zendesk](https://playo.zendesk.com/hc/en-us/articles/900002900943-By-when-can-I-leave-the-activity)
38. [How does Hosting a match work? : Playo Customer Support](https://playo.freshdesk.com/support/solutions/articles/1070000107582-how-does-hosting-a-match-work-)
39. [What Is Karma in the Playo App? How to Earn and Use It](https://blog.playo.co/5-ways-to-earn-karma-on-the-playo-app/)
40. [How to Use Playo App: Book Sports Venues, Join Games, Find Players and Trainers](https://blog.playo.co/playo-a-complete-guide-into-how-to-use-it-2020/)
41. [Playo Rescheduling & Cancellations](https://blog.playo.co/playo-rescheduling-and-cancellations/)
42. [How to cancel an Open Match](https://helpmanager.playtomic.com/hc/en-gb/articles/20535128515601-How-to-cancel-an-Open-Match)
43. [Legal Conditions](https://playtomic.com/legal-conditions)
44. [Playfinder: Pricing, Free Demo & Features](https://softwarefinder.com/facility-management-software/playfinder)
45. [Introducing: PaySplit from Bookteq - Bookteq](https://www.bookteq.com/introducing-payment-splitting-from-bookteq/)
46. [Download the Playfinder App](https://www.playfinder.com/app)
47. [Playfinder](https://play.google.com/store/apps/details?id=com.mylocalpitch&hl=en_GB)
48. [ClubSpark Software Pricing, Alternatives & More 2026](https://www.capterra.com/p/184024/ClubSpark/)
49. [ClubSpark Pricing, Cost & Reviews - Capterra UK 2026](https://www.capterra.co.uk/software/184024/clubspark)
50. [MYCOURTS court booking system and club management for tennis, padel, squash and badminton](https://www.mycourts.co.uk/)
51. [Preventing double-bookings with PostgreSQL exclusion constraints - DEV Community](https://dev.to/ripazocom/preventing-double-bookings-with-postgresql-exclusion-constraints-5efn)
52. [PostgreSQL Range Types and Exclusion Constraints: Prevent Double-Booking at the Database Level](https://www.jusdb.com/blog/postgresql-range-types-exclusion-constraints)
53. [Prevent Double Booking: System Design That Holds (2026) - DEV Community](https://dev.to/stangineer/prevent-double-booking-system-design-that-holds-2026-o2i)
54. [Postgres Won't Let Me Double-Book a Parking Slot: Exclusion Constraints in Practice - DEV Community](https://dev.to/rakno/postgres-wont-let-me-double-book-a-parking-slot-exclusion-constraints-in-practice-4aa5)
