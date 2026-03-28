# ProviderAPISchema — Development Plan

_Generated: 2026-03-28_

_Status: Completed 2026-03-28_

**Current baseline:** build clean, 18 tests pass, lint clean, git clean.

---

## Phase 1 — Test Coverage

The schema has two contract shapes but tests only exercise the `ProviderAPISchema` path.

- [x] **1a** Test `ProviderAPISchemaDefinition` (legacy) — valid case + missing fields
- [x] **1b** Test partial/missing sub-object fields (e.g. missing `capabilities`, `constraints`)
- [x] **1c** Test all error messages for specificity (not just `length > 0`)

---

## Phase 2 — Runtime Utilities

Types exist; useful behaviors don't yet.

- [x] **2a** `normalizeInput(raw, contract)` — applies `input_mapping` to a raw payload
- [x] **2b** `normalizeOutput(raw, contract)` — applies `output_mapping` to a provider response
- [x] **2c** Tests for both normalizers

---

## Phase 3 — Package Identity

Placeholder `@your-scope` blocks publishability.

- [x] **3a** Decide and set `name` in `package.json`
- [x] **3b** Add `license` back (needed for npm publish)
- [x] **3c** Confirm or update `version` bump strategy (currently `1.0.0`)

---

## Phase 4 — Lint Gate

`npm run lint` is wired but never checked in CI or pre-commit.

- [x] **4a** Run lint clean pass; fix any violations
- [x] **4b** Add `lint` to CI or pre-commit hook

---

## Phase 5 — Archive Snapshot

`Archive_Operator_init_v1_0_0.md` exists but operator has never been executed for this project.

- [x] **5a** Create a `Fresh_Baseline` archive snapshot of current clean state

---

**Recommended execution order:** 1 → 4 → 2 → 3 → 5

---

All planned phases were executed and committed.
