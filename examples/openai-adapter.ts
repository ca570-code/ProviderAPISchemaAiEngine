/**
 * Minimal example: wiring a ProviderAPISchema for OpenAI-compatible endpoints.
 *
 * This file is for illustration only and is not included in the published dist/.
 * Run with: npx tsx examples/openai-adapter.ts
 */

import {
  type ProviderAPISchema,
  validateSchema,
  normalizeInput,
  normalizeOutput,
} from "../src/index.js";

// 1. Define the schema for an OpenAI-compatible provider
const openAISchema: ProviderAPISchema = {
  provider_id: "openai",
  provider_name: "OpenAI",
  api_version: "2024-02-01",
  schema_version: "1.0.0",
  capabilities: {
    input_formats: ["json"],
    output_formats: ["json"],
    max_payload_size_mb: 20,
    supports_streaming: true,
    latency_profile_ms: 800,
  },
  authentication: {
    type: "api_key",
    required_fields: ["api_key"],
  },
  endpoints: {
    inference: "https://api.openai.com/v1/chat/completions",
    healthcheck: "https://api.openai.com/v1/models",
    metadata: "https://api.openai.com/v1/models",
  },
  normalization_contract: {
    // Platform field names → OpenAI field names
    input_mapping: {
      prompt: "content",
      system_prompt: "system",
      max_tokens: "max_tokens",
    },
    // OpenAI field names → Platform field names
    output_mapping: {
      content: "reply",
      finish_reason: "stop_reason",
      usage: "token_usage",
    },
    refusal_behavior: "http_4xx_json_body",
    safety_alignment: "OpenAI usage policy v4",
  },
  constraints: {
    rate_limits_per_min: 500,
    concurrency_limit: 50,
    region_restrictions: ["us", "eu"],
  },
};

// 2. Validate before using
const errors = validateSchema(openAISchema);
if (errors.length > 0) {
  console.error("Schema invalid:", errors);
  process.exit(1);
}

// 3. Normalize a platform payload before sending to OpenAI
const platformPayload = {
  prompt: "Explain determinism in one sentence.",
  max_tokens: 100,
};
const providerPayload = normalizeInput(platformPayload, openAISchema.normalization_contract);
console.log("Provider payload:", providerPayload);
// { content: "Explain determinism in one sentence.", max_tokens: 100 }

// 4. Normalize the provider response back to platform fields
const providerResponse = {
  content: "Determinism means every event is causally determined by prior events and natural laws.",
  finish_reason: "stop",
  usage: { prompt_tokens: 12, completion_tokens: 16 },
};
const platformResponse = normalizeOutput(providerResponse, openAISchema.normalization_contract);
console.log("Platform response:", platformResponse);
// { reply: "...", stop_reason: "stop", token_usage: { ... } }
