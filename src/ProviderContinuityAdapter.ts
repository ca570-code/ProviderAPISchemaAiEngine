import type { ProviderAPISchema } from "./ProviderAPISchema.js";
import type {
  CheckpointEvidence,
  ContinuityClass,
  FailoverAuthorization,
  FailoverPlan,
  ProviderTarget,
  VerificationCheck,
} from "./ContinuityEngine.js";

export interface WorkloadContinuityContract {
  workload_id: string;
  capability_id: string;
  continuity_class: ContinuityClass;
  required_input_formats: string[];
  required_output_formats: string[];
  requires_streaming?: boolean;
  minimum_payload_size_mb?: number;
  maximum_replication_lag_seconds?: number;
  requires_zero_acknowledged_write_loss?: boolean;
}

export interface ProviderCheckpointSnapshot {
  provider_id: string;
  workload_id: string;
  checkpoint: CheckpointEvidence;
  replication_lag_seconds: number;
  acknowledged_write_sequence?: string;
  ready: boolean;
  evidence_ref: string;
}

export interface CapabilityEquivalenceResult {
  state: "PASS" | "FAIL" | "UNRESOLVED";
  checks: VerificationCheck[];
}

export interface ProviderContinuityAdapter {
  provider_id: string;
  target: ProviderTarget;
  schema: ProviderAPISchema;
  checkpoint(workload_id: string): ProviderCheckpointSnapshot;
}

function formatCheck(name: string, state: "PASS" | "FAIL" | "UNRESOLVED", detail: string): VerificationCheck {
  return { name, state, detail };
}

export function evaluateCapabilityEquivalence(
  contract: WorkloadContinuityContract,
  source: ProviderContinuityAdapter,
  destination: ProviderContinuityAdapter
): CapabilityEquivalenceResult {
  if (source.provider_id === destination.provider_id && source.target.region === destination.target.region) {
    return {
      state: "FAIL",
      checks: [formatCheck("distinct-provider-target", "FAIL", "Source and destination resolve to the same provider target.")],
    };
  }

  const checks: VerificationCheck[] = [];
  const sourceCaps = source.schema.capabilities;
  const destCaps = destination.schema.capabilities;

  const inputEquivalent = contract.required_input_formats.every(
    (format) => sourceCaps.input_formats.includes(format) && destCaps.input_formats.includes(format)
  );
  checks.push(formatCheck("input-format-equivalence", inputEquivalent ? "PASS" : "FAIL", "Required input formats must exist on both providers."));

  const outputEquivalent = contract.required_output_formats.every(
    (format) => sourceCaps.output_formats.includes(format) && destCaps.output_formats.includes(format)
  );
  checks.push(formatCheck("output-format-equivalence", outputEquivalent ? "PASS" : "FAIL", "Required output formats must exist on both providers."));

  const streamingEquivalent = !contract.requires_streaming || (sourceCaps.supports_streaming && destCaps.supports_streaming);
  checks.push(formatCheck("streaming-equivalence", streamingEquivalent ? "PASS" : "FAIL", "Streaming must be supported by both providers when required."));

  const minimumPayload = contract.minimum_payload_size_mb ?? 0;
  const payloadEquivalent = sourceCaps.max_payload_size_mb >= minimumPayload && destCaps.max_payload_size_mb >= minimumPayload;
  checks.push(formatCheck("payload-equivalence", payloadEquivalent ? "PASS" : "FAIL", `Both providers must support at least ${minimumPayload} MB payloads.`));

  const capabilityMapped = source.target.capability_id === contract.capability_id && destination.target.capability_id === contract.capability_id;
  checks.push(formatCheck("capability-id-equivalence", capabilityMapped ? "PASS" : "FAIL", "Both provider targets must resolve the requested canonical capability."));

  return {
    state: checks.every((check) => check.state === "PASS") ? "PASS" : "FAIL",
    checks,
  };
}

export function buildVerifiedFailoverPlan(
  plan_id: string,
  contract: WorkloadContinuityContract,
  source: ProviderContinuityAdapter,
  destination: ProviderContinuityAdapter,
  authorization: FailoverAuthorization
): FailoverPlan {
  const equivalence = evaluateCapabilityEquivalence(contract, source, destination);
  const sourceSnapshot = source.checkpoint(contract.workload_id);
  const destinationSnapshot = destination.checkpoint(contract.workload_id);

  const checkpointEquivalent =
    sourceSnapshot.checkpoint.state_hash === destinationSnapshot.checkpoint.state_hash &&
    sourceSnapshot.checkpoint.sequence === destinationSnapshot.checkpoint.sequence;

  const lagBound = contract.maximum_replication_lag_seconds;
  const lagAcceptable = lagBound === undefined || destinationSnapshot.replication_lag_seconds <= lagBound;

  const zeroLossProvable =
    !contract.requires_zero_acknowledged_write_loss ||
    (sourceSnapshot.acknowledged_write_sequence !== undefined &&
      sourceSnapshot.acknowledged_write_sequence === destinationSnapshot.acknowledged_write_sequence &&
      destinationSnapshot.replication_lag_seconds === 0);

  const checks: VerificationCheck[] = [
    ...equivalence.checks,
    {
      name: "source-readiness",
      state: sourceSnapshot.ready ? "PASS" : "FAIL",
      evidence_ref: sourceSnapshot.evidence_ref,
    },
    {
      name: "destination-readiness",
      state: destinationSnapshot.ready ? "PASS" : "FAIL",
      evidence_ref: destinationSnapshot.evidence_ref,
    },
    {
      name: "checkpoint-equivalence",
      state: checkpointEquivalent ? "PASS" : "FAIL",
      evidence_ref: destinationSnapshot.evidence_ref,
      detail: "State hash and sequence must match at the cutover checkpoint.",
    },
    {
      name: "replication-lag-bound",
      state: lagAcceptable ? "PASS" : "FAIL",
      evidence_ref: destinationSnapshot.evidence_ref,
      detail: lagBound === undefined ? "No explicit replication lag bound." : `Lag must be <= ${lagBound}s.`,
    },
    {
      name: "acknowledged-write-continuity",
      state: zeroLossProvable ? "PASS" : "FAIL",
      evidence_ref: destinationSnapshot.evidence_ref,
      detail: "Zero-loss class requires identical acknowledged-write sequence and zero replication lag.",
    },
  ];

  return {
    plan_id,
    workload_id: contract.workload_id,
    source: source.target,
    destination: destination.target,
    continuity: {
      class: contract.continuity_class,
      description: `Workload continuity contract ${contract.continuity_class}`,
      max_rpo_seconds: contract.requires_zero_acknowledged_write_loss ? 0 : contract.maximum_replication_lag_seconds,
      requires_zero_acknowledged_write_loss: contract.requires_zero_acknowledged_write_loss,
    },
    checkpoint: sourceSnapshot.checkpoint,
    checks,
    source_authority: "SERVE",
    destination_authority: "STANDBY",
    authorization,
  };
}
