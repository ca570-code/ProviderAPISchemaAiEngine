import { describe, expect, it } from "vitest";
import {
  MicrosoftCommercialEntitlementAdapter,
  type MicrosoftCommercialEvidence,
} from "../src/index";

const tenantId = "848d8ab1-19c8-48bc-8a13-9861cf6b33fc";
const capturedAt = "2026-08-21T23:40:00Z";

function evidence(
  overrides: Partial<MicrosoftCommercialEvidence> = {}
): MicrosoftCommercialEvidence {
  return {
    authenticated: true,
    identity_kind: "workload_identity",
    tenant_id: tenantId,
    principal_id: "principal-001",
    graph_permissions: ["LicenseAssignment.Read.All"],
    azure_roles: ["Cost Management Reader", "Billing Reader"],
    subscribed_skus: [],
    billing_scope_ids: ["/providers/Microsoft.Billing/billingAccounts/001"],
    captured_at: capturedAt,
    provenance_ref: "microsoft://tenant/receipt/001",
    template_source:
      "https://github.com/Azure/alz-terraform-accelerator",
    ...overrides,
  };
}

function adapter() {
  return new MicrosoftCommercialEntitlementAdapter({
    tenant_id: tenantId,
    now: () => new Date("2026-08-21T23:41:00Z"),
  });
}

describe("MicrosoftCommercialEntitlementAdapter", () => {
  it("accepts a template-bound, least-privilege workload identity", () => {
    const result = adapter().assess(evidence());

    expect(result.status).toBe("READY_READ_ONLY");
    expect(result.ready).toBe(true);
    expect(result.evidence_digest).toMatch(/^[a-f0-9]{64}$/);
  });

  it("fails closed for an unauthenticated collector", () => {
    const result = adapter().assess(evidence({ authenticated: false }));

    expect(result.status).toBe("AUTHENTICATION_REQUIRED");
    expect(result.ready).toBe(false);
  });

  it("rejects a mismatched tenant", () => {
    const result = adapter().assess(evidence({ tenant_id: "other-tenant" }));

    expect(result.status).toBe("TENANT_MISMATCH");
  });

  it("reports the exact least-privilege permission delta", () => {
    const result = adapter().assess(
      evidence({ graph_permissions: [], azure_roles: [] })
    );

    expect(result.status).toBe("PERMISSION_DELTA_REQUIRED");
    expect(result.missing_graph_permissions).toEqual([
      "LicenseAssignment.Read.All",
    ]);
    expect(result.missing_azure_roles).toEqual([
      "Cost Management Reader",
      "Billing Reader",
    ]);
  });

  it("rejects stale evidence", () => {
    const result = adapter().assess(
      evidence({ captured_at: "2026-08-21T20:00:00Z" })
    );

    expect(result.status).toBe("STALE_EVIDENCE");
  });

  it("rejects secret-bearing evidence at the boundary", () => {
    const secretBearing = {
      ...evidence(),
      collector_metadata: {
        credentials: { client_secret: "must-not-cross-boundary" },
      },
    } as MicrosoftCommercialEvidence;

    expect(adapter().assess(secretBearing).status).toBe(
      "SECRET_MATERIAL_REJECTED"
    );
  });
});
