import { describe, expect, it } from "vitest";
import {
  validateSchema,
  normalizeInput,
  normalizeOutput,
  type ProviderAPISchema,
  type ProviderAPISchemaDefinition,
  type ProviderNormalizationContract,
} from "../src/index";

// ---------------------------------------------------------------------------
// ProviderAPISchema (primary contract)
// ---------------------------------------------------------------------------

describe("validateSchema — ProviderAPISchema", () => {
  const valid: ProviderAPISchema = {
    provider_id: "example-provider",
    provider_name: "Example Provider",
    api_version: "2026-03-19",
    capabilities: {
      input_formats: ["json"],
      output_formats: ["json"],
      max_payload_size_mb: 5,
      supports_streaming: false,
      latency_profile_ms: 200,
    },
    authentication: {
      type: "api_key",
      required_fields: ["api_key"],
    },
    endpoints: {
      inference: "https://api.example.com/inference",
      healthcheck: "https://api.example.com/health",
    },
    normalization_contract: {
      input_mapping: { prompt: "input" },
      output_mapping: { output: "completion" },
      refusal_behavior: "http_4xx_json_body",
      safety_alignment: "default",
    },
    constraints: {
      rate_limits_per_min: 60,
      concurrency_limit: 10,
    },
  };

  // 1a — valid case
  it("returns no errors for a fully valid schema", () => {
    expect(validateSchema(valid)).toEqual([]);
  });

  // 1c — specific error messages for top-level scalar fields
  it("reports specific errors for missing provider_id, provider_name, api_version", () => {
    const errors = validateSchema({
      ...valid,
      provider_id: "",
      provider_name: "",
      api_version: "",
    });
    expect(errors).toContain("Schema must have a provider_id.");
    expect(errors).toContain("Schema must have a provider_name.");
    expect(errors).toContain("Schema must have an api_version.");
  });

  // 1b — missing sub-objects
  it("reports error when capabilities is absent", () => {
    const { capabilities: _capabilities, ...rest } = valid;
    const errors = validateSchema(rest as unknown as ProviderAPISchema);
    expect(errors).toContain("Schema must define capabilities.");
  });

  it("reports error when normalization_contract is absent", () => {
    const { normalization_contract: _normalizationContract, ...rest } = valid;
    const errors = validateSchema(rest as unknown as ProviderAPISchema);
    expect(errors).toContain("Schema must define a normalization_contract.");
  });

  it("reports error when constraints is absent", () => {
    const { constraints: _constraints, ...rest } = valid;
    const errors = validateSchema(rest as unknown as ProviderAPISchema);
    expect(errors).toContain("Schema must define constraints.");
  });

  // 1c — specific endpoint and auth errors
  it("reports specific errors for missing inference and healthcheck endpoints", () => {
    const errors = validateSchema({
      ...valid,
      endpoints: { inference: "", healthcheck: "" },
    });
    expect(errors).toContain("Schema endpoints must include inference.");
    expect(errors).toContain("Schema endpoints must include healthcheck.");
  });

  it("reports specific error for missing authentication.type", () => {
    const errors = validateSchema({
      ...valid,
      authentication: { type: "" as "api_key", required_fields: [] },
    });
    expect(errors).toContain("Schema must define authentication.type.");
  });
});

// ---------------------------------------------------------------------------
// ProviderAPISchemaDefinition (legacy contract)
// ---------------------------------------------------------------------------

describe("validateSchema — ProviderAPISchemaDefinition (legacy)", () => {
  const valid: ProviderAPISchemaDefinition = {
    name: "Legacy Provider",
    version: "1.0",
    baseUrl: "https://legacy.example.com",
    endpoints: [
      { path: "/infer", method: "POST" },
    ],
  };

  // 1a — valid legacy case
  it("returns no errors for a fully valid legacy schema", () => {
    expect(validateSchema(valid)).toEqual([]);
  });

  // 1a — missing required legacy fields
  it("reports specific errors for missing name, version, baseUrl", () => {
    const errors = validateSchema({ ...valid, name: "", version: "", baseUrl: "" });
    expect(errors).toContain("Schema must have a name.");
    expect(errors).toContain("Schema must have a version.");
    expect(errors).toContain("Schema must have a baseUrl.");
  });

  it("reports error when endpoints array is empty", () => {
    const errors = validateSchema({ ...valid, endpoints: [] });
    expect(errors).toContain("Schema must define at least one endpoint.");
  });

  // 1b — partial endpoint objects
  it("reports error when an endpoint is missing a path", () => {
    const errors = validateSchema({
      ...valid,
      endpoints: [{ path: "", method: "GET" }],
    });
    expect(errors).toContain("Each endpoint must have a path.");
  });

  it("reports error when an endpoint is missing a method", () => {
    const errors = validateSchema({
      ...valid,
      endpoints: [{ path: "/infer", method: "" as "POST" }],
    });
    expect(errors).toContain("Endpoint '/infer' must have a method.");
  });
});

// ---------------------------------------------------------------------------
// normalizeInput / normalizeOutput
// ---------------------------------------------------------------------------

describe("normalizeInput", () => {
  const contract: ProviderNormalizationContract = {
    input_mapping: { prompt: "input", temperature: "temp" },
    output_mapping: {},
    refusal_behavior: "http_4xx_json_body",
    safety_alignment: "default",
  };

  it("remaps keys according to input_mapping", () => {
    expect(normalizeInput({ prompt: "hello", temperature: 0.7 }, contract)).toEqual({
      input: "hello",
      temp: 0.7,
    });
  });

  it("passes through keys not in input_mapping unchanged", () => {
    expect(normalizeInput({ prompt: "hi", stream: true }, contract)).toEqual({
      input: "hi",
      stream: true,
    });
  });

  it("returns empty object for empty input", () => {
    expect(normalizeInput({}, contract)).toEqual({});
  });
});

describe("normalizeOutput", () => {
  const contract: ProviderNormalizationContract = {
    input_mapping: {},
    output_mapping: { output: "completion", tokens: "usage_tokens" },
    refusal_behavior: "http_4xx_json_body",
    safety_alignment: "default",
  };

  it("remaps keys according to output_mapping", () => {
    expect(normalizeOutput({ output: "world", tokens: 42 }, contract)).toEqual({
      completion: "world",
      usage_tokens: 42,
    });
  });

  it("passes through keys not in output_mapping unchanged", () => {
    expect(normalizeOutput({ output: "x", latency_ms: 100 }, contract)).toEqual({
      completion: "x",
      latency_ms: 100,
    });
  });

  it("returns empty object for empty output", () => {
    expect(normalizeOutput({}, contract)).toEqual({});
  });
});

describe("validateSchema — malformed runtime input", () => {
  it("returns deterministic, non-throwing errors for malformed shapes", () => {
    expect(() => validateSchema(null as unknown as ProviderAPISchema)).not.toThrow();
    expect(validateSchema(null as unknown as ProviderAPISchema)).toEqual(["Schema must be an object."]);
    expect(validateSchema([] as unknown as ProviderAPISchemaDefinition)).toEqual(["Schema must be an object."]);
  });

  it("rejects malformed modern schemas and dangerous mapping targets", () => {
    const errors = validateSchema({
      provider_id: "example-provider",
      provider_name: "Example Provider",
      api_version: "2026-03-19",
      capabilities: {
        input_formats: "json" as unknown as string[],
        output_formats: ["json"],
        max_payload_size_mb: -1,
        supports_streaming: "yes" as unknown as boolean,
        latency_profile_ms: -5,
      },
      authentication: {
        type: "bogus" as "api_key",
        required_fields: ["api_key"],
      },
      endpoints: null as unknown as { inference: string; healthcheck: string },
      normalization_contract: {
        input_mapping: { prompt: "__proto__" },
        output_mapping: { output: "completion", completion: "completion" },
        refusal_behavior: "",
        safety_alignment: "default",
      },
      constraints: {
        rate_limits_per_min: -2,
        concurrency_limit: -1,
      },
    } as unknown as ProviderAPISchema);

    expect(errors).toContain("capabilities.input_formats must be an array of non-empty strings.");
    expect(errors).toContain("capabilities.max_payload_size_mb must be a positive number.");
    expect(errors).toContain("capabilities.supports_streaming must be a boolean.");
    expect(errors).toContain("Schema must define authentication.type.");
    expect(errors).toContain("Schema endpoints must be an object.");
    expect(errors).toContain("normalization_contract.input_mapping.prompt maps to a dangerous property name (__proto__).");
    expect(errors).toContain("normalization_contract.output_mapping contains duplicate target 'completion'.");
  });
});

describe("validateSchema — legacy field validation", () => {
  it("recursively validates requestBody and responseBody field structures", () => {
    const errors = validateSchema({
      name: "Legacy Provider",
      version: "1.0",
      baseUrl: "https://legacy.example.com",
      endpoints: [{
        path: "/infer",
        method: "POST",
        requestBody: {
          payload: {
            type: "object",
            properties: {
              nested: {
                type: "array",
                items: "invalid" as unknown as { type: "string" },
              },
            },
          },
        },
      }],
    } satisfies ProviderAPISchemaDefinition);

    expect(errors).toContain("Field 'Endpoint '/infer'.requestBody.payload.properties.nested.items' must be defined for array fields.");
  });
});

describe("normalizeInput / normalizeOutput collision behavior", () => {
  it("gives mapped keys precedence over pass-through keys and ignores dangerous targets", () => {
    const inputContract: ProviderNormalizationContract = {
      input_mapping: { prompt: "input" },
      output_mapping: { output: "completion" },
      refusal_behavior: "http_4xx_json_body",
      safety_alignment: "default",
    };

    expect(normalizeInput({ prompt: "hello", input: "fallback", __proto__: "bad" }, inputContract)).toEqual({
      input: "hello",
    });

    expect(normalizeOutput({ output: "world", completion: "fallback", __proto__: "bad" }, inputContract)).toEqual({
      completion: "world",
    });
  });
});
