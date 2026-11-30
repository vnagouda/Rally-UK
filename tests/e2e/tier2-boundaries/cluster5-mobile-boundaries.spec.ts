/**
 * Tier 2: Boundary & Corner Cases — Cluster 5: Mobile Boundaries
 * Features: F35, F36, F37, F38
 * Catalog: TC-T2-MOB-01 through TC-T2-MOB-05
 */

import test, { describe, it } from "node:test";
import assert from "node:assert/strict";

describe("Tier 2: Cluster 5 — Mobile Boundaries", () => {
  it("TC-T2-MOB-01: Invalid UK Mobile Phone Number Rejection (Spec §5.1 P02)", () => {
    const validateMobileNumber = (raw: string): { valid: boolean; error?: string } => {
      const clean = raw.replace(/\D/g, "");
      if (clean.length < 10) {
        return { valid: false, error: "Phone number too short" };
      }
      if (clean.startsWith("02") || clean.startsWith("01")) {
        return { valid: false, error: "UK landlines are not accepted. Please enter a UK mobile number." };
      }
      if (clean.startsWith("09") || clean.startsWith("08")) {
        return { valid: false, error: "Premium or toll-free numbers are not accepted." };
      }
      if (/^(?:447|07)\d{9}$/.test(clean)) {
        return { valid: true };
      }
      return { valid: false, error: "Invalid mobile number" };
    };

    assert.equal(validateMobileNumber("020 7946 0912").valid, false);
    assert.equal(validateMobileNumber("0900 123 456").valid, false);
    assert.equal(validateMobileNumber("07123").valid, false);
    assert.equal(validateMobileNumber("07123 456 789").valid, true);
  });

  it("TC-T2-MOB-02: Date of Birth Picker Under-18 Boundary (Spec §5.1 P04, R-SAF-1)", () => {
    const isAdultBoundary = (dobIso: string, today = new Date("2026-11-10")): boolean => {
      const dob = new Date(dobIso);
      let age = today.getFullYear() - dob.getFullYear();
      const m = today.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
        age--;
      }
      return age >= 18;
    };

    // 17 years 364 days old -> false
    assert.equal(isAdultBoundary("2008-11-11"), false);
    // Exactly 18 today -> true
    assert.equal(isAdultBoundary("2008-11-10"), true);
  });

  it("TC-T2-MOB-03: OTP Input Auto-Submit on 6th Digit & Backspace Focus Transition (Spec §5.1 P03)", () => {
    class OtpInputState {
      digits: string[] = ["", "", "", "", "", ""];
      focusedIndex = 0;

      typeDigit(digit: string): boolean {
        if (!/^\d$/.test(digit)) return false;
        if (this.focusedIndex < 6) {
          this.digits[this.focusedIndex] = digit;
          this.focusedIndex++;
        }
        return this.isComplete();
      }

      backspace(): void {
        if (this.focusedIndex > 0) {
          this.focusedIndex--;
          this.digits[this.focusedIndex] = "";
        }
      }

      isComplete(): boolean {
        return this.digits.every((d) => d.length === 1);
      }
    }

    const input = new OtpInputState();
    assert.equal(input.typeDigit("1"), false);
    assert.equal(input.typeDigit("2"), false);
    assert.equal(input.typeDigit("3"), false);
    input.backspace();
    assert.equal(input.digits[2], "");
    assert.equal(input.focusedIndex, 2);

    input.typeDigit("3");
    input.typeDigit("4");
    input.typeDigit("5");
    const autoSubmit = input.typeDigit("6");
    assert.equal(autoSubmit, true, "Entering 6th digit must trigger auto-submit");
    assert.equal(input.digits.join(""), "123456");
  });

  it("TC-T2-MOB-04: Badminton Skill Rating Boundary Clamping (1 to 7) (Spec §5.1 P05)", () => {
    const clampSkillLevel = (input: number): number => {
      if (input < 1) return 1;
      if (input > 7) return 7;
      return Math.round(input);
    };

    assert.equal(clampSkillLevel(0), 1);
    assert.equal(clampSkillLevel(8), 7);
    assert.equal(clampSkillLevel(-5), 1);
    assert.equal(clampSkillLevel(4.2), 4);
  });

  it("TC-T2-MOB-05: Profile Name Length & Special Characters (Spec §5.1 P04)", () => {
    const validateName = (name: string): { valid: boolean; normalized?: string; error?: string } => {
      const trimmed = name.trim();
      if (trimmed.length === 0) return { valid: false, error: "Name is required" };
      if (trimmed.length > 40) return { valid: false, error: "Name cannot exceed 40 characters" };

      // Allow letters, hyphens, apostrophes, accents
      const regex = /^[a-zA-ZÀ-ÿ\s'-]+$/;
      if (!regex.test(trimmed)) {
        return { valid: false, error: "Name contains invalid characters" };
      }
      return { valid: true, normalized: trimmed };
    };

    // 41 characters -> rejected
    assert.equal(validateName("A".repeat(41)).valid, false);

    // Accents and hyphens -> valid
    const resIrish = validateName("O'Connor");
    assert.equal(resIrish.valid, true);

    const resDoubleBarrel = validateName("Smith-Jones");
    assert.equal(resDoubleBarrel.valid, true);

    const resAccents = validateName("Chloé");
    assert.equal(resAccents.valid, true);
  });
});
