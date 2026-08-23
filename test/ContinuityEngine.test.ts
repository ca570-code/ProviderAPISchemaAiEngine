import { describe, expect, it } from "vitest";
import {
  createContinuityReceipt,
  evaluateFailoverPlan,
  type FailoverPlan,
  type ProviderAPISchema,
} from "../src/index";

const providers: ProviderAPISchema[] = [
  {
    provider_id: "azure",
    provider_name: "Azure",
    api_version: "2026-01-01",
    capabilities: {
      input_formats: ["json"],
      output_formats: ["json"],
      max_payload_size_mb: 10,
      supports_streaming: true,
      latency_profile_ms: 100,
    },
    authentication: { type: "oauth2", required_fields: ["client_id"] },
    endpoints: {
      inference: "https://azure.example/inference",
      healthcheck: "https://azure.example/health",
    },
    normalization_contract: {
      input_mapping: {},
      output_mapping: {},
      refusal_behavior: "http_4xx_json_body",
      safety_alignment: "governed",
    },
    constraints: { rate_limits_per_min: 100, concurrency_limit: 20 },
  },
  {
    provider_id: "aws",
    provider_name: "AWS",
    api_version: "2026-01-01",
    capabilities: {
      input_formats: ["json"],
      output_formats: ["json"],
      max_payload_size_mb: 10,
      supports_streaming: true,
      latency_profile_ms: 100,
    },
    authentication: { type: "custom", required_fields: ["role"] },
    endpoints: {
      inference: "https://aws.example/inference",
      healthcheck: "https://aws.example/health",
    },
    normalization_contract: {
      input_mapping: {},
      output_mapping: {},
      refusal_behavior: "http_4xx_json_body",
      safety_alignment: "governed",
    },
    constraints: { rate_limits_per_min: 100, concurrency_limit: 20 },
  },
];

function validPlan(): FailoverPlan {
  return {
    plan_id: "plan-001",
    workload_id: "workload-001",
    source: { provider_id: "azure", region: "eastus", capability_id: "inference" },
    destination: { provider_id: "aws", region: "us-east-1", capability_id: "inference" },
    continuity: {
      class: "L1",
      description: "Zero acknowledged-write loss",
      requires_zero_acknowledged_write_loss: true,
      max_rpo_seconds: 0,
    },
    checkpoint: {
      checkpoint_id: "checkpoint-001",
      state_hash: "sha256:abc123",
      sequence: "42",
      captured_at: "2026-08-21T16:00:00Z",
    },
    checks: [
      { name: "destination-readiness", state: "PASS", evidence_ref: "evidence://readiness/1" },
      { name: "state-equivalence", state: "PASS", evidence_ref: "evidence://state/1" },
      { name: "replication-lag", state: "PASS", evidence_ref: "evidence://lag/1" },
    ],
    source_authority: "SERVE",
    destination_authority: "STANDBY",
    authorization: {
      authorized_by: "operator:alice",
      authorized_at: "2026-08-21T16:01:00Z",
      transition: "SERVE(azure/eastus)->SERVE(aws/us-east-1)",
    },
  };
}

describe("evaluateFailoverPlan", () => {
  it("passes a fully verified and explicitly authorized cross-provider transition", () => {
    expect(evaluateFailoverPlan(validPlan(), providers)).toEqual({
      state: "PASS",
      executable: true,
      reasons: [],
    });
  });

  it("fails closed when a verification check is unresolved", () => {
    const plan = validPlan();
    plan.checks[1] = { name: "state-equivalence", state: "UNRESOLVED" };

    const decision = evaluateFailoverPlan(plan, providers);
    expect(decision.state).toBe("UNRESOLVED");
    expect(decision.executable).toBe(false);
  });

  it("rejects execution without explicit operator authorization", () => {
    const plan = validPlan();
    delete plan.authorization;

    const decision = evaluateFailoverPlan(plan, providers);
    expect(decision.state).toBe("FAIL");
    expect(decision.executable).toBe(false);
    expect(decision.reasons).toContain("Explicit failover authorization is required.");
  });

  it("rejects an unregistered destination provider", () => {
    const plan = validPlan();
    plan.destination.provider_id = "unknown-provider";

    const decision = evaluateFailoverPlan(plan, providers);
    expect(decision.state).toBe("UNRESOLVED");
    expect(decision.executable).toBe(false);
  });
});

describe("createContinuityReceipt", () => {
  it("records the governed authority transfer after a PASS decision", () => {
    const receipt = createContinuityReceipt(
      validPlan(),
      providers,
      "receipt-001",
      "2026-08-21T16:02:00Z"
    );

    expect(receipt.source_authority_before).toBe("SERVE");
    expect(receipt.destination_authority_before).toBe("STANDBY");
    expect(receipt.source_authority_after).toBe("REVOKED");
    expect(receipt.destination_authority_after).toBe("SERVE");
    expect(receipt.continuity_class).toBe("L1");
    expect(receipt.checkpoint_state_hash).toBe("sha256:abc123");
  });

  it("does not emit a receipt for a non-executable plan", () => {
    const plan = validPlan();
    plan.checks[0] = { name: "destination-readiness", state: "FAIL" };

    expect(() =>
      createContinuityReceipt(plan, providers, "receipt-002", "2026-08-21T16:02:00Z")
    ).toThrow(/not executable/);
  });
});
