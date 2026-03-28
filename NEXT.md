# ProviderAPISchema — Next Steps

_Updated: 2026-03-28_

**Current state:** v1.0.0 — build clean, 18 tests pass, lint clean, docs current, git clean.

---

## N1 — Publish readiness

`package.json` is missing fields required for a clean npm publish.

- [ ] **N1a** Add `"files": ["dist", "README.md", "API_REFERENCE.md"]` — excludes `src/`, `test/`, `.github/` from the tarball
- [ ] **N1b** Add `"exports"` map for ESM/CJS dual output or confirm CJS-only is acceptable
- [ ] **N1c** Decide scope: publish as `provider-api-schema` (public) or `@your-org/provider-api-schema` (scoped)
- [ ] **N1d** Add `"repository"` field pointing to the remote

---

## N2 — Remote + push

No git remote is configured.

- [ ] **N2a** Create remote repo (GitHub or other)
- [ ] **N2b** `git remote add origin <url>`
- [ ] **N2c** `git push -u origin master`

---

## N3 — Changelog

No changelog exists for v1.0.0.

- [ ] **N3a** Add `CHANGELOG.md` with the v1.0.0 entry documenting what shipped

---

## N4 — Schema evolution contract

The schema is stable at v1.0.0 but has no formal extension policy.

- [ ] **N4a** Document which fields are frozen vs. extensible in `API_REFERENCE.md`
- [ ] **N4b** Define the rule for adding new optional fields (minor bump) vs. changing required fields (major bump)
- [ ] **N4c** Consider adding a `schema_version` field to `ProviderAPISchema` for runtime discrimination

---

## N5 — Consumer integration example

No end-to-end adapter example exists showing a real provider wired up.

- [ ] **N5a** Add `examples/openai-adapter.ts` — a minimal `ProviderAPISchema` instance + normalizer usage for OpenAI
- [ ] **N5b** Confirm examples are excluded from the dist tarball via `"files"` (covered by N1a)

---

**Recommended execution order:** N1 → N2 → N3 → N4 → N5
