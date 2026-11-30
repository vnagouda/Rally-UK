/**
 * Tier 4: Real-World Scenarios — Scenario 4: Player Match Lifecycle, Reliability Gating & Bayesian Rating Update
 * Scenario ID: TC-T4-E2E-04
 * Spec Rules: Spec §6.9.2 (R-RAT-1..5), Spec §6.10 (R-REL-1..4)
 */

import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateReliability,
  updateBayesianRating,
  assertTransition,
} from "../harness/domain-engine.ts";
import { FIXTURES } from "../harness/fixtures.ts";

describe("Tier 4: Scenario 4 — Reliability Gating & Bayesian Skill Rating Update (TC-T4-E2E-04)", () => {
  const aliceFixture = FIXTURES.testUsers.alice;

  it("Evaluates reliability restriction gate, simulates match, and applies Bayesian shrinkage from peer ratings", () => {
    // 1. Initial Reliability Evaluation
    const relResult = calculateReliability(aliceFixture.history);
    assert.equal(relResult.reliabilityPct, 65.0, "Attendance percentage must be exactly 65.0%");
    assert.equal(relResult.status, "REQUEST_ONLY", "Reliability < 70% restricts player to REQUEST_ONLY mode");
    assert.equal(relResult.canInstantJoin, false, "Instant join must be disabled");

    // 2. Match Request & Confirmation State Transitions
    // Alice requests to join -> Host approves -> Alice pays -> Match completed
    assert.doesNotThrow(() => assertTransition("participant_status", "requested", "approved_awaiting_payment"));
    assert.doesNotThrow(() => assertTransition("participant_status", "approved_awaiting_payment", "pending_payment"));
    assert.doesNotThrow(() => assertTransition("participant_status", "pending_payment", "confirmed"));
    assert.doesNotThrow(() => assertTransition("game_status", "open", "in_progress"));
    assert.doesNotThrow(() => assertTransition("game_status", "in_progress", "completed"));
    assert.doesNotThrow(() => assertTransition("participant_status", "confirmed", "attended"));

    // 3. Peer Ratings Submission
    // 3 distinct attendees submit ratings: 4, 5, 4
    const peerRatings = [
      { rating: 4, ageDays: 1, raterGamesPlayed: 10, raterAccountAgeDays: 60 },
      { rating: 5, ageDays: 1, raterGamesPlayed: 15, raterAccountAgeDays: 90 },
      { rating: 4, ageDays: 2, raterGamesPlayed: 8, raterAccountAgeDays: 45 },
    ];

    // 4. Bayesian Skill Shrinkage Calculation
    // k = 2, S = 3.0
    // Numerator: 2(3.0) + (1.0*4 + 1.0*5 + 1.0*4) = 6.0 + 13.0 = 19.0
    // Denominator: 2 + (1.0 + 1.0 + 1.0) = 5.0
    // Community Level: 19.0 / 5.0 = 3.80
    const ratingResult = updateBayesianRating(aliceFixture.selfLevel, peerRatings);

    assert.equal(ratingResult.communityLevel, 3.8, "Community level must equal 3.80");
    assert.equal(ratingResult.raterCount, 3, "Distinct active raters must equal 3");
    assert.equal(ratingResult.isEstablished, true, "Community level activates at >= 3 raters");

    // Effective Level: rounds to nearest 0.5 -> 4.0
    assert.equal(ratingResult.effectiveLevel, 4.0, "Effective level 3.8 rounds to nearest 0.5 (4.0)");
  });
});
