#!/usr/bin/env node
// C9: `npm pack` smoke test. Zero dependencies, no network, no publish.
//   1. build (tsc) so dist/ is current
//   2. `npm pack --dry-run --json` and assert the tarball holds only the expected files
//   3. pack a real tarball into a temp dir, install it into a throwaway project, and
//      require() the public API and (if typescript is available) type-check an import
// Run: npm run test:pack      Exit code 0 = pass, 1 = failure.
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const failures = [];
const check = (ok, message) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${message}`);
  if (!ok) failures.push(message);
};
const run = (args, cwd, extra = {}) =>
  execFileSync(npm, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32", ...extra });

const EXPECTED_EXPORTS = [
  "AzureStaticWebAppEvidenceAdapter",
  "buildVerifiedFailoverPlan",
  "createContinuityReceipt",
  "evaluateCapabilityEquivalence",
  "evaluateFailoverPlan",
  "normalizeInput",
  "normalizeOutput",
  "validateSchema",
];
const ALLOWED_TOP_LEVEL = new Set(["package.json", "README.md", "API_REFERENCE.md", "CHANGELOG.md", "LICENSE", "LICENSE.md", "LICENSE.txt"]);
const FORBIDDEN_PREFIXES = ["src/", "test/", "examples/", ".github/", "node_modules/", "docs/", "scripts/", "coverage/"];
const FORBIDDEN_NAMES = ["PLAN.md", "NEXT.md", "Archive_Operator_init_v1_0_0.md", "tsconfig.json", "vitest.config.ts", "eslint.config.cjs", "package-lock.json", ".gitignore", ".npmrc", ".env"];

let work;
try {
  run(["run", "build"], repo);
  check(existsSync(join(repo, "dist", "index.js")) && existsSync(join(repo, "dist", "index.d.ts")), "build produced dist/index.js and dist/index.d.ts");

  // --- 2. dry-run content assertions
  const dry = JSON.parse(run(["pack", "--dry-run", "--json", "--ignore-scripts"], repo));
  const files = dry[0].files.map((f) => f.path);
  check(dry[0].name === "provider-api-schema", `package name is provider-api-schema (got ${dry[0].name})`);
  check(files.includes("dist/index.js") && files.includes("dist/index.d.ts"), "tarball lists dist/index.js and dist/index.d.ts");
  const unexpected = files.filter((p) => {
    if (p.startsWith("dist/")) return !/\.(js|d\.ts|js\.map|d\.ts\.map)$/.test(p);
    return !ALLOWED_TOP_LEVEL.has(p);
  });
  check(unexpected.length === 0, `tarball contains only dist/ plus allowed top-level files${unexpected.length ? ` (unexpected: ${unexpected.join(", ")})` : ""}`);
  const forbidden = files.filter((p) => FORBIDDEN_PREFIXES.some((x) => p.startsWith(x)) || FORBIDDEN_NAMES.includes(p));
  check(forbidden.length === 0, `no tests, sources, archive docs, configs or lockfile in tarball${forbidden.length ? ` (found: ${forbidden.join(", ")})` : ""}`);
  check(!files.some((p) => /\.test\.(js|d\.ts)/.test(p)), "no compiled test files in tarball");

  // --- 3. real tarball into a temp project
  work = mkdtempSync(join(tmpdir(), "pas-pack-smoke-"));
  const packDir = join(work, "pack");
  const project = join(work, "consumer");
  mkdirSync(packDir);
  mkdirSync(project);
  const packed = JSON.parse(run(["pack", "--json", "--ignore-scripts", "--pack-destination", packDir], repo));
  const tarball = join(packDir, packed[0].filename);
  check(existsSync(tarball), `tarball written (${packed[0].filename}, ${packed[0].size} bytes)`);
  writeFileSync(join(project, "package.json"), JSON.stringify({ name: "consumer", version: "0.0.0", private: true }));
  run(["install", tarball, "--no-audit", "--no-fund", "--ignore-scripts", "--offline"], project);
  const installed = join(project, "node_modules", "provider-api-schema");
  check(existsSync(join(installed, "dist", "index.js")), "installed package has dist/index.js");
  check(!existsSync(join(installed, "src")) && !existsSync(join(installed, "test")), "installed package has no src/ or test/");
  check(!existsSync(join(installed, "node_modules")), "installed package pulls in no runtime dependencies");

  const probe = `
    const api = require("provider-api-schema");
    process.stdout.write(JSON.stringify(Object.keys(api).sort()));
  `;
  const exported = JSON.parse(execFileSync(process.execPath, ["-e", probe], { cwd: project, encoding: "utf8" }));
  const missing = EXPECTED_EXPORTS.filter((n) => !exported.includes(n));
  const extra = exported.filter((n) => !EXPECTED_EXPORTS.includes(n));
  check(missing.length === 0, `require() exposes the expected public API${missing.length ? ` (missing: ${missing.join(", ")})` : ""}`);
  // A new export is not a failure of the package, but it should be a conscious change.
  check(extra.length === 0, `no unexpected public exports${extra.length ? ` (new: ${extra.join(", ")}; update EXPECTED_EXPORTS)` : ""}`);

  const behaviour = `
    const { validateSchema } = require("provider-api-schema");
    const problems = validateSchema({});
    if (!Array.isArray(problems) || problems.length === 0) { console.error("validateSchema({}) accepted an empty schema"); process.exit(3); }
  `;
  execFileSync(process.execPath, ["-e", behaviour], { cwd: project, stdio: "pipe" });
  check(true, "installed validateSchema rejects an empty schema (behavioural smoke)");

  // type resolution from the installed package, using the repo's own compiler
  const tsc = join(repo, "node_modules", "typescript", "bin", "tsc");
  if (existsSync(tsc)) {
    writeFileSync(
      join(project, "consumer.ts"),
      'import { validateSchema, normalizeInput } from "provider-api-schema";\n' +
        "const problems: string[] = validateSchema({} as any);\nvoid problems;\nvoid normalizeInput;\n",
    );
    execFileSync(
      process.execPath,
      [tsc, "--noEmit", "--strict", "--skipLibCheck", "--module", "commonjs", "--moduleResolution", "node", "--target", "ES2020", "--types", "node", "--typeRoots", join(repo, "node_modules", "@types"), "consumer.ts"],
      { cwd: project, stdio: "pipe" },
    );
    check(true, "TypeScript consumer resolves types from the installed tarball");
  } else {
    console.log("skip TypeScript consumer check (typescript not installed)");
  }
} catch (error) {
  const detail = [error.message, error.stdout, error.stderr].filter(Boolean).join("\n").slice(0, 3000);
  check(false, `unexpected error: ${detail}`);
} finally {
  if (work) rmSync(work, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`\npack smoke FAILED (${failures.length} check(s))`);
  process.exit(1);
}
console.log("\npack smoke passed");
