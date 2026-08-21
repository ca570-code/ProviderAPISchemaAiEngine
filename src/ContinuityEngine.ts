import type { ProviderAPISchema } from "./ProviderAPISchema.js";

export type ContinuityClass = "L0" | "L1" | "L2" | "L3" | "UNRESOLVED";
export type ReadinessState = "PASS" | "FAIL" | "UNRESOLVED";
export type AuthorityState = "SERVE" | "STANDBY" | "REVOKED";

export interface ContinuityRequirement {
  class: ContinuityClass;
  description: string;
  max_rpo_seconds?: number;
  max_rto_seconds?: number;
  requires_zero_acknowledged_write_loss?: boolean;
}

export interface ProviderTarget {
  provider_id: string;
  region?: string;
  capability_id: string;
}

export interface CheckpointEvidence {
  checkpoint_id: string;
  state_hash: string;
  sequence?: string;
  captured_at: string;
}

export interface VerificationCheck {
  name: string;
  state: ReadinessState;
  evidence_ref?: string;
  detail?: string;
}

export interface FailoverAuthorization {
  authorized_by: string;
  authorized_at: string;
  transition: string;
}

export interface FailoverPlan {
  plan_id: string;
  workload_id: string;
  source: ProviderTarget;
  destination: ProviderTarget;
  continuity: ContinuityRequirement;
  checkpoint: CheckpointEvidence;
  checks: VerificationCheck[];
  source_authority: AuthorityState;
  destination_authority: AuthorityState;
  authorization?: FailoverAuthorization;
}

export interface FailoverDecision {
  state: ReadinessState;
  executable: boolean;
  reasons: string[];
}

export interface ContinuityReceipt {
  receipt_id: string;
  plan_id: string;
  workload_id: string;
  source: ProviderTarget;
  destination: ProviderTarget;
  continuity_class: ContinuityClass;
  checkpoint_id: string;
  checkpoint_state_hash: string;
  source_authority_before: AuthorityState;
  destination_authority_before: AuthorityState;
  source_authority_after: AuthorityState;
  destination_authority_after: AuthorityState;
  verification: VerificationCheck[];
  authorized_by: string;
  executed_at: string;
}

export function evaluateFailoverPlan(
  plan: FailoverPlan,
  providers: ProviderAPISchema[]
): FailoverDecision {
  const reasons: string[] = [];

  if (plan.source.provider_id === plan.destination.provider_id && plan.source.region === plan.destination.region) {
    reasons.push("Source and destination must resolve to distinct provider targets.");
  }

  if (plan.continuity.class === "UNRESOLVED") {
    reasons.push("Continuity class is UNRESOLVED.");
  }

  if (!plan.checkpoint.checkpoint_id || !plan.checkpoint.state_hash || !plan.checkpoint.captured_at) {
    reasons.push("Checkpoint evidence is incomplete.");
  }

  const sourceProvider = providers.find((p) => p.provider_id === plan.source.provider_id);
  const destinationProvider = providers.find((p) => p.provider_id === plan.destination.provider_id);

  if (!sourceProvider) reasons.push(`Source provider '${plan.source.provider_id}' is not registered.`);
  if (!destinationProvider) reasons.push(`Destination provider '${plan.destination.provider_id}' is not registered.`);

  const unresolvedChecks = plan.checks.filter((check) => check.state === "UNRESOLVED");
  const failedChecks = plan.checks.filter((check) => check.state === "FAIL");

  if (plan.checks.length === 0) reasons.push("At least one verification check is required.");
  if (unresolvedChecks.length > 0) reasons.push("One or more verification checks are UNRESOLVED.");
  if (failedChecks.length > 0) reasons.push("One or more verification checks failed.");

  if (plan.source_authority !== "SERVE") {
    reasons.push("Source authority must be SERVE before failover.");
  }
  if (plan.destination_authority !== "STANDBY") {
    reasons.push("Destination authority must be STANDBY before failover.");
  }

  if (!plan.authorization?.authorized_by || !plan.authorization?.authorized_at || !plan.authorization?.transition) {
    reasons.push("Explicit failover authorization is required.");
  }

  if (reasons.length > 0) {
    const hasUnresolved =
      plan.continuity.class === "UNRESOLVED" ||
      unresolvedChecks.length > 0 ||
      !sourceProvider ||
      !destinationProvider;

    return {
      state: hasUnresolved ? "UNRESOLVED" : "FAIL",
      executable: false,
      reasons,
    };
  }

  return { state: "PASS", executable: true, reasons: [] };
}

export function createContinuityReceipt(
  plan: FailoverPlan,
  providers: ProviderAPISchema[],
  receipt_id: string,
  executed_at: string
): ContinuityReceipt {
  const decision = evaluateFailoverPlan(plan, providers);
  if (!decision.executable || decision.state !== "PASS" || !plan.authorization) {
    throw new Error(`Failover plan is not executable: ${decision.reasons.join(" ")}`);
  }

  return {
    receipt_id,
    plan_id: plan.plan_id,
    workload_id: plan.workload_id,
    source: plan.source,
    destination: plan.destination,
    continuity_class: plan.continuity.class,
    checkpoint_id: plan.checkpoint.checkpoint_id,
    checkpoint_state_hash: plan.checkpoint.state_hash,
    source_authority_before: plan.source_authority,
    destination_authority_before: plan.destination_authority,
    source_authority_after: "REVOKED",
    destination_authority_after: "SERVE",
    verification: plan.checks,
    authorized_by: plan.authorization.authorized_by,
    executed_at,
  };
}
