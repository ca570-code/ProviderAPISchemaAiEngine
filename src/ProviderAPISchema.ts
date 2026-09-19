/**
 * Core types and classes for defining Provider API Schemas.
 */

const FIELD_TYPES = new Set(["string", "number", "boolean", "object", "array"]);
const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
const DANGEROUS_KEYS = new Set(["__proto__", "prototype", "constructor"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(obj: unknown, key: string): boolean {
  return isRecord(obj) && Object.prototype.hasOwnProperty.call(obj, key);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidUrl(value: unknown): value is string {
  if (!isNonEmptyString(value)) return false;

  try {
    new globalThis.URL(value);
    return true;
  } catch {
    return false;
  }
}

function isDangerousTarget(value: string): boolean {
  return value.length > 0 && DANGEROUS_KEYS.has(value);
}

function looksLikeModernSchema(value: unknown): boolean {
  if (!isRecord(value)) return false;

  return [
    "provider_id",
    "provider_name",
    "api_version",
    "capabilities",
    "authentication",
    "normalization_contract",
    "constraints",
  ].some((key) => hasOwn(value, key));
}

function looksLikeLegacySchema(value: unknown): boolean {
  if (!isRecord(value)) return false;

  return ["name", "version", "baseUrl", "description", "endpoints"].some((key) => hasOwn(value, key));
}

function validateMappingObject(
  mapping: unknown,
  path: string,
  errors: string[]
): void {
  if (!isRecord(mapping)) {
    errors.push(`${path} must be an object.`);
    return;
  }

  const seenTargets = new Set<string>();

  for (const [source, target] of Object.entries(mapping)) {
    if (!isNonEmptyString(source)) {
      errors.push(`${path} contains an empty key.`);
      continue;
    }

    if (!isNonEmptyString(target)) {
      errors.push(`${path}.${source} must map to a non-empty string.`);
      continue;
    }

    if (isDangerousTarget(target)) {
      errors.push(`${path}.${source} maps to a dangerous property name (${target}).`);
      continue;
    }

    if (seenTargets.has(target)) {
      errors.push(`${path} contains duplicate target '${target}'.`);
      continue;
    }

    seenTargets.add(target);
  }
}

function validateFieldSchema(field: unknown, path: string, seen = new WeakSet<object>()): string[] {
  const errors: string[] = [];

  if (!isRecord(field)) {
    return [`Field '${path}' must be an object.`];
  }

  if (seen.has(field)) {
    return [`Field '${path}' contains a cyclic definition.`];
  }

  seen.add(field);

  if (!isNonEmptyString(field.type)) {
    errors.push(`Field '${path}' must define a valid type.`);
    return errors;
  }

  if (!FIELD_TYPES.has(field.type)) {
    errors.push(`Field '${path}' has an unsupported type '${String(field.type)}'.`);
    return errors;
  }

  if (field.required !== undefined && typeof field.required !== "boolean") {
    errors.push(`Field '${path}.required' must be a boolean.`);
  }

  if (field.description !== undefined && typeof field.description !== "string") {
    errors.push(`Field '${path}.description' must be a string.`);
  }

  if (field.type === "array") {
    if (!isRecord(field.items)) {
      errors.push(`Field '${path}.items' must be defined for array fields.`);
      return errors;
    }

    return errors.concat(validateFieldSchema(field.items, `${path}.items`, seen));
  }

  if (field.type === "object") {
    if (!isRecord(field.properties)) {
      errors.push(`Field '${path}.properties' must be defined for object fields.`);
      return errors;
    }

    for (const [propertyName, propertyValue] of Object.entries(field.properties)) {
      errors.push(...validateFieldSchema(propertyValue, `${path}.properties.${propertyName}`, seen));
    }
  }

  return errors;
}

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

function validateModernSchema(schema: unknown): string[] {
  const errors: string[] = [];

  if (!isRecord(schema)) {
    return ["Schema must be an object."];
  }

  const capabilities = schema.capabilities as Record<string, unknown> | undefined;
  const authentication = schema.authentication as Record<string, unknown> | undefined;
  const endpoints = schema.endpoints as Record<string, unknown> | undefined;
  const normalizationContract = schema.normalization_contract as Record<string, unknown> | undefined;
  const constraints = schema.constraints as Record<string, unknown> | undefined;

  if (!isNonEmptyString(schema.provider_id)) errors.push("Schema must have a provider_id.");
  if (!isNonEmptyString(schema.provider_name)) errors.push("Schema must have a provider_name.");
  if (!isNonEmptyString(schema.api_version)) errors.push("Schema must have an api_version.");

  if (!isRecord(capabilities)) {
    errors.push("Schema must define capabilities.");
  } else {
    const inputFormats = capabilities.input_formats as unknown[] | undefined;
    const outputFormats = capabilities.output_formats as unknown[] | undefined;

    if (!Array.isArray(inputFormats) || inputFormats.some((entry) => typeof entry !== "string" || entry.trim().length === 0)) {
      errors.push("capabilities.input_formats must be an array of non-empty strings.");
    }

    if (!Array.isArray(outputFormats) || outputFormats.some((entry) => typeof entry !== "string" || entry.trim().length === 0)) {
      errors.push("capabilities.output_formats must be an array of non-empty strings.");
    }

    if (typeof capabilities.max_payload_size_mb !== "number" || !Number.isFinite(capabilities.max_payload_size_mb) || capabilities.max_payload_size_mb <= 0) {
      errors.push("capabilities.max_payload_size_mb must be a positive number.");
    }

    if (typeof capabilities.supports_streaming !== "boolean") {
      errors.push("capabilities.supports_streaming must be a boolean.");
    }

    if (typeof capabilities.latency_profile_ms !== "number" || !Number.isFinite(capabilities.latency_profile_ms) || capabilities.latency_profile_ms < 0) {
      errors.push("capabilities.latency_profile_ms must be a non-negative number.");
    }
  }

  if (!isRecord(authentication)) {
    errors.push("Schema must define authentication.");
  } else {
    const authType = authentication.type;
    const requiredFields = authentication.required_fields as unknown[] | undefined;

    if (!isNonEmptyString(authType) || !["api_key", "oauth2", "custom"].includes(authType)) {
      errors.push("Schema must define authentication.type.");
    }

    if (!Array.isArray(requiredFields) || requiredFields.some((field) => typeof field !== "string" || field.trim().length === 0)) {
      errors.push("authentication.required_fields must be an array of non-empty strings.");
    }
  }

  if (!isRecord(endpoints)) {
    errors.push("Schema endpoints must be an object.");
  } else {
    if (!isNonEmptyString(endpoints.inference)) {
      errors.push("Schema endpoints must include inference.");
    } else if (!isValidUrl(endpoints.inference)) {
      errors.push("Schema endpoints must include a valid inference URL.");
    }

    if (!isNonEmptyString(endpoints.healthcheck)) {
      errors.push("Schema endpoints must include healthcheck.");
    } else if (!isValidUrl(endpoints.healthcheck)) {
      errors.push("Schema endpoints must include a valid healthcheck URL.");
    }
  }

  if (!isRecord(normalizationContract)) {
    errors.push("Schema must define a normalization_contract.");
  } else {
    if (!isNonEmptyString(normalizationContract.refusal_behavior)) {
      errors.push("normalization_contract.refusal_behavior must be a non-empty string.");
    }

    if (!isNonEmptyString(normalizationContract.safety_alignment)) {
      errors.push("normalization_contract.safety_alignment must be a non-empty string.");
    }

    validateMappingObject(normalizationContract.input_mapping, "normalization_contract.input_mapping", errors);
    validateMappingObject(normalizationContract.output_mapping, "normalization_contract.output_mapping", errors);
  }

  if (!isRecord(constraints)) {
    errors.push("Schema must define constraints.");
  } else {
    if (typeof constraints.rate_limits_per_min !== "number" || !Number.isFinite(constraints.rate_limits_per_min) || constraints.rate_limits_per_min < 0) {
      errors.push("constraints.rate_limits_per_min must be a non-negative number.");
    }

    if (typeof constraints.concurrency_limit !== "number" || !Number.isFinite(constraints.concurrency_limit) || constraints.concurrency_limit < 0) {
      errors.push("constraints.concurrency_limit must be a non-negative number.");
    }

    if (constraints.region_restrictions !== undefined) {
      const regions = constraints.region_restrictions as unknown[] | undefined;
      if (!Array.isArray(regions) || regions.some((region) => typeof region !== "string" || region.trim().length === 0)) {
        errors.push("constraints.region_restrictions must be an array of non-empty strings.");
      }
    }
  }

  return errors;
}

function validateLegacySchema(schema: unknown): string[] {
  const errors: string[] = [];

  if (!isRecord(schema)) {
    return ["Schema must be an object."];
  }

  if (!isNonEmptyString(schema.name)) errors.push("Schema must have a name.");
  if (!isNonEmptyString(schema.version)) errors.push("Schema must have a version.");
  if (!isNonEmptyString(schema.baseUrl)) errors.push("Schema must have a baseUrl.");

  const endpoints = schema.endpoints as unknown[] | undefined;
  if (!Array.isArray(endpoints) || endpoints.length === 0) {
    errors.push("Schema must define at least one endpoint.");
    return errors;
  }

  for (const [index, endpoint] of endpoints.entries()) {
    if (!isRecord(endpoint)) {
      errors.push(`Endpoint at index ${index} must be an object.`);
      continue;
    }

    const path = isNonEmptyString(endpoint.path) ? endpoint.path : "";
    if (!isNonEmptyString(endpoint.path)) {
      errors.push("Each endpoint must have a path.");
    }

    if (!isNonEmptyString(endpoint.method)) {
      errors.push(`Endpoint '${path || index}' must have a method.`);
    } else if (!HTTP_METHODS.has(endpoint.method)) {
      errors.push(`Endpoint '${path || index}' has an unsupported method '${String(endpoint.method)}'.`);
    }

    const requestBody = endpoint.requestBody as Record<string, unknown> | undefined;
    if (endpoint.requestBody !== undefined && endpoint.requestBody !== null) {
      if (!isRecord(requestBody)) {
        errors.push(`Endpoint '${path || index}' requestBody must be an object.`);
      } else {
        for (const [bodyKey, field] of Object.entries(requestBody)) {
          errors.push(...validateFieldSchema(field, `Endpoint '${path || index}'.requestBody.${bodyKey}`));
        }
      }
    }

    const responseBody = endpoint.responseBody as Record<string, unknown> | undefined;
    if (endpoint.responseBody !== undefined && endpoint.responseBody !== null) {
      if (!isRecord(responseBody)) {
        errors.push(`Endpoint '${path || index}' responseBody must be an object.`);
      } else {
        for (const [bodyKey, field] of Object.entries(responseBody)) {
          errors.push(...validateFieldSchema(field, `Endpoint '${path || index}'.responseBody.${bodyKey}`));
        }
      }
    }

    const headers = endpoint.headers as Record<string, unknown> | undefined;
    if (endpoint.headers !== undefined && endpoint.headers !== null) {
      if (!isRecord(headers)) {
        errors.push(`Endpoint '${path || index}' headers must be an object.`);
      } else {
        for (const [headerName, headerValue] of Object.entries(headers)) {
          if (!isNonEmptyString(headerValue)) {
            errors.push(`Endpoint '${path || index}' header '${headerName}' must be a non-empty string.`);
          }
        }
      }
    }
  }

  return errors;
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
  const mapping = isRecord(contract?.input_mapping) ? contract.input_mapping : {};
  const mappedTargets = new Set<string>();

  for (const [, mapped] of Object.entries(mapping)) {
    if (!isNonEmptyString(mapped) || isDangerousTarget(mapped)) {
      continue;
    }

    mappedTargets.add(mapped);
  }

  for (const [key, value] of Object.entries(raw)) {
    if (isDangerousTarget(key)) {
      continue;
    }

    const mapped = Object.prototype.hasOwnProperty.call(mapping, key) ? mapping[key] : undefined;
    if (mapped !== undefined) {
      if (!isNonEmptyString(mapped) || isDangerousTarget(mapped)) {
        continue;
      }

      result[mapped] = value;
      continue;
    }

    if (mappedTargets.has(key)) {
      continue;
    }

    result[key] = value;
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
  const mapping = isRecord(contract?.output_mapping) ? contract.output_mapping : {};
  const mappedTargets = new Set<string>();

  for (const [, mapped] of Object.entries(mapping)) {
    if (!isNonEmptyString(mapped) || isDangerousTarget(mapped)) {
      continue;
    }

    mappedTargets.add(mapped);
  }

  for (const [key, value] of Object.entries(raw)) {
    if (isDangerousTarget(key)) {
      continue;
    }

    const mapped = Object.prototype.hasOwnProperty.call(mapping, key) ? mapping[key] : undefined;
    if (mapped !== undefined) {
      if (!isNonEmptyString(mapped) || isDangerousTarget(mapped)) {
        continue;
      }

      result[mapped] = value;
      continue;
    }

    if (mappedTargets.has(key)) {
      continue;
    }

    result[key] = value;
  }

  return result;
}

/** Validates that a schema object satisfies minimum required fields. */
export function validateSchema(schema: ProviderAPISchemaDefinition | ProviderAPISchema): string[] {
  if (!isRecord(schema)) {
    return ["Schema must be an object."];
  }

  if (looksLikeModernSchema(schema)) {
    return validateModernSchema(schema);
  }

  if (looksLikeLegacySchema(schema) || Array.isArray(schema.endpoints)) {
    return validateLegacySchema(schema);
  }

  return [
    "Schema must match either the ProviderAPISchema or ProviderAPISchemaDefinition shape.",
  ];
}
