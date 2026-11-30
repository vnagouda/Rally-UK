import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  RequestOtpSchema,
  VerifyOtpSchema,
  RefreshTokenSchema,
  OAuthProviderSchema,
  OAuthSignInSchema,
  AuthSessionResponseSchema,
  UpdateProfileSchema,
  UpdateSportLevelSchema,
  DeviceRegisterSchema,
  CreateHoldSchema,
  CancelBookingSchema,
  CreateGameSchema,
  GameNoteSubmissionSchema,
  SubmitRatingsSchema,
  CreateReportSchema,
  isOver18,
  formatPublicName,
} from "../dist/index.js";

describe("packages/shared Zod Contracts & Schemas", () => {
  it("R-SAF-2: RequestOtpSchema validates UK mobile phone and normalizes to E.164", () => {
    const valid1 = RequestOtpSchema.parse({ phone: "07123 456789" });
    assert.equal(valid1.phone, "+447123456789");

    const valid2 = RequestOtpSchema.parse({ phone: "+447123456789" });
    assert.equal(valid2.phone, "+447123456789");

    // Landline or non-mobile rejected
    assert.throws(() => RequestOtpSchema.parse({ phone: "020 7946 0991" }));
    assert.throws(() => RequestOtpSchema.parse({ phone: "+1 555 123 4567" }));
  });

  it("R-SAF-2: VerifyOtpSchema requires E.164 phone and 6-digit code", () => {
    const valid = VerifyOtpSchema.parse({
      phone: "07123456789",
      code: "123456",
      device: { installId: "inst-1", platform: "ios" },
    });
    assert.equal(valid.phone, "+447123456789");
    assert.equal(valid.code, "123456");

    assert.throws(() =>
      VerifyOtpSchema.parse({ phone: "07123456789", code: "12345" })
    );
    assert.throws(() =>
      VerifyOtpSchema.parse({ phone: "07123456789", code: "abcdef" })
    );
  });

  it("RefreshTokenSchema enforces non-empty token string", () => {
    assert.ok(RefreshTokenSchema.parse({ refreshToken: "valid.jwt.token" }));
    assert.throws(() => RefreshTokenSchema.parse({ refreshToken: "" }));
  });

  it("ADR-0015: OAuthProviderSchema and OAuthSignInSchema validate Google & Apple sign-in payloads", () => {
    assert.equal(OAuthProviderSchema.parse("google"), "google");
    assert.equal(OAuthProviderSchema.parse("apple"), "apple");
    assert.throws(() => OAuthProviderSchema.parse("facebook"));

    const googlePayload = OAuthSignInSchema.parse({
      provider: "google",
      idToken: "eyJhbGciOiJSUzI1NiJ9.google.sig",
      firstName: "  David ",
      lastName: " Patel ",
      email: "david.patel@example.co.uk",
      device: { installId: "inst-oauth-1", platform: "android" },
    });
    assert.equal(googlePayload.provider, "google");
    assert.equal(googlePayload.firstName, "David");
    assert.equal(googlePayload.lastName, "Patel");
    assert.equal(googlePayload.email, "david.patel@example.co.uk");

    const appleMinimal = OAuthSignInSchema.parse({
      provider: "apple",
      idToken: "eyJhbGciOiJSUzI1NiJ9.apple.sig",
    });
    assert.equal(appleMinimal.provider, "apple");
    assert.equal(appleMinimal.firstName, undefined);

    assert.throws(() =>
      OAuthSignInSchema.parse({ provider: "google", idToken: "   " })
    );
    assert.throws(() =>
      OAuthSignInSchema.parse({
        provider: "apple",
        idToken: "tok",
        email: "not-an-email",
      })
    );
  });

  it("ADR-0015: AuthSessionResponseSchema validates unified RS256 session envelope", () => {
    const session = AuthSessionResponseSchema.parse({
      accessToken: "eyJ.access.token",
      refreshToken: "opaque-refresh-token-30d",
      isNewUser: true,
      onboardingRequired: true,
      user: {
        id: "usr_123",
        phone: null,
        email: "player@example.co.uk",
        firstName: "Priya",
        lastName: "Shah",
        dateOfBirth: null,
        authProvider: "apple",
        status: "active",
      },
    });
    assert.equal(session.user.authProvider, "apple");
    assert.equal(session.onboardingRequired, true);

    assert.throws(() =>
      AuthSessionResponseSchema.parse({
        accessToken: "",
        refreshToken: "ref",
        isNewUser: false,
        onboardingRequired: false,
        user: { id: "usr_123" },
      })
    );
  });

  it("R-SAF-1: UpdateProfileSchema enforces 18+ date of birth gate", () => {
    // Over 18: born in 1990
    const adult = UpdateProfileSchema.parse({
      firstName: "Alice",
      lastName: "Smith",
      dob: "1990-05-15",
    });
    assert.equal(adult.firstName, "Alice");

    // Optional bio validation
    const withBio = UpdateProfileSchema.parse({
      firstName: "Alice",
      lastName: "Smith",
      dob: "1990-05-15",
      bio: "Badminton enthusiast playing at WRFC",
    });
    assert.equal(withBio.bio, "Badminton enthusiast playing at WRFC");

    // Bio > 200 chars rejected
    assert.throws(() =>
      UpdateProfileSchema.parse({
        firstName: "Alice",
        lastName: "Smith",
        dob: "1990-05-15",
        bio: "a".repeat(201),
      })
    );

    // Under 18: born 10 years ago
    const nowYear = new Date().getFullYear();
    const childDob = `${nowYear - 10}-01-01`;
    assert.throws(() =>
      UpdateProfileSchema.parse({
        firstName: "Junior",
        lastName: "Player",
        dob: childDob,
      })
    );
  });

  it("R-SAF-3: formatPublicName renders first name + last initial dot", () => {
    assert.equal(formatPublicName("Alice", "Smith"), "Alice S.");
    assert.equal(formatPublicName("Bob", null), "Bob");
    assert.equal(formatPublicName("Charlie", ""), "Charlie");
  });

  it("UpdateSportLevelSchema validates skill levels between 1 and 7 (Spec §6.9.1)", () => {
    assert.ok(UpdateSportLevelSchema.parse({ level: 1, format: "singles" }));
    assert.ok(UpdateSportLevelSchema.parse({ level: 4 }));
    assert.ok(UpdateSportLevelSchema.parse({ level: 7, format: "both" }));

    assert.throws(() => UpdateSportLevelSchema.parse({ level: 0 }));
    assert.throws(() => UpdateSportLevelSchema.parse({ level: 8 }));
    assert.throws(() => UpdateSportLevelSchema.parse({ level: 3.5 }));
  });

  it("DeviceRegisterSchema validates platform and installId", () => {
    const dev = DeviceRegisterSchema.parse({
      installId: "dev-uuid-1",
      platform: "android",
      expoPushToken: "ExponentPushToken[xxx]",
    });
    assert.equal(dev.installId, "dev-uuid-1");
    assert.throws(() => DeviceRegisterSchema.parse({ installId: "", platform: "windows" }));
  });

  it("CreateHoldSchema validates ISO datetime and duration", () => {
    const hold = CreateHoldSchema.parse({
      venueId: "ven-1",
      start: "2027-04-01T14:00:00.000Z",
      duration: 60,
    });
    assert.equal(hold.duration, 60);

    // Audience member and visitor support
    const memberHold = CreateHoldSchema.parse({
      venueId: "ven-wrfc",
      start: "2027-04-01T14:00:00.000Z",
      duration: 60,
      audience: "member",
    });
    assert.equal(memberHold.audience, "member");

    const visitorHold = CreateHoldSchema.parse({
      venueId: "ven-wrfc",
      start: "2027-04-01T14:00:00.000Z",
      duration: 60,
      audience: "visitor",
    });
    assert.equal(visitorHold.audience, "visitor");

    // Invalid audience rejected
    assert.throws(() =>
      CreateHoldSchema.parse({
        venueId: "ven-1",
        start: "2027-04-01T14:00:00.000Z",
        duration: 60,
        audience: "admin" as any,
      })
    );

    assert.throws(() =>
      CreateHoldSchema.parse({
        venueId: "ven-1",
        start: "not-a-date",
        duration: 60,
      })
    );
    assert.throws(() =>
      CreateHoldSchema.parse({
        venueId: "ven-1",
        start: "2027-04-01T14:00:00.000Z",
        duration: 47, // invalid duration
      })
    );
  });

  it("R-GAME-1 & ADR-0013: Stepper bounds allow 2..8 players (1..7 joiners) for doubles and 1 for singles", () => {
    // Valid doubles boundaries: 1 joiner (2 players) to 7 joiners (8 players)
    for (let joiners = 1; joiners <= 7; joiners++) {
      const game = CreateGameSchema.parse({
        bookingId: "bk-stepper",
        format: "doubles",
        playersWanted: joiners,
        minPlayersToPlay: joiners + 1,
      });
      assert.equal(game.playersWanted, joiners);
      assert.equal(game.minPlayersToPlay, joiners + 1);
    }

    // Default doubles playersWanted is 3 (4 total players)
    const defaultGame = CreateGameSchema.parse({
      bookingId: "bk-stepper",
      format: "doubles",
    });
    assert.equal(defaultGame.playersWanted, 3);

    // 0 joiners rejected (below min 1)
    assert.throws(() =>
      CreateGameSchema.parse({
        bookingId: "bk-stepper",
        format: "doubles",
        playersWanted: 0,
      })
    );

    // 8 joiners rejected (above max 7 joiners / 8 total players)
    assert.throws(() =>
      CreateGameSchema.parse({
        bookingId: "bk-stepper",
        format: "doubles",
        playersWanted: 8,
      })
    );

    // Singles: exactly 1 joiner accepted, >1 rejected
    const singlesGame = CreateGameSchema.parse({
      bookingId: "bk-stepper",
      format: "singles",
      playersWanted: 1,
      minPlayersToPlay: 2,
    });
    assert.equal(singlesGame.playersWanted, 1);

    assert.throws(() =>
      CreateGameSchema.parse({
        bookingId: "bk-stepper",
        format: "singles",
        playersWanted: 2,
      })
    );
  });

  it("R-GAME-1 & R-SAF-4: CreateGameSchema enforces bookingId and validates note PII", () => {
    const valid = CreateGameSchema.parse({
      bookingId: "bk-123",
      format: "doubles",
      playersWanted: 3,
      levelMin: 3,
      levelMax: 5,
      note: "Casual evening game!",
    });
    assert.equal(valid.bookingId, "bk-123");

    // Min level > Max level rejected
    assert.throws(() =>
      CreateGameSchema.parse({
        bookingId: "bk-123",
        format: "doubles",
        playersWanted: 3,
        levelMin: 6,
        levelMax: 4,
      })
    );

    // Singles cannot have playersWanted > 1
    assert.throws(() =>
      CreateGameSchema.parse({
        bookingId: "bk-123",
        format: "singles",
        playersWanted: 2,
        levelMin: 3,
        levelMax: 5,
      })
    );

    // Note containing phone number rejected (R-SAF-4)
    assert.throws(() =>
      CreateGameSchema.parse({
        bookingId: "bk-123",
        format: "doubles",
        playersWanted: 3,
        levelMin: 3,
        levelMax: 5,
        note: "Text me on 07123456789",
      })
    );
  });

  it("R-SAF-4: GameNoteSubmissionSchema rejects contact details", () => {
    assert.ok(GameNoteSubmissionSchema.parse({ note: "See you on court 1" }));
    assert.throws(() =>
      GameNoteSubmissionSchema.parse({ note: "Email me at me@domain.com" })
    );
  });

  it("SubmitRatingsSchema and CreateReportSchema validate properly", () => {
    const ratingSub = SubmitRatingsSchema.parse({
      ratings: [{ rateeId: "usr-2", level: 4, noShow: false }],
    });
    assert.equal(ratingSub.ratings.length, 1);

    const report = CreateReportSchema.parse({
      userId: "usr-3",
      category: "no_show",
      text: "Player did not show up for scheduled match.",
    });
    assert.equal(report.category, "no_show");
  });

  it("R-SAF-1: isOver18 provides timezone-safe verification across positive, zero, and negative UTC offsets", () => {
    // Reference date: 2026-11-11 at noon UTC
    const refUtc = new Date("2026-11-11T12:00:00.000Z");

    // Exact 18th birthday: born 2008-11-11
    assert.equal(isOver18("2008-11-11", refUtc), true);

    // 18 years and 1 day old: born 2008-11-10
    assert.equal(isOver18("2008-11-10", refUtc), true);

    // 17 years and 364 days old: born 2008-11-12 (turns 18 tomorrow)
    assert.equal(isOver18("2008-11-12", refUtc), false);

    // Leap year birth date: born 2008-02-29
    const refLeap28 = new Date("2026-02-28T12:00:00.000Z");
    const refLeap01 = new Date("2026-03-01T12:00:00.000Z");
    assert.equal(isOver18("2008-02-29", refLeap28), false); // Not 18 on Feb 28
    assert.equal(isOver18("2008-02-29", refLeap01), true); // 18 on Mar 1

    // Invalid calendar dates rejected
    assert.equal(isOver18("2008-02-31", refUtc), false);
    assert.equal(isOver18("2008-13-01", refUtc), false);
    assert.equal(isOver18("invalid-string", refUtc), false);

    // Date object input
    const dobDateObj = new Date("2008-11-11T00:00:00.000Z");
    assert.equal(isOver18(dobDateObj, refUtc), true);
  });

  it("R-SAF-1: isOver18 prevents 1-day rollback bug when simulated in negative UTC offset (UTC-5)", () => {
    // In UTC-5 (e.g. New York), Date("2008-11-11") has getDate() === 10 in local time.
    // A reference date on Nov 10, 2026 (17 years and 364 days) must evaluate as FALSE.
    const refEve = new Date("2026-11-10T23:59:59.000Z");
    assert.equal(
      isOver18("2008-11-11", refEve),
      false,
      "User born 2008-11-11 must NOT be granted access on 2026-11-10"
    );

    // On midnight UTC Nov 11, 2026, user turns 18
    const refBday = new Date("2026-11-11T00:00:00.000Z");
    assert.equal(
      isOver18("2008-11-11", refBday),
      true,
      "User born 2008-11-11 must be granted access on 2026-11-11"
    );
  });
});
