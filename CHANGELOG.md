# Changelog

All notable changes to `provider-api-schema` are documented here.

Follows [Semantic Versioning](https://semver.org/).

---

## [1.0.0] — 2026-03-28

### Added

- `ProviderAPISchema` — primary typed contract for provider adapters
- `ProviderAPISchemaDefinition` — legacy endpoint-list contract (retained for backward compatibility)
- Supporting types: `ProviderCapabilities`, `ProviderAuthentication`, `AuthType`, `ProviderEndpoints`, `ProviderNormalizationContract`, `ProviderConstraints`
- `validateSchema(schema)` — validates both contract shapes; returns specific error messages per failed field
- `normalizeInput(raw, contract)` — remaps platform payload keys to provider field names via `input_mapping`
- `normalizeOutput(raw, contract)` — remaps provider response keys back to platform field names via `output_mapping`
- `schema_version?: string` — optional field on `ProviderAPISchema` for runtime contract discrimination
- 18-test suite covering both contract shapes, all required fields, sub-object presence, and normalizer behavior
- CI workflow (`.github/workflows/ci.yml`): lint → build → test on every push
- Pre-commit hook: lint → build → test before every local commit
- `files` whitelist in `package.json` scoping the npm tarball to `dist/`, `README.md`, `API_REFERENCE.md`, `CHANGELOG.md`
- `exports` map for CJS resolution
- `engines` constraint: Node.js ≥ 18

### Schema evolution policy

See [API_REFERENCE.md — Evolution Policy](./API_REFERENCE.md#schema-evolution-policy).
