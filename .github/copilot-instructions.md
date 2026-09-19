# Project Guidelines

## Scope
TypeScript library (`provider-api-schema`) that provides typed schema definitions and validation utilities for Provider APIs.

## Working Style
- Make the smallest possible changes needed for the task.
- Prefer explicit, deterministic commands and avoid assumptions about project stack.
- Before adding tooling/configuration, explain why it is needed.

## Build and Test

```bash
npm install        # install dev dependencies (typescript)
npm run build      # tsc → outputs to dist/
npm run lint       # ESLint for src/test
npm test           # Vitest suite
```

Output lands in `dist/` (gitignore that folder). Do not commit compiled output.

The local pre-commit hook is a developer-local convenience when working in a clone, but it is not repository-tracked and is not portable to fresh clones.

## Conventions
- Keep files and folders ASCII unless there is a clear reason to use Unicode.
- Preserve existing naming and directory patterns once established.
- If introducing a new top-level folder, use a short purpose-driven name and add a short note to `README.md`.
- All public types and functions must be re-exported from `src/index.ts`.
- `strict: true` is enforced via `tsconfig.json`; do not disable strict checks.

## Architecture

| File | Role |
|---|---|
| `src/ProviderAPISchema.ts` | Core types (`ProviderAPISchemaDefinition`, `EndpointSchema`, `FieldSchema`) and `validateSchema()` |
| `src/index.ts` | Public barrel export — the only import surface consumers use |
| `API_REFERENCE.md` | Full type and function documentation |
