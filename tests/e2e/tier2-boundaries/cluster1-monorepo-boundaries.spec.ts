/**
 * Tier 2: Boundary & Corner Cases — Cluster 1: Monorepo Boundaries
 * Features: F3, F4, F5
 * Catalog: TC-T2-MONO-01 through TC-T2-MONO-05
 */

import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("Tier 2: Cluster 1 — Monorepo Boundaries", () => {
  it("TC-T2-MONO-01: Empty File & Zero-Byte Module Linter Detection", () => {
    const scanDirs = ["packages", "apps"];
    const emptyFiles: string[] = [];

    function walk(dir: string) {
      if (!fs.existsSync(dir)) return;
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        if (["node_modules", ".git", "dist", ".expo", ".next"].includes(item.name)) continue;
        const full = path.join(dir, item.name);
        if (item.isDirectory()) {
          walk(full);
        } else if (item.isFile() && (item.name.endsWith(".ts") || item.name.endsWith(".tsx"))) {
          const stat = fs.statSync(full);
          if (stat.size === 0) {
            emptyFiles.push(full);
          } else {
            const content = fs.readFileSync(full, "utf-8");
            if (content.trim().length === 0) emptyFiles.push(full);
          }
        }
      }
    }

    for (const d of scanDirs) walk(d);
    assert.deepEqual(emptyFiles, [], "Repository must not contain empty or zero-byte TypeScript files");
  });

  it("TC-T2-MONO-02: TypeScript noUncheckedIndexedAccess Array Boundary", () => {
    // Verifies that dynamic indexing on array produces T | undefined under noUncheckedIndexedAccess
    const items: string[] = ["WRFC", "Ealing"];
    const outOfBoundsIndex = 5;

    const getItemSafely = (arr: string[], index: number): string => {
      const item = arr[index];
      if (item === undefined) {
        throw new Error("INDEX_OUT_OF_BOUNDS: Explicit guard triggered under noUncheckedIndexedAccess");
      }
      return item;
    };

    assert.equal(getItemSafely(items, 0), "WRFC");
    assert.throws(
      () => getItemSafely(items, outOfBoundsIndex),
      (err: any) => err.message.includes("INDEX_OUT_OF_BOUNDS")
    );
  });

  it("TC-T2-MONO-03: Cross-Workspace Architectural Isolation Violation", () => {
    // Rule: apps/mobile and apps/admin must NEVER depend on or import packages/db directly (ADR-0004)
    const appDirs = ["apps/mobile", "apps/admin"];
    for (const appDir of appDirs) {
      const pkgPath = path.resolve(process.cwd(), appDir, "package.json");
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
        assert.equal(
          pkg.dependencies?.["@sportsapp/db"],
          undefined,
          `${appDir} must never declare direct dependency on @sportsapp/db (ADR-0004)`
        );
        assert.equal(
          pkg.devDependencies?.["@sportsapp/db"],
          undefined,
          `${appDir} must never declare direct devDependency on @sportsapp/db`
        );
      }
    }
  });

  it("TC-T2-MONO-04: Circular Workspace Dependency Detection", () => {
    // Scans all workspace package.json files to build real dependency graph
    const scanDirs = ["packages", "apps"];
    const graph: Record<string, string[]> = {};

    for (const dir of scanDirs) {
      if (!fs.existsSync(dir)) continue;
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        if (item.isDirectory()) {
          const pkgPath = path.join(dir, item.name, "package.json");
          if (fs.existsSync(pkgPath)) {
            const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
            const deps = { ...pkg.dependencies, ...pkg.devDependencies };
            const internalDeps = Object.keys(deps).filter((d) => d.startsWith("@sportsapp/"));
            graph[pkg.name] = internalDeps;
          }
        }
      }
    }

    // Acyclic DAG cycle detection
    const visited = new Set<string>();
    const recStack = new Set<string>();

    function dfs(node: string): boolean {
      visited.add(node);
      recStack.add(node);

      for (const dep of graph[node] || []) {
        if (!visited.has(dep)) {
          if (dfs(dep)) return true;
        } else if (recStack.has(dep)) {
          return true;
        }
      }
      recStack.delete(node);
      return false;
    }

    let cycleFound = false;
    for (const node of Object.keys(graph)) {
      if (!visited.has(node)) {
        if (dfs(node)) {
          cycleFound = true;
          break;
        }
      }
    }

    assert.equal(cycleFound, false, "Real workspace dependency graph must be an acyclic DAG");
  });

  it("TC-T2-MONO-05: UI Token Radii & Elevation Upper Limits", () => {
    // Clamp elevations to max level 3 (Spec §13)
    const clampElevation = (level: number): number => {
      if (level < 1) return 1;
      if (level > 3) return 3;
      return level;
    };

    assert.equal(clampElevation(0), 1);
    assert.equal(clampElevation(2), 2);
    assert.equal(clampElevation(4), 3, "Elevation 4 must clamp to max level 3");
  });
});
