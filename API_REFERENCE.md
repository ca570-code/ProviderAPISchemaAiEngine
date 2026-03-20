# API Reference

## `ProviderAPISchema`

Top-level contract every provider adapter must implement.

### Fields

- `provider_id: string`
- `provider_name: string`
- `api_version: string`

- `capabilities: ProviderCapabilities`
- `authentication: ProviderAuthentication`
- `endpoints: ProviderEndpoints`
- `normalization_contract: ProviderNormalizationContract`
- `constraints: ProviderConstraints`

See inline TypeScript docs in `src/ProviderAPISchema.ts` for full detail.

## Supporting Types

- `ProviderCapabilities`
- `ProviderAuthentication`
- `AuthType`
- `ProviderEndpoints`
- `ProviderNormalizationContract`
- `ProviderConstraints`

## `validateSchema(schema)`

Validates both supported contract shapes:

- `ProviderAPISchema`
- `ProviderAPISchemaDefinition` (legacy)

Returns `string[]` where an empty array means valid schema.
