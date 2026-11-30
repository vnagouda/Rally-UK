import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  filterContactInfo,
  containsContactInfo,
  sanitizeContactInfo,
} from "../dist/index.js";

describe("packages/shared PII & Contact Info Filters (Spec §6.11, R-SAF-4)", () => {
  it("R-SAF-4: Valid badminton text without contact info passes filter", () => {
    const text = "Looking for an intermediate doubles partner! Play on court 3.";
    assert.equal(containsContactInfo(text), false);
    const res = filterContactInfo(text);
    assert.equal(res.isValid, true);
    assert.equal(res.reason, undefined);
  });

  it("R-SAF-4: Standard UK mobile phone numbers rejected", () => {
    const texts = [
      "Call me on 07123 456789",
      "Text +44 7123 456789",
      "My number is 07123456789",
      "Reach me at (07123) 456789",
    ];

    for (const text of texts) {
      assert.equal(containsContactInfo(text), true, `Failed to detect phone in: ${text}`);
      const res = filterContactInfo(text);
      assert.equal(res.isValid, false);
      assert.equal(res.reason, "CONTAINS_CONTACT_INFO");
    }
  });

  it("R-SAF-4: Evasive spaced-out phone numbers rejected", () => {
    const text = "My number is 0 7 1 2 3 4 5 6 7 8 9";
    assert.equal(containsContactInfo(text), true);
    assert.equal(filterContactInfo(text).isValid, false);
  });

  it("R-SAF-4: Standard email addresses rejected", () => {
    const text = "Email me at player@example.com for booking details";
    assert.equal(containsContactInfo(text), true);
    assert.equal(filterContactInfo(text).isValid, false);
  });

  it("R-SAF-4: Obfuscated email addresses rejected", () => {
    const text = "Reach me at player [at] domain [dot] com";
    assert.equal(containsContactInfo(text), true);
    assert.equal(filterContactInfo(text).isValid, false);
  });

  it("R-SAF-4: External URLs and domains rejected", () => {
    const texts = [
      "Visit https://rally.co.uk",
      "Check out my-club.com/join",
      "Follow me at instagram.com/badminton",
    ];

    for (const text of texts) {
      assert.equal(containsContactInfo(text), true, `Failed to detect URL in: ${text}`);
      assert.equal(filterContactInfo(text).isValid, false);
    }
  });

  it("R-SAF-4: sanitizeContactInfo replaces contact info with placeholder", () => {
    const dirty = "Call 07123 456789 or email test@example.com";
    const sanitized = sanitizeContactInfo(dirty);
    assert.ok(!sanitized.includes("07123"));
    assert.ok(!sanitized.includes("test@example.com"));
    assert.ok(sanitized.includes("[contact info redacted]"));
  });

  it("R-SAF-4: Hyphenated and dot-delimited UK mobile phone numbers rejected", () => {
    const evasiveNumbers = [
      "Contact: 07123-456-789",
      "Call me on 07123-456789",
      "Mobile: 07123.456.789",
      "My cell is 07123.456789",
      "Dial +44-7123-456-789",
      "Text +44.7123.456.789",
      "Evasive spaced hyphens: 0-7-1-2-3-4-5-6-7-8-9",
      "Evasive spaced dots: 0.7.1.2.3.4.5.6.7.8.9",
    ];

    for (const sample of evasiveNumbers) {
      assert.equal(
        containsContactInfo(sample),
        true,
        `Failed to detect hyphenated/dotted phone in: "${sample}"`
      );
      const res = filterContactInfo(sample);
      assert.equal(res.isValid, false);
      assert.equal(res.reason, "CONTAINS_CONTACT_INFO");
    }
  });

  it("R-SAF-4: UK London landlines in standard 4-digit prefix formats rejected", () => {
    const landlines = [
      "Call 0207 123 4567",
      "Office 0208 123 4567",
      "Ring 0207-123-4567",
      "Tel: 0208.123.4567",
      "London: (0207) 123 4567",
      "Intl: +44 207 123 4567",
      "Intl: +44 208 123 4567",
    ];

    for (const sample of landlines) {
      assert.equal(
        containsContactInfo(sample),
        true,
        `Failed to detect London landline in: "${sample}"`
      );
      assert.equal(filterContactInfo(sample).isValid, false);
    }
  });

  it("R-SAF-4: Naked short URLs and instant messaging links rejected", () => {
    const shortUrls = [
      "Join group at bit.ly/badminton-game",
      "Details at bit.ly/wrfc-session",
      "Message me on wa.me/447123456789",
      "Join chat t.me/rallygame",
      "Chat via t.me/wrfc_badminton",
      "Tiny URL tinyurl.com/rally123",
    ];

    for (const sample of shortUrls) {
      assert.equal(
        containsContactInfo(sample),
        true,
        `Failed to detect naked short URL in: "${sample}"`
      );
      const res = filterContactInfo(sample);
      assert.equal(res.isValid, false);
      assert.equal(res.reason, "CONTAINS_CONTACT_INFO");
    }
  });

  it("R-SAF-4: sanitizeContactInfo redacts multiple contact info occurrences globally", () => {
    const multiContact = "Call 07123456789 or 07987654321 or visit bit.ly/rally";
    const sanitized = sanitizeContactInfo(multiContact);
    assert.ok(!sanitized.includes("07123456789"));
    assert.ok(!sanitized.includes("07987654321"));
    assert.ok(!sanitized.includes("bit.ly/rally"));
    const matches = sanitized.match(/\[contact info redacted\]/g);
    assert.equal(matches?.length, 3);
  });

  it("R-SAF-4: False positive immunity for legitimate badminton conversations", () => {
    const legitimate = [
      "Looking for court 4 at 7pm",
      "Score was 21-19, 18-21",
      "Played 3 sets: 21-15, 19-21, 22-20",
      "Need 2 players for doubles on court 5 at 18:30",
      "WRFC court 3 booked from 19:00 to 20:20",
      "I have Yonex AS-30 feather shuttles, court fee is £6.50 each",
      "Price is £14.50 or £10.00 each",
      "Good match today, let's rematch next Tuesday at 8pm",
      "Level 3.5 or 4.0 preferred. Intermediate doubles.",
      "Bring non-marking shoes and cash for court fees if needed",
      "WRFC hall overrun by 10 minutes",
    ];

    for (const text of legitimate) {
      assert.equal(
        containsContactInfo(text),
        false,
        `False positive detected on legitimate text: "${text}"`
      );
      const res = filterContactInfo(text);
      assert.equal(res.isValid, true);
    }
  });
});
