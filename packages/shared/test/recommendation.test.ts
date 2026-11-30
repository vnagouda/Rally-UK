import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateSearchScore,
  rankSearchResults,
} from "../dist/index.js";

describe("packages/shared Search Recommendation Scorer (Spec §9.8)", () => {
  it("Spec §9.8: 4-factor scoring formula matches spec weights", () => {
    // 0.35 * 1.0 + 0.30 * 0.8 + 0.20 * 0.9 + 0.15 * 0.0 = 0.35 + 0.24 + 0.18 + 0 = 0.77
    const score = calculateSearchScore({
      levelScore: 1.0,
      distanceScore: 0.8,
      timeScore: 0.9,
      socialScore: 0.0,
    });
    assert.equal(score, 0.77);
  });

  it("Spec §9.8: rankSearchResults sorts descending by score with soonest start tie-breaker", () => {
    const now = "2027-04-01T10:00:00.000Z";
    const games = [
      {
        id: "g1",
        startUtc: "2027-04-02T18:00:00.000Z", // tomorrow
        minLevel: 3,
        maxLevel: 5,
        distanceMiles: 2,
        radiusMiles: 10,
        spotsAvailable: 1,
        totalCapacity: 4,
      },
      {
        id: "g2",
        startUtc: "2027-04-03T18:00:00.000Z", // day after tomorrow
        minLevel: 3,
        maxLevel: 5,
        distanceMiles: 8,
        radiusMiles: 10,
        spotsAvailable: 1,
        totalCapacity: 4,
      },
      {
        id: "g3",
        startUtc: "2027-04-02T12:00:00.000Z", // tomorrow earlier
        minLevel: 3,
        maxLevel: 5,
        distanceMiles: 2,
        radiusMiles: 10,
        spotsAvailable: 1,
        totalCapacity: 4,
      },
    ];

    const ranked = rankSearchResults(games, { effectiveLevel: 4.0 }, now);

    assert.equal(ranked.length, 3);
    assert.ok(ranked[0]!.searchScore >= ranked[1]!.searchScore);
    assert.ok(ranked[1]!.searchScore >= ranked[2]!.searchScore);

    // g3 and g1 have identical attributes except g3 starts earlier
    assert.equal(ranked[0]!.id, "g3");
    assert.equal(ranked[1]!.id, "g1");
  });

  it("Spec §9.8: rankSearchResults excludes games outside skill range and respects fitsLevelOnly", () => {
    const now = "2027-04-01T10:00:00.000Z";
    const games = [
      {
        id: "exact-match",
        startUtc: "2027-04-02T12:00:00.000Z",
        minLevel: 3.5,
        maxLevel: 4.5,
        distanceMiles: 2,
        radiusMiles: 10,
        spotsAvailable: 2,
        totalCapacity: 4,
      },
      {
        id: "half-level-near",
        startUtc: "2027-04-02T12:00:00.000Z",
        minLevel: 4.5,
        maxLevel: 5.5, // 4.0 is within 0.5 of minLevel (4.5)
        distanceMiles: 2,
        radiusMiles: 10,
        spotsAvailable: 2,
        totalCapacity: 4,
      },
      {
        id: "far-mismatch",
        startUtc: "2027-04-02T12:00:00.000Z",
        minLevel: 6.0,
        maxLevel: 7.0, // 4.0 is > 0.5 away (levelScore = 0)
        distanceMiles: 0.5,
        radiusMiles: 10,
        spotsAvailable: 2,
        totalCapacity: 4,
      },
    ];

    // Case 1: fitsLevelOnly is false/omitted -> exact-match (1.0) and half-level-near (0.5) included; far-mismatch excluded!
    const resultsRelaxed = rankSearchResults(games, { effectiveLevel: 4.0 }, now);
    assert.equal(resultsRelaxed.length, 2);
    const relaxedIds = resultsRelaxed.map((g) => g.id);
    assert.ok(relaxedIds.includes("exact-match"));
    assert.ok(relaxedIds.includes("half-level-near"));
    assert.ok(!relaxedIds.includes("far-mismatch"));

    // Case 2: fitsLevelOnly is true -> only exact-match (1.0) included; half-level-near and far-mismatch excluded!
    const resultsStrict = rankSearchResults(
      games,
      { effectiveLevel: 4.0, fitsLevelOnly: true },
      now
    );
    assert.equal(resultsStrict.length, 1);
    assert.equal(resultsStrict[0]!.id, "exact-match");
  });
});
