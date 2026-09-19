# API Reference

## `ProviderAPISchema`

Top-level contract every provider adapter must implement.

### Fields

| Field | Type | Required | Description |
|---|---|---|---|
| `provider_id` | `string` | yes | Unique, stable identifier for the provider |
| `provider_name` | `string` | yes | Human-readable display name |
| `api_version` | `string` | yes | Provider API version string |
| `schema_version` | `string` | no | Optional semver string for runtime contract discrimination |
| `capabilities` | `ProviderCapabilities` | yes | Input/output formats, streaming, payload limits |
| `authentication` | `ProviderAuthentication` | yes | Auth type and required credential fields |
| `endpoints` | `ProviderEndpoints` | yes | Inference and healthcheck URLs |
| `normalization_contract` | `ProviderNormalizationContract` | yes | Field mapping and refusal behavior |
| `constraints` | `ProviderConstraints` | yes | Rate limits, concurrency, region restrictions |

---

## Supporting Types

### `ProviderCapabilities`

| Field | Type | Description |
|---|---|---|
| `input_formats` | `string[]` | e.g. `["json", "text"]` |
| `output_formats` | `string[]` | e.g. `["json"]` |
| `max_payload_size_mb` | `number` | Maximum accepted payload size |
| `supports_streaming` | `boolean` | Whether the provider supports streaming responses |
| `latency_profile_ms` | `number` | Typical response latency |

### `ProviderAuthentication`

| Field | Type | Description |
|---|---|---|
| `type` | `AuthType` | `"api_key"` \| `"oauth2"` \| `"custom"` |
| `required_fields` | `string[]` | Credential field names required at call time |

### `ProviderEndpoints`

| Field | Type | Required | Description |
|---|---|---|---|
| `inference` | `string` | yes | Full URL for inference requests |
| `healthcheck` | `string` | yes | Full URL for health checks |
| `metadata` | `string` | no | Optional metadata/introspection URL |

### `ProviderNormalizationContract`

| Field | Type | Description |
|---|---|---|
| `input_mapping` | `Record<string, string>` | Maps platform field names → provider field names |
| `output_mapping` | `Record<string, string>` | Maps provider field names → platform field names |
| `refusal_behavior` | `string` | How the provider signals a refusal, e.g. `"http_4xx_json_body"` |
| `safety_alignment` | `string` | Freeform description of provider safety policy |

### `ProviderConstraints`

| Field | Type | Required | Description |
|---|---|---|---|
| `rate_limits_per_min` | `number` | yes | Max requests per minute |
| `concurrency_limit` | `number` | yes | Max concurrent in-flight requests |
| `region_restrictions` | `string[]` | no | Regions where the provider is available |

### `ProviderAPISchemaDefinition` (legacy)

Simpler endpoint-list contract retained for backward compatibility.

| Field | Type | Required |
|---|---|---|
| `name` | `string` | yes |
| `version` | `string` | yes |
| `baseUrl` | `string` | yes |
| `description` | `string` | no |
| `endpoints` | `EndpointSchema[]` | yes (≥ 1) |

---

## Functions

### `validateSchema(schema)`

Validates both supported contract shapes without throwing on malformed runtime input.

```typescript
validateSchema(schema: ProviderAPISchemaDefinition | ProviderAPISchema): string[]
```

Returns `string[]`. Empty array means valid. Each entry is a deterministic, human-readable error message that identifies the failing field or nested structure.

**Checked fields — `ProviderAPISchema`:**
- `provider_id`, `provider_name`, `api_version` (non-empty strings)
- `capabilities` (required object with typed arrays, numeric bounds, boolean flag, and latency checks)
- `authentication.type` (must be one of `"api_key"`, `"oauth2"`, `"custom"`)
- `authentication.required_fields` (array of non-empty strings)
- `endpoints.inference`, `endpoints.healthcheck` (valid non-empty URL strings)
- `normalization_contract` (mapping validation, non-empty refusal/safety fields, dangerous-key guardrails)
- `constraints` (numeric bounds and optional region restrictions)

**Checked fields — `ProviderAPISchemaDefinition`:**
- `name`, `version`, `baseUrl` (non-empty strings)
- `endpoints` (array, ≥ 1 element)
- each endpoint: `path`, `method`, and supported HTTP method values
- recursive validation for `requestBody` / `responseBody` field trees, including nested `object` and `array` definitions

The legacy recursive `FieldSchema` rules are intentionally strict: object fields require `properties`, array fields require `items`, and invalid/null definitions produce deterministic errors instead of crashes.

---

### `normalizeInput(raw, contract)`

Remaps a raw platform payload to provider field names using `contract.input_mapping`.
Keys absent from the mapping are passed through unchanged.

```typescript
normalizeInput(
  raw: Record<string, unknown>,
  contract: ProviderNormalizationContract
): Record<string, unknown>
```

**Example:**
```typescript
normalizeInput(
  { prompt: "Hello", temperature: 0.7 },
  { input_mapping: { prompt: "input" }, ... }
);
// → { input: "Hello", temperature: 0.7 }
```

---

### `normalizeOutput(raw, contract)`

Remaps a raw provider response back to platform field names using `contract.output_mapping`.
Keys absent from the mapping are passed through unchanged.

```typescript
normalizeOutput(
  raw: Record<string, unknown>,
  contract: ProviderNormalizationContract
): Record<string, unknown>
```

**Example:**
```typescript
normalizeOutput(
  { output: "Hi there", tokens: 42 },
  { output_mapping: { output: "completion", tokens: "usage_tokens" }, ... }
);
// → { completion: "Hi there", usage_tokens: 42 }
```

---

## Schema Evolution Policy

### `schema_version` field

`ProviderAPISchema` carries an optional `schema_version?: string` field (semver).
Set it when you need runtime discrimination between contract revisions.

### Frozen fields (required on `ProviderAPISchema`)

The following fields are frozen — they cannot be renamed or removed without a **major version bump**
of this package:

| Field | Frozen since |
|---|---|
| `provider_id` | 1.0.0 |
| `provider_name` | 1.0.0 |
| `api_version` | 1.0.0 |
| `capabilities` | 1.0.0 |
| `authentication` | 1.0.0 |
| `endpoints` | 1.0.0 |
| `normalization_contract` | 1.0.0 |
| `constraints` | 1.0.0 |

### Extensible fields (optional on `ProviderAPISchema`)

Optional fields may be added in **minor version bumps**. Consumers must treat unknown optional fields as no-ops.

| Field | Added in | Notes |
|---|---|---|
| `schema_version` | 1.0.0 | Omit if unused — defaults to package version |
| `metadata` _(on `ProviderEndpoints`)_ | 1.0.0 | Optional metadata URL |
| `region_restrictions` _(on `ProviderConstraints`)_ | 1.0.0 | Optional allow-list |
| `description` _(on `ProviderAPISchemaDefinition`)_ | 1.0.0 | Legacy — optional |

### Versioning rules

| Change | Version bump |
|---|---|
| New **optional** field on any existing type | Minor |
| New **required** field on any existing type | **Major** |
| Rename or remove any field | **Major** |
| New exported type or function | Minor |
| Signature change on an existing function | **Major** |
