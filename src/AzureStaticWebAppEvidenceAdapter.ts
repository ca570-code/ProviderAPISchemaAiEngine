import type { ProviderAPISchema } from "./ProviderAPISchema.js";
import type {
  ProviderCheckpointSnapshot,
  ProviderContinuityAdapter,
} from "./ProviderContinuityAdapter.js";

export interface AzureStaticWebAppEvidence {
  authenticated: boolean;
  principal_id?: string;
  tenant_id?: string;
  subscription_id?: string;
  resource_id?: string;
  resource_group?: string;
  app_name?: string;
  region?: string;
  default_hostname?: string;
  deployed_commit?: string;
  resource_ready: boolean;
  captured_at: string;
  provenance_ref?: string;
  failure?: string;
}

export interface AzureStaticWebAppEvidenceCollector {
  collect(): AzureStaticWebAppEvidence;
}

export interface AzureStaticWebAppAdapterOptions {
  workload_id: string;
  resource_id: string;
  region: string;
  capability_id: string;
  max_evidence_age_seconds?: number;
  now?: () => Date;
}

const UNRESOLVED = "UNRESOLVED";

function azureSchema(region: string): ProviderAPISchema {
  return {
    provider_id: "azure-static-web-apps",
    provider_name: "Azure Static Web Apps",
    api_version: "2026-08-21",
    capabilities: {
      input_formats: ["html", "css", "javascript"],
      output_formats: ["https"],
      max_payload_size_mb: 0,
      supports_streaming: false,
      latency_profile_ms: 0,
    },
    authentication: {
      type: "custom",
      required_fields: ["managed_identity_or_service_principal"],
    },
    endpoints: {
      inference: `azure://staticwebapps/${region}`,
      healthcheck: "https://management.azure.com/",
    },
    normalization_contract: {
      input_mapping: {},
      output_mapping: {},
      refusal_behavior: "fail_closed",
      safety_alignment: "governed",
    },
    constraints: { rate_limits_per_min: 0, concurrency_limit: 0 },
  };
}
export class AzureStaticWebAppEvidenceAdapter
  implements ProviderContinuityAdapter {
  readonly provider_id = "azure-static-web-apps";
  readonly target;
  readonly schema;
  private readonly maxAgeSeconds: number;
  private readonly now: () => Date;
  private lastEvidence?: AzureStaticWebAppEvidence;

  constructor(
    private readonly collector: AzureStaticWebAppEvidenceCollector,
    private readonly options: AzureStaticWebAppAdapterOptions
  ) {
    this.target = {
      provider_id: this.provider_id,
      region: options.region,
      capability_id: options.capability_id,
    };
    this.schema = azureSchema(options.region);
    this.maxAgeSeconds = options.max_evidence_age_seconds ?? 300;
    this.now = options.now ?? (() => new Date());
  }

  checkpoint(workload_id: string): ProviderCheckpointSnapshot {
    let evidence: AzureStaticWebAppEvidence;
    try {
      evidence = this.collector.collect();
      this.lastEvidence = evidence;
    } catch {
      return this.unresolved(workload_id, "collector-error");
    }

    const capturedAt = Date.parse(evidence.captured_at);
    const ageSeconds = (this.now().getTime() - capturedAt) / 1000;
    const fresh =
      Number.isFinite(capturedAt) &&
      ageSeconds >= 0 &&
      ageSeconds <= this.maxAgeSeconds;
    const bound =
      workload_id === this.options.workload_id &&
      evidence.resource_id?.toLowerCase() ===
        this.options.resource_id.toLowerCase() &&
      evidence.region?.toLowerCase() === this.options.region.toLowerCase();
    const provenanceValid =
      typeof evidence.provenance_ref === "string" &&
      evidence.provenance_ref.length > 0;
    const deploymentVerified =
      evidence.authenticated &&
      bound &&
      fresh &&
      provenanceValid &&
      evidence.resource_ready &&
      typeof evidence.deployed_commit === "string" &&
      evidence.deployed_commit.length > 0;

    const reason = deploymentVerified
      ? "stateful-checkpoint-not-supported"
      : evidence.failure ?? "unauthenticated-stale-or-unbound-evidence";
    return this.unresolved(workload_id, reason, evidence);
  }

  latestEvidence(): AzureStaticWebAppEvidence | undefined {
    return this.lastEvidence;
  }

  private unresolved(
    workload_id: string,
    reason: string,
    evidence?: AzureStaticWebAppEvidence
  ): ProviderCheckpointSnapshot {
    const capturedAt = evidence?.captured_at ?? this.now().toISOString();
    const provenance = evidence?.provenance_ref ?? "azure://unresolved";
    return {
      provider_id: this.provider_id,
      workload_id,
      checkpoint: {
        checkpoint_id: UNRESOLVED,
        state_hash: UNRESOLVED,
        sequence: UNRESOLVED,
        captured_at: capturedAt,
      },
      replication_lag_seconds: Number.MAX_SAFE_INTEGER,
      acknowledged_write_sequence: undefined,
      ready: false,
      evidence_ref: `${provenance}#${reason}`,
    };
  }
}
