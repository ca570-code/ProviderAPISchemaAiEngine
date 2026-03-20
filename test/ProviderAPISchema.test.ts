import { describe, expect, it } from "vitest";
import { validateSchema, type ProviderAPISchema } from "../src/index";

describe("validateSchema", () => {
  it("returns no errors for a valid ProviderAPISchema", () => {
    const schema: ProviderAPISchema = {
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

    expect(validateSchema(schema)).toEqual([]);
  });

  it("returns errors for missing required ProviderAPISchema fields", () => {
    const invalid = {
      provider_id: "",
      provider_name: "",
      api_version: "",
      authentication: {},
      endpoints: {},
    };

    const errors = validateSchema(invalid as unknown as ProviderAPISchema);
    expect(errors.length).toBeGreaterThan(0);
  });
});
