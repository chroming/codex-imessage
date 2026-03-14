# Open Source Release Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prepare the repository for an initial public GitHub release with the minimum set of legal, contributor-facing, and verification materials.

**Architecture:** Keep application behavior unchanged and limit the work to repository metadata, documentation, and CI. Add only the files needed for a safe first public release, then verify the repo still tests cleanly.

**Tech Stack:** Node.js 20, npm, Vitest, GitHub Actions, Markdown

---

## Chunk 1: Release Metadata And Docs

### Task 1: Add legal and contributor-facing files

**Files:**
- Create: `LICENSE`
- Create: `CONTRIBUTING.md`
- Create: `SECURITY.md`

- [ ] **Step 1: Add an MIT license**

Write a standard MIT license file with the current year and repository owner placeholder inferred from the workspace owner.

- [ ] **Step 2: Add contribution guidance**

Document local setup, test expectations, scope for contributions, and PR norms in `CONTRIBUTING.md`.

- [ ] **Step 3: Add a security reporting policy**

Document that users should avoid posting sensitive details publicly and provide a placeholder contact path the maintainer can update later.

## Chunk 2: CI And Repository Presentation

### Task 2: Add minimum CI workflow

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Add GitHub Actions workflow**

Run on push and pull_request, install dependencies with `npm ci`, and run `npm test` on Node.js 20.

### Task 3: Tighten public-facing metadata

**Files:**
- Modify: `README.md`
- Modify: `package.json`

- [ ] **Step 1: Update README for public use**

Add a quick-start oriented install/run flow, clarify macOS-only constraints, note privacy considerations, and point contributors to the new docs.

- [ ] **Step 2: Add package metadata**

Add lightweight repository-facing metadata such as description, license, keywords, and engines while keeping `private: true`.

## Chunk 3: Verification

### Task 4: Verify repository health

**Files:**
- Verify: `LICENSE`
- Verify: `CONTRIBUTING.md`
- Verify: `SECURITY.md`
- Verify: `.github/workflows/ci.yml`
- Verify: `README.md`
- Verify: `package.json`

- [ ] **Step 1: Run tests**

Run: `npm test`
Expected: Vitest completes with all tests passing.

- [ ] **Step 2: Inspect working tree**

Run: `git status --short`
Expected: Only the intended release-prep files and previously existing user changes are present.
