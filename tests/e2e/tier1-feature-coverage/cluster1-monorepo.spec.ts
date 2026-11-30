/**
 * Tier 1: Feature Coverage — Cluster 1: Monorepo & Build Foundations
 * Features: F1, F2, F3, F4, F5, F40
 * Spec Rules: Request R1, Request R5, ADR-0006, Spec §13, AGENTS.md §2
 */

import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

describe("Tier 1: Cluster 1 — Monorepo & Build Foundations", () => {
  it("TC-T1-MONO-01: Git Clean Baseline Verification", () => {
    // Verifies git repository status and baseline presence
    const gitDir = path.resolve(process.cwd(), ".git");
    const isGitRepo = fs.existsSync(gitDir);
    assert.ok(isGitRepo, "Repository must be initialized as a git repository");
  });

  it("TC-T1-MONO-02: Legacy Prisma Schema Removal Contract", () => {
    // Spec §2 / Request R1: Legacy Prisma must be purged
    const rootPkgPath = path.resolve(process.cwd(), "package.json");
    const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf-8"));

    // Check no @prisma/client dependency in root
    assert.equal(
      rootPkg.dependencies?.["@prisma/client"],
      undefined,
      "Root package.json must not depend on @prisma/client"
    );
    assert.equal(
      rootPkg.devDependencies?.["prisma"],
      undefined,
      "Root package.json must not depend on prisma devDependency"
    );
  });

  it("TC-T1-MONO-03: Workspaces Root Scripts Configuration", () => {
    // Request R1 / ADR-0006: npm workspaces monorepo configuration
    const rootPkgPath = path.resolve(process.cwd(), "package.json");
    const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf-8"));

    assert.ok(Array.isArray(rootPkg.workspaces), "Root package.json must define workspaces array");
    assert.ok(
      rootPkg.workspaces.includes("apps/*") && rootPkg.workspaces.includes("packages/*"),
      "Workspaces must include 'apps/*' and 'packages/*'"
    );
  });

  it("TC-T1-MONO-04: Strict TypeScript Configuration Presets", () => {
    // docs/ENGINEERING-STANDARDS.md: strict: true, noUncheckedIndexedAccess: true
    // Verifies canonical strict compiler options directly from packages/config/tsconfig.base.json
    const tsconfigBasePath = path.resolve(process.cwd(), "packages/config/tsconfig.base.json");
    assert.ok(fs.existsSync(tsconfigBasePath), "packages/config/tsconfig.base.json must exist");

    const tsconfig = JSON.parse(fs.readFileSync(tsconfigBasePath, "utf-8"));
    assert.equal(tsconfig.compilerOptions?.strict, true, "tsconfig.base.json must enforce strict: true");
    assert.equal(
      tsconfig.compilerOptions?.noUncheckedIndexedAccess,
      true,
      "tsconfig.base.json must enforce noUncheckedIndexedAccess: true"
    );
    assert.equal(
      tsconfig.compilerOptions?.moduleResolution,
      "NodeNext",
      "tsconfig.base.json must enforce moduleResolution: NodeNext"
    );
    assert.equal(
      tsconfig.compilerOptions?.target,
      "ES2022",
      "tsconfig.base.json must target ES2022"
    );

    const apiTsconfigPath = path.resolve(process.cwd(), "apps/api/tsconfig.json");
    const apiTsconfig = JSON.parse(fs.readFileSync(apiTsconfigPath, "utf-8"));
    assert.equal(
      apiTsconfig.extends,
      "@sportsapp/config/tsconfig.base.json",
      "apps/api/tsconfig.json must extend @sportsapp/config/tsconfig.base.json"
    );
  });

  it("TC-T1-MONO-05: UI Tokens Design System Exports", async () => {
    // Spec §13 / ADR-0014 / Amendment A-007: Canonical design system tokens
    const pkgPath = path.resolve(process.cwd(), "packages/ui-tokens/package.json");
    assert.ok(fs.existsSync(pkgPath), "packages/ui-tokens/package.json must exist");

    const distIndexPath = path.resolve(process.cwd(), "packages/ui-tokens/dist/index.js");
    assert.ok(fs.existsSync(distIndexPath), "packages/ui-tokens/dist/index.js must be built");

    // Dynamic import of genuine compiled tokens
    const tokens = await import(pathToFileURL(distIndexPath).href);
    assert.ok(tokens.colors, "Must export colors object");
    assert.equal(tokens.colors.brand.obsidian[800], "#18181B", "Brand primary obsidian must be #18181B");
    assert.equal(tokens.colors.brand.apricot[500], "#EA580C", "Brand accent apricot must be #EA580C");
    assert.equal(tokens.colors.surface.page, "#F5F5F7", "Page canvas must be Pure Alabaster #F5F5F7");
    assert.equal(tokens.colors.brand.teal[600], "#0F9D8F", "Admin compatibility teal[600] must stay #0F9D8F");
    assert.equal(tokens.typography.fonts.body.regular.name, "Manrope_400Regular", "Body font must be Manrope_400Regular");
    assert.equal(tokens.radii.card, 24, "Card border radius must be 24px");
    assert.equal(tokens.radii.button, 16, "Button border radius must be 16px");
    assert.equal(tokens.radii.chip, 999, "Chip border radius must be 999px (pill)");
    assert.equal(tokens.elevations.level1.android.elevation, 2, "Level 1 android elevation must be 2");
    assert.equal(tokens.elevations.level2.android.elevation, 6, "Level 2 android elevation must be 6");
    assert.equal(tokens.elevations.level3.android.elevation, 12, "Level 3 android elevation must be 12");
    assert.equal(
      tokens.elevations.level2.boxShadow,
      "0 12px 32px -12px rgba(17, 17, 19, 0.08)",
      "Level 2 card shadow must use soft ambient diffused shadow"
    );
    assert.ok(!tokens.elevations.level1.boxShadow.includes("inset"), "Level 1 must not include inset clay shadow");
    assert.ok(!tokens.elevations.level2.boxShadow.includes("inset"), "Level 2 must not include inset clay shadow");
    assert.ok(!tokens.elevations.level3.boxShadow.includes("inset"), "Level 3 must not include inset clay shadow");
  });

  it("TC-T1-MONO-06: Legacy Prototype Removal in Mobile Contracts", () => {
    // Spec §2 / Request R5: Obsolete host prototype screen must be deleted
    // Standing rule: "No game without a confirmed booking; no standalone Host a game screen"
    const legacyHostPath = path.resolve(process.cwd(), "apps/mobile/app/host.tsx");
    assert.equal(
      fs.existsSync(legacyHostPath),
      false,
      "Legacy screen apps/mobile/app/host.tsx must be deleted per Spec §2 (No standalone Host a game screen)"
    );

    // Scan apps/mobile/app for any forbidden legacy files
    const appDir = path.resolve(process.cwd(), "apps/mobile/app");
    if (fs.existsSync(appDir)) {
      const files = fs.readdirSync(appDir);
      const forbiddenPatterns = [/^host\./i, /host_game/i, /social_free/i];
      for (const file of files) {
        for (const pattern of forbiddenPatterns) {
          assert.ok(
            !pattern.test(file),
            `Found forbidden legacy file ${file} in apps/mobile/app matching ${pattern}`
          );
        }
      }
    }
  });
});
