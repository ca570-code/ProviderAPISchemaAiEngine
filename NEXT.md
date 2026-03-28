# ProviderAPISchema — Next Steps

_Updated: 2026-03-28_

**Current state:** v1.0.0 — build clean, 18 tests pass, lint clean, docs current, git clean.

---

## N1 — Publish readiness

Publish readiness is complete except for the repository URL field, which depends on remote creation.

- [x] **N1a** Add `"files": ["dist", "README.md", "API_REFERENCE.md"]` — excludes `src/`, `test/`, `.github/` from the tarball
- [x] **N1b** Add `"exports"` map for ESM/CJS dual output or confirm CJS-only is acceptable
- [x] **N1c** Decide scope: publish as `provider-api-schema` (public) or `@your-org/provider-api-schema` (scoped)
- [ ] **N1d** Add `"repository"` field pointing to the remote

---

## N2 — Remote + push

No git remote is configured.

- [ ] **N2a** Create remote repo (GitHub or other)
- [ ] **N2b** `git remote add origin <url>`
- [ ] **N2c** `git push -u origin master`

---

## N3 — Changelog

Changelog is complete for v1.0.0.

- [x] **N3a** Add `CHANGELOG.md` with the v1.0.0 entry documenting what shipped

---

## N4 — Schema evolution contract

Schema evolution policy is documented and active in API docs.

- [x] **N4a** Document which fields are frozen vs. extensible in `API_REFERENCE.md`
- [x] **N4b** Define the rule for adding new optional fields (minor bump) vs. changing required fields (major bump)
- [x] **N4c** Consider adding a `schema_version` field to `ProviderAPISchema` for runtime discrimination

---

## N5 — Consumer integration example

Consumer integration example is complete.

- [x] **N5a** Add `examples/openai-adapter.ts` — a minimal `ProviderAPISchema` instance + normalizer usage for OpenAI
- [x] **N5b** Confirm examples are excluded from the dist tarball via `"files"` (covered by N1a)

---

**Remaining execution order:** N2 (then N1d)
