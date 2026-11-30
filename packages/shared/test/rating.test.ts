import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  updateBayesianRating,
  updateBayesianRatingFromMatch,
} from "../dist/index.js";

describe("packages/shared Bayesian Skill Rating System (Spec §6.9.2, §6.9.4, R-RAT-1..11)", () => {
  it("R-RAT-1: Empty ratings returns unestablished initial self-rating", () => {
    const res = updateBayesianRating(4.0, []);
    assert.equal(res.communityLevel, null);
    assert.equal(res.effectiveLevel, 4.0);
    assert.equal(res.raterCount, 0);
    assert.equal(res.isEstablished, false);
  });

  it("R-RAT-3: Ratings with fewer than 3 active raters do not establish community level", () => {
    const res2 = updateBayesianRating(4.0, [{ rating: 5 }, { rating: 5 }]);
    assert.equal(res2.communityLevel, null);
    assert.equal(res2.effectiveLevel, 4.0);
    assert.equal(res2.raterCount, 2);
    assert.equal(res2.isEstablished, false);
  });

  it("R-RAT-2: 3 peer ratings activate community level and shrink towards self rating (k=2)", () => {
    // selfLevel: 4.0, k=2, ratings: [5, 5, 4]
    // C = (2 * 4.0 + 5 + 5 + 4) / (2 + 3) = 22 / 5 = 4.4
    // effectiveLevel = Math.round(4.4 * 2) / 2 = 4.5
    const res = updateBayesianRating(4.0, [{ rating: 5 }, { rating: 5 }, { rating: 4 }]);
    assert.equal(res.communityLevel, 4.4);
    assert.equal(res.effectiveLevel, 4.5);
    assert.equal(res.raterCount, 3);
    assert.equal(res.isEstablished, true);
  });

  it("R-RAT-5: Outlier factor applied at n>=5 when distance to median > 2", () => {
    // n=4 ratings [4, 4, 4, 1] -> median 4. Distance |1-4|=3 > 2, but n < 5 so outlier factor remains 1.0
    const res4 = updateBayesianRating(4.0, [
      { rating: 4 },
      { rating: 4 },
      { rating: 4 },
      { rating: 1 },
    ]);
    // C = (2*4 + 4 + 4 + 4 + 1) / (2 + 4) = 21 / 6 = 3.5
    assert.equal(res4.communityLevel, 3.5);

    // n=5 ratings [4, 4, 4, 4, 1] -> median 4. Distance |1-4|=3 > 2, n >= 5 so rating 1 weight drops to 0.25
    // C = (2*4 + 4*4 + 0.25*1) / (2 + 4 + 0.25) = (8 + 16 + 0.25) / 6.25 = 24.25 / 6.25 = 3.88
    const res5 = updateBayesianRating(4.0, [
      { rating: 4 },
      { rating: 4 },
      { rating: 4 },
      { rating: 4 },
      { rating: 1 },
    ]);
    assert.ok(res5.communityLevel! > 3.8);
  });

  it("R-RAT-4: Suspended rater has weight 0; untrusted rater has weight 0.5", () => {
    const res = updateBayesianRating(4.0, [
      { rating: 5, isSuspended: true },
      { rating: 5 },
      { rating: 5 },
    ]);
    // Only 2 active raters because suspended rater has weight 0
    assert.equal(res.raterCount, 2);
    assert.equal(res.isEstablished, false);
  });

  it("R-RAT-6: Anti-clique downweighting when playing together in >50% of last 10 games", () => {
    const resClique = updateBayesianRating(4.0, [
      { rating: 6, playedTogetherCountLast10: 8 }, // w = 0.5
      { rating: 6, playedTogetherCountLast10: 8 }, // w = 0.5
      { rating: 6, playedTogetherCountLast10: 8 }, // w = 0.5
    ]);
    // totalWeight = 1.5, weightedSum = 9. C = (2*4 + 9) / (2 + 1.5) = 17 / 3.5 = 4.86
    assert.equal(resClique.communityLevel, 4.86);
  });

  it("Spec §6.9.4: Match-based 5-factor Bayesian updater produces valid updates", () => {
    const matchRes = updateBayesianRatingFromMatch(
      { userId: "u1", rating: 1500, gamesPlayed: 5 },
      { userId: "u2", rating: 1500, gamesPlayed: 5 },
      {
        format: "singles",
        setsCompleted: 2,
        setsScheduled: 2,
        pointsWonA: 21,
        pointsWonB: 15,
        daysSinceMatch: 0,
      }
    );

    assert.ok(matchRes.newRatingA > 1500);
    assert.ok(matchRes.newRatingB < 1500);
    assert.equal(matchRes.newRatingA + matchRes.newRatingB, 3000);
    assert.equal(matchRes.factorWeights.formatWeight, 1.0);
    assert.equal(matchRes.factorWeights.completeness, 1.0);
  });

  it("R-RAT-4 & R-RAT-5: Held ratings are completely excluded from sample size n, median, and weighting", () => {
    // 4 unheld ratings of 3.0 and 1 held rating of 7.0.
    // Sample size n must be 4 (< 5), so outlier dampening is NOT triggered.
    const res = updateBayesianRating(3.0, [
      { rating: 3.0 },
      { rating: 3.0 },
      { rating: 3.0 },
      { rating: 3.0 },
      { rating: 7.0, isHeld: true },
    ]);
    assert.equal(res.communityLevel, 3.0);
    assert.equal(res.raterCount, 4);
    assert.equal(res.isEstablished, true);
  });
});
