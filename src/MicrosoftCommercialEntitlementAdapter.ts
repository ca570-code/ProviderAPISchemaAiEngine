import { createHash } from "node:crypto";

export const MICROSOFT_TEMPLATE_SOURCES = {
  azure_landing_zone:
    "https://github.com/Azure/alz-terraform-accelerator",
  graph_subscribed_skus:
    "https://learn.microsoft.com/graph/api/subscribedsku-list",
  azure_billing:
    "https://learn.microsoft.com/rest/api/billing/",
} as const;

export const REQUIRED_GRAPH_PERMISSIONS = [
  "LicenseAssignment.Read.All",
] as const;

export const REQUIRED_AZURE_ROLES = [
  "Cost Management Reader",
  "Billing Reader",
] as const;

export type MicrosoftWorkloadIdentityKind =
  | "service_principal"
  | "workload_identity";

export interface MicrosoftSkuEvidence {
  sku_part_number: string;
  enabled_units: number;
  consumed_units: number;
}

export interface MicrosoftCommercialEvidence {
  authenticated: boolean;
  identity_kind: MicrosoftWorkloadIdentityKind;
  tenant_id: string;
  principal_id: string;
  graph_permissions: string[];
  azure_roles: string[];
  subscribed_skus: MicrosoftSkuEvidence[];
  billing_scope_ids: string[];
  captured_at: string;
  provenance_ref: string;
  template_source: string;
  failure?: string;
}

export type MicrosoftCommercialStatus =
  | "READY_READ_ONLY"
  | "AUTHENTICATION_REQUIRED"
  | "IDENTITY_NOT_WORKLOAD_BOUND"
  | "TENANT_MISMATCH"
  | "STALE_EVIDENCE"
  | "PERMISSION_DELTA_REQUIRED"
  | "MALFORMED_EVIDENCE"
  | "SECRET_MATERIAL_REJECTED";

export interface MicrosoftCommercialAssessment {
  status: MicrosoftCommercialStatus;
  ready: boolean;
  missing_graph_permissions: string[];
  missing_azure_roles: string[];
  evidence_digest?: string;
  evidence_ref: string;
}

export interface MicrosoftCommercialAdapterOptions {
  tenant_id: string;
  max_evidence_age_seconds?: number;
  now?: () => Date;
}

function normalizedDigest(evidence: MicrosoftCommercialEvidence): string {
  const normalized = {
    ...evidence,
    graph_permissions: [...evidence.graph_permissions].sort(),
    azure_roles: [...evidence.azure_roles].sort(),
    billing_scope_ids: [...evidence.billing_scope_ids].sort(),
    subscribed_skus: [...evidence.subscribed_skus].sort((a, b) =>
      a.sku_part_number.localeCompare(b.sku_part_number)
    ),
  };
  return createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex");
}

function containsSecretMaterial(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const forbidden = new Set([
    "client_secret",
    "access_token",
    "refresh_token",
    "password",
    "certificate_private_key",
  ]);
  return Object.entries(value as Record<string, unknown>).some(
    ([key, nested]) =>
      forbidden.has(key.toLowerCase()) || containsSecretMaterial(nested)
  );
}

export class MicrosoftCommercialEntitlementAdapter {
  private readonly now: () => Date;
  private readonly maxAgeSeconds: number;

  constructor(private readonly options: MicrosoftCommercialAdapterOptions) {
    this.now = options.now ?? (() => new Date());
    this.maxAgeSeconds = options.max_evidence_age_seconds ?? 300;
  }

  assess(evidence: MicrosoftCommercialEvidence): MicrosoftCommercialAssessment {
    if (containsSecretMaterial(evidence)) {
      return this.stop("SECRET_MATERIAL_REJECTED", evidence);
    }
    if (!evidence.authenticated) {
      return this.stop("AUTHENTICATION_REQUIRED", evidence);
    }
    if (!["service_principal", "workload_identity"].includes(
      evidence.identity_kind
    )) {
      return this.stop("IDENTITY_NOT_WORKLOAD_BOUND", evidence);
    }
    if (evidence.tenant_id.toLowerCase() !== this.options.tenant_id.toLowerCase()) {
      return this.stop("TENANT_MISMATCH", evidence);
    }

    const captured = Date.parse(evidence.captured_at);
    const ageSeconds = (this.now().getTime() - captured) / 1000;
    if (!Number.isFinite(captured) || ageSeconds < 0 ||
        ageSeconds > this.maxAgeSeconds) {
      return this.stop("STALE_EVIDENCE", evidence);
    }

    if (!evidence.principal_id || !evidence.provenance_ref ||
        !evidence.template_source) {
      return this.stop("MALFORMED_EVIDENCE", evidence);
    }

    const missingGraph = REQUIRED_GRAPH_PERMISSIONS.filter(
      (permission) => !evidence.graph_permissions.includes(permission)
    );
    const missingAzure = REQUIRED_AZURE_ROLES.filter(
      (role) => !evidence.azure_roles.includes(role)
    );
    if (missingGraph.length > 0 || missingAzure.length > 0) {
      return {
        ...this.stop("PERMISSION_DELTA_REQUIRED", evidence),
        missing_graph_permissions: missingGraph,
        missing_azure_roles: missingAzure,
      };
    }

    return {
      status: "READY_READ_ONLY",
      ready: true,
      missing_graph_permissions: [],
      missing_azure_roles: [],
      evidence_digest: normalizedDigest(evidence),
      evidence_ref: evidence.provenance_ref,
    };
  }

  private stop(
    status: MicrosoftCommercialStatus,
    evidence: MicrosoftCommercialEvidence
  ): MicrosoftCommercialAssessment {
    return {
      status,
      ready: false,
      missing_graph_permissions: [],
      missing_azure_roles: [],
      evidence_ref: evidence.provenance_ref || "microsoft://unresolved",
    };
  }
}
