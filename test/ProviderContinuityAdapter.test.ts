import { describe, expect, it } from "vitest";
import {
  buildVerifiedFailoverPlan,
  createContinuityReceipt,
  evaluateCapabilityEquivalence,
  evaluateFailoverPlan,
  type ProviderAPISchema,
  type ProviderContinuityAdapter,
  type ProviderCheckpointSnapshot,
  type WorkloadContinuityContract,
} from "../src/index";

function schema(provider_id: string): ProviderAPISchema {
  return {
    provider_id,
    provider_name: provider_id.toUpperCase(),
    api_version: "2026-08-21",
    capabilities: {
      input_formats: ["json"],
      output_formats: ["json"],
      max_payload_size_mb: 10,
      supports_streaming: true,
      latency_profile_ms: 100,
    },
    authentication: { type: "custom", required_fields: ["credential"] },
    endpoints: {
      inference: `https://${provider_id}.example/inference`,
      healthcheck: `https://${provider_id}.example/health`,
    },
    normalization_contract: {
      input_mapping: {},
      output_mapping: {},
      refusal_behavior: "http_4xx_json_body",
      safety_alignment: "governed",
    },
    constraints: { rate_limits_per_min: 100, concurrency_limit: 20 },
  };
}

function snapshot(provider_id: string, state_hash = "sha256:state-42"): ProviderCheckpointSnapshot {
  return {
    provider_id,
    workload_id: "workload-001",
    checkpoint: {
      checkpoint_id: "checkpoint-42",
      state_hash,
      sequence: "42",
      captured_at: "2026-08-21T16:20:00Z",
    },
    replication_lag_seconds: 0,
    acknowledged_write_sequence: "42",
    ready: true,
    evidence_ref: `evidence://${provider_id}/checkpoint-42`,
  };
}

function adapter(provider_id: string, region: string, state_hash?: string): ProviderContinuityAdapter {
  return {
    provider_id,
    target: { provider_id, region, capability_id: "inference" },
    schema: schema(provider_id),
    checkpoint: () => snapshot(provider_id, state_hash),
  };
}

const contract: WorkloadContinuityContract = {
  workload_id: "workload-001",
  capability_id: "inference",
  continuity_class: "L1",
  required_input_formats: ["json"],
  required_output_formats: ["json"],
  requires_streaming: true,
  minimum_payload_size_mb: 1,
  maximum_replication_lag_seconds: 0,
  requires_zero_acknowledged_write_loss: true,
};

const azure = adapter("azure", "eastus");
const aws = adapter("aws", "us-east-1");
const providers = [azure.schema, aws.schema];

describe("provider capability equivalence", () => {
  it("proves the canonical workload capability exists on both providers", () => {
    const result = evaluateCapabilityEquivalence(contract, azure, aws);
    expect(result.state).toBe("PASS");
    expect(result.checks.every((check) => check.state === "PASS")).toBe(true);
  });

  it("fails closed when destination checkpoint state differs", () => {
    const divergentAws = adapter("aws", "us-east-1", "sha256:divergent");
    const plan = buildVerifiedFailoverPlan(
      "plan-divergent",
      contract,
      azure,
      divergentAws,
      {
        authorized_by: "operator:test",
        authorized_at: "2026-08-21T16:21:00Z",
        transition: "SERVE(azure)->SERVE(aws)",
      }
    );

    const decision = evaluateFailoverPlan(plan, [azure.schema, divergentAws.schema]);
    expect(decision.executable).toBe(false);
    expect(plan.checks.find((check) => check.name === "checkpoint-equivalence")?.state).toBe("FAIL");
  });
});

describe("governed A -> B -> A continuity round trip", () => {
  it("produces independently inspectable receipts in both directions", () => {
    const outbound = buildVerifiedFailoverPlan(
      "plan-azure-to-aws",
      contract,
      azure,
      aws,
      {
        authorized_by: "operator:test",
        authorized_at: "2026-08-21T16:21:00Z",
        transition: "SERVE(azure/eastus)->SERVE(aws/us-east-1)",
      }
    );

    expect(evaluateFailoverPlan(outbound, providers)).toEqual({
      state: "PASS",
      executable: true,
      reasons: [],
    });

    const outboundReceipt = createContinuityReceipt(
      outbound,
      providers,
      "receipt-azure-to-aws",
      "2026-08-21T16:22:00Z"
    );

    const inbound = buildVerifiedFailoverPlan(
      "plan-aws-to-azure",
      contract,
      aws,
      azure,
      {
        authorized_by: "operator:test",
        authorized_at: "2026-08-21T16:23:00Z",
        transition: "SERVE(aws/us-east-1)->SERVE(azure/eastus)",
      }
    );

    expect(evaluateFailoverPlan(inbound, providers).executable).toBe(true);

    const inboundReceipt = createContinuityReceipt(
      inbound,
      providers,
      "receipt-aws-to-azure",
      "2026-08-21T16:24:00Z"
    );

    expect(outboundReceipt.source.provider_id).toBe("azure");
    expect(outboundReceipt.destination.provider_id).toBe("aws");
    expect(inboundReceipt.source.provider_id).toBe("aws");
    expect(inboundReceipt.destination.provider_id).toBe("azure");
    expect(outboundReceipt.checkpoint_state_hash).toBe(inboundReceipt.checkpoint_state_hash);
    expect(outboundReceipt.continuity_class).toBe("L1");
    expect(inboundReceipt.continuity_class).toBe("L1");
  });
});
