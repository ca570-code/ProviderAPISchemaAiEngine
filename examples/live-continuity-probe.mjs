import crypto from "node:crypto";

const baseUrl = process.env.LOCALAI_CONTROL_PLANE ?? "https://localhost";
const providerResponse = await fetch(`${baseUrl}/v1/providers`, {
  dispatcher: undefined,
});

if (!providerResponse.ok) {
  throw new Error(`Provider discovery failed: HTTP ${providerResponse.status}`);
}

const providerDocument = await providerResponse.json();
const providers = providerDocument?.data?.providers ?? [];
const configured = providers.filter((provider) => provider.configured);

const evidence = {
  observed_at: new Date().toISOString(),
  control_plane: baseUrl,
  canonical_endpoint: providerDocument?.data?.canonicalEndpoint,
  scheduling: providerDocument?.data?.scheduling,
  authority: providerDocument?.data?.authority,
  providers,
  configured_provider_count: configured.length,
};
evidence.evidence_sha256 = crypto
  .createHash("sha256")
  .update(JSON.stringify(evidence))
  .digest("hex");

console.log(JSON.stringify(evidence, null, 2));

if (providerDocument?.data?.authority !== "none") {
  throw new Error("Control plane unexpectedly exposes execution authority.");
}

if (configured.length < 2) {
  const missing = providers.filter((provider) => !provider.configured).map((provider) => provider.name);
  throw new Error(
    `MULTI_PROVIDER_BLOCKED: need >=2 configured providers; configured=${configured.map((p) => p.name).join(",") || "none"}; unavailable=${missing.join(",") || "none"}`
  );
}

console.log("MULTI_PROVIDER_READY");
