# 0013 — Configurable Player Count Stepper for Sessions
- Status: Accepted
- Date: 2026-11-17
- Spec refs: §5.1 P10, §5.1 P19, §6.6, R-GAME-1..4

## Context
Spec v1.0 §5.1 P10 and P19 originally modelled doubles sessions with capacity rigidly fixed to 4 players (1 host + up to 3 joiners). In practice, badminton court bookings and social club sessions frequently accommodate between 2 and 8 players on a court session (e.g. 2 players practicing singles on a booked court, 4 players standard doubles, or 5 to 8 players running a rotating half-court / King of the Court practice mixer).

The fixed 4-player chip selector in mobile prevented hosts from opening games for larger or smaller social groups and prevented dynamic pro-rata cost splitting across custom group sizes.

## Decision
1. **Configurable Capacity Range [2..8]**:
   - For doubles sessions, total player capacity is configurable between **2 and 8 players** (defaulting to 4 players).
   - The number of joiners wanted (`playersWanted`) spans **1 to 7** (`totalPlayers - 1`), with default 3.
   - Minimum players to play (`minPlayersToPlay`) spans **2 to 8** (defaulting to total capacity).
   - Singles sessions remain fixed at 2 players (1 host + 1 joiner).

2. **Mobile UI Stepper Component**:
   - Provide a dedicated, accessible `PlayerCountStepper` component featuring decrement (`−`) and increment (`+`) buttons bounded strictly between 2 and 8.
   - The decrement button is disabled at 2 players; the increment button is disabled at 8 players.
   - Display dynamic per-player cost estimation helper text: `£(courtFee / totalPlayers) each`.
   - Built exclusively with pure React Native components (`View`, `Text`, `Pressable`) and built-in `Animated`, without `react-native-reanimated` or Tailwind animation classes, ensuring full compatibility with Expo Go SDK 54 on Android.

3. **Contracts & Validation**:
   - `HoldGameConfigSchema`, `CreateGameSchema`, and `UpdateGameSchema` in `packages/shared` expand `playersWanted` to `z.number().int().min(1).max(7)` and `minPlayersToPlay` to `z.number().int().min(2).max(8)`.
   - Zod refinements validate `playersWanted <= (format === 'singles' ? 1 : 7)`.
   - Matchmaking service and API mock handlers clamp joiners to 7 for doubles.

## Consequences
- Hosts can create flexible doubles games and social training sessions for 2 to 8 players.
- Pro-rata cost split (Split Model A) scales dynamically across the configured player count.
- Backwards compatible with existing 4-player doubles games (default remains 4 players, 3 joiners).
