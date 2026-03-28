/**
 * Core types and classes for defining Provider API Schemas.
 */

/** Allowed HTTP methods for an API endpoint. */
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

/** A single field in a request or response body. */
export interface FieldSchema {
  type: "string" | "number" | "boolean" | "object" | "array";
  description?: string;
  required?: boolean;
  items?: FieldSchema; // for array types
  properties?: Record<string, FieldSchema>; // for object types
}

/** Defines one endpoint exposed by a provider. */
export interface EndpointSchema {
  path: string;
  method: HttpMethod;
  description?: string;
  requestBody?: Record<string, FieldSchema>;
  responseBody?: Record<string, FieldSchema>;
  headers?: Record<string, string>;
}

/** Top-level schema describing a provider API. */
export interface ProviderAPISchemaDefinition {
  name: string;
  version: string;
  baseUrl: string;
  description?: string;
  endpoints: EndpointSchema[];
}

export interface ProviderCapabilities {
  input_formats: string[]; // e.g. ["json", "text"]
  output_formats: string[]; // e.g. ["json"]
  max_payload_size_mb: number;
  supports_streaming: boolean;
  latency_profile_ms: number; // typical latency
}

export type AuthType = "api_key" | "oauth2" | "custom";

export interface ProviderAuthentication {
  type: AuthType;
  required_fields: string[]; // e.g. ["api_key", "client_id"]
}

export interface ProviderEndpoints {
  inference: string; // required
  healthcheck: string; // required
  metadata?: string; // optional
}

export interface ProviderNormalizationContract {
  input_mapping: Record<string, string>; // platform_field -> provider_field
  output_mapping: Record<string, string>; // provider_field -> platform_field
  refusal_behavior: string; // e.g. "http_4xx_json_body"
  safety_alignment: string; // freeform description / enum later
}

export interface ProviderConstraints {
  rate_limits_per_min: number;
  concurrency_limit: number;
  region_restrictions?: string[]; // e.g. ["eu", "us"]
}

export interface ProviderAPISchema {
  provider_id: string; // unique, stable ID
  provider_name: string; // human-readable
  api_version: string; // provider API version

  capabilities: ProviderCapabilities;
  authentication: ProviderAuthentication;
  endpoints: ProviderEndpoints;
  normalization_contract: ProviderNormalizationContract;
  constraints: ProviderConstraints;
  schema_version?: string; // optional: semver of the schema contract itself, e.g. "1.0.0"
}

/**
 * Applies input_mapping to remap platform field names to provider field names.
 * Keys not present in the mapping are passed through unchanged.
 */
export function normalizeInput(
  raw: Record<string, unknown>,
  contract: ProviderNormalizationContract
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    const mapped = contract.input_mapping[key];
    result[mapped !== undefined ? mapped : key] = value;
  }
  return result;
}

/**
 * Applies output_mapping to remap provider field names back to platform field names.
 * Keys not present in the mapping are passed through unchanged.
 */
export function normalizeOutput(
  raw: Record<string, unknown>,
  contract: ProviderNormalizationContract
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    const mapped = contract.output_mapping[key];
    result[mapped !== undefined ? mapped : key] = value;
  }
  return result;
}

/** Validates that a schema object satisfies minimum required fields. */
export function validateSchema(schema: ProviderAPISchemaDefinition | ProviderAPISchema): string[] {
  const errors: string[] = [];

  if ("provider_id" in schema) {
    if (!schema.provider_id) errors.push("Schema must have a provider_id.");
    if (!schema.provider_name) errors.push("Schema must have a provider_name.");
    if (!schema.api_version) errors.push("Schema must have an api_version.");

    if (!schema.capabilities) errors.push("Schema must define capabilities.");
    if (!schema.normalization_contract) errors.push("Schema must define a normalization_contract.");
    if (!schema.constraints) errors.push("Schema must define constraints.");

    if (!schema.endpoints?.inference) errors.push("Schema endpoints must include inference.");
    if (!schema.endpoints?.healthcheck) errors.push("Schema endpoints must include healthcheck.");

    if (!schema.authentication?.type) errors.push("Schema must define authentication.type.");
  } else {
    if (!schema.name) errors.push("Schema must have a name.");
    if (!schema.version) errors.push("Schema must have a version.");
    if (!schema.baseUrl) errors.push("Schema must have a baseUrl.");
    if (!Array.isArray(schema.endpoints) || schema.endpoints.length === 0) {
      errors.push("Schema must define at least one endpoint.");
    }

    for (const ep of schema.endpoints ?? []) {
      if (!ep.path) errors.push("Each endpoint must have a path.");
      if (!ep.method) errors.push(`Endpoint '${ep.path}' must have a method.`);
    }
  }

  return errors;
}
