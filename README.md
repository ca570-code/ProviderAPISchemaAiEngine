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
npm install @your-scope/provider-api-schema
# or
yarn add @your-scope/provider-api-schema
```

## Usage

```typescript
import { ProviderAPISchema, validateSchema } from "@your-scope/provider-api-schema";

const schema: ProviderAPISchema = {
  provider_id: "example-provider",
  provider_name: "Example Provider",
  api_version: "2026-03-19",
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
  ProviderAPISchema.ts  # Core types and validation
  index.ts              # Public exports
```

See [API_REFERENCE.md](./API_REFERENCE.md) for full type and function documentation.

## Versioning

Follows semantic versioning.

Breaking changes only in major versions.

New optional fields may be added in minor versions.

## End-of-day completion checklist

- [x] Initialize repo: `git init`
- [x] Add files above
- [x] Run `npm init -y` then adjust `package.json` as shown
- [x] Install dev deps: `typescript`, `eslint`, `vitest` (optional)
- [x] Run `npm run build` -> verify `dist/`
- [x] Commit: `git commit -am "feat: initial ProviderAPISchema export"`
- [ ] Push to remote (GitHub, etc.)

## License

MIT
