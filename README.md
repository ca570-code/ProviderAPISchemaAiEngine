# Provider API Schema

A provider-agnostic API schema for building deterministic, adapter-based platforms.

## Purpose

This package defines a stable, versioned contract that every provider adapter must implement.
It is designed to:

- keep the platform provider-agnostic
- enforce deterministic behavior
- make provider capabilities explicit
- standardize normalization and refusal behavior

## Overview

`provider-api-schema` provides a lightweight, typed way to define, validate,
and share API surface descriptions for provider integrations.

## Installation

```bash
npm install provider-api-schema
# or
yarn add provider-api-schema
```

## Usage

```typescript
import { ProviderAPISchema, validateSchema, normalizeInput, normalizeOutput } from "provider-api-schema";

const schema: ProviderAPISchema = {
  provider_id: "example-provider",
  provider_name: "Example Provider",
  api_version: "2026-03-19",
  schema_version: "1.0.0",
  capabilities: {
    input_formats: ["json", "text"],
    output_formats: ["json"],
    max_payload_size_mb: 10,
    supports_streaming: true,
    latency_profile_ms: 250,
  },
  authentication: {
    type: "api_key",
    required_fields: ["api_key"],
  },
  endpoints: {
    inference: "https://api.example.com/v1/inference",
    healthcheck: "https://api.example.com/health",
  },
  normalization_contract: {
    input_mapping: { prompt: "input" },
    output_mapping: { output: "completion" },
    refusal_behavior: "http_4xx_json_body",
    safety_alignment: "provider safety policy v1",
  },
  constraints: {
    rate_limits_per_min: 120,
    concurrency_limit: 20,
  },
};

const errors = validateSchema(schema);
if (errors.length > 0) {
  console.error("Schema validation failed:", errors);
}

// Normalize a raw platform payload before sending to a provider
const providerPayload = normalizeInput(
  { prompt: "Hello", temperature: 0.7 },
  schema.normalization_contract
);
// { input: "Hello", temperature: 0.7 }

// Normalize a raw provider response back to platform fields
const platformResponse = normalizeOutput(
  { output: "Hi there" },
  schema.normalization_contract
);
// { completion: "Hi there" }
```

Legacy `ProviderAPISchemaDefinition` is still supported by `validateSchema` for backward compatibility.

## Build

```bash
npm install
npm run build   # Compiles TypeScript to dist/
```

## Project Layout

```
src/
  ProviderAPISchema.ts  # Types, validation, normalizers
  index.ts              # Public exports
examples/
  openai-adapter.ts     # End-to-end schema + normalization example
test/
  ProviderAPISchema.test.ts  # 18 tests across both contract shapes
.github/
  workflows/ci.yml      # CI: lint → build → test
```

See [API_REFERENCE.md](./API_REFERENCE.md) for full type and function documentation.
See [CHANGELOG.md](./CHANGELOG.md) for release history.

## Versioning

Follows semantic versioning.

Breaking changes only in major versions.

New optional fields may be added in minor versions.

## Development commands

```bash
npm run build   # Compile TypeScript → dist/
npm run lint    # ESLint
npm test        # Vitest
```

The project includes a local pre-commit hook when working in a checked-out clone, but that hook is not repository-tracked and is not portable to fresh clones.
CI runs the same sequence on every push via `.github/workflows/ci.yml`.

`validateSchema()` is intentionally non-throwing: malformed runtime input returns a deterministic list of validation errors instead of crashing.

## License

This project is licensed under the GNU Affero General Public License v3.0 (AGPL-3.0-only). See LICENSE. Commercial licenses that waive the AGPL obligations are available — contact ca570-code on GitHub.
