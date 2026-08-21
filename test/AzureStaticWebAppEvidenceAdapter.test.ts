import { describe, expect, it } from "vitest";
import {
  AzureStaticWebAppEvidenceAdapter,
  type AzureStaticWebAppEvidence,
} from "../src/index";

const capturedAt = "2026-08-21T21:30:00Z";

function evidence(
  overrides: Partial<AzureStaticWebAppEvidence> = {}
): AzureStaticWebAppEvidence {
  return {
    authenticated: true,
    principal_id: "principal-001",
    tenant_id: "tenant-001",
    subscription_id: "subscription-001",
    resource_id:
      "/subscriptions/subscription-001/resourceGroups/rg-ucloudamp-prod/providers/Microsoft.Web/staticSites/ucloudamp-com",
    resource_group: "rg-ucloudamp-prod",
    app_name: "ucloudamp-com",
    region: "eastus2",
    default_hostname: "ucloudamp-com.azurestaticapps.net",
    deployed_commit: "7d06585d883208331b3343764f2f867c703810b5",
    resource_ready: true,
    captured_at: capturedAt,
    provenance_ref: "azure-arm://staticSites/ucloudamp-com/evidence/001",
    ...overrides,
  };
}

function adapter(value: AzureStaticWebAppEvidence) {
  return new AzureStaticWebAppEvidenceAdapter(
    { collect: () => value },
    {
      workload_id: "ucloudamp-com",
      resource_id: value.resource_id ?? "missing",
      region: "eastus2",
      capability_id: "static-web-delivery",
      now: () => new Date("2026-08-21T21:31:00Z"),
    }
  );
}

describe("AzureStaticWebAppEvidenceAdapter", () => {
  it("preserves authentic deployment evidence but refuses an L1 checkpoint", () => {
    const subject = adapter(evidence());
    const snapshot = subject.checkpoint("ucloudamp-com");

    expect(subject.latestEvidence()?.deployed_commit).toBe(
      "7d06585d883208331b3343764f2f867c703810b5"
    );
    expect(snapshot.ready).toBe(false);
    expect(snapshot.checkpoint.state_hash).toBe("UNRESOLVED");
    expect(snapshot.checkpoint.sequence).toBe("UNRESOLVED");
    expect(snapshot.acknowledged_write_sequence).toBeUndefined();
    expect(snapshot.evidence_ref).toContain(
      "stateful-checkpoint-not-supported"
    );
  });

  it("fails closed for unauthenticated evidence", () => {
    const snapshot = adapter(
      evidence({ authenticated: false, failure: "authentication-required" })
    ).checkpoint("ucloudamp-com");

    expect(snapshot.ready).toBe(false);
    expect(snapshot.evidence_ref).toContain("authentication-required");
  });

  it("fails closed for stale evidence", () => {
    const snapshot = adapter(
      evidence({ captured_at: "2026-08-21T20:00:00Z" })
    ).checkpoint("ucloudamp-com");

    expect(snapshot.ready).toBe(false);
    expect(snapshot.evidence_ref).toContain(
      "unauthenticated-stale-or-unbound-evidence"
    );
  });

  it("fails closed when evidence collection throws", () => {
    const subject = new AzureStaticWebAppEvidenceAdapter(
      {
        collect: () => {
          throw new Error("interactive login required");
        },
      },
      {
        workload_id: "ucloudamp-com",
        resource_id: "/subscriptions/expected/resource",
        region: "eastus2",
        capability_id: "static-web-delivery",
      }
    );

    expect(subject.checkpoint("ucloudamp-com").evidence_ref).toContain(
      "collector-error"
    );
  });
});
