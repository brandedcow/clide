# Unified Type Sharing Design

**Date:** 2026-05-19  
**Status:** Approved

## Problem

`apps/cli/source/types/api.ts` manually mirrors Pydantic models from the FastAPI backend. A comment reads "Update both when schema changes" — drift is a matter of when, not if. The backend has ~8 Pydantic models; the CLI currently only covers one.

## Approach

Auto-generate TypeScript types from FastAPI's OpenAPI spec via a dedicated `packages/schema` workspace. FastAPI remains the practical source of truth. The OpenAPI YAML and generated types are committed artifacts, making drift impossible.

## Structure

```
clide/
├── packages/
│   └── schema/
│       ├── package.json          # name: @clide/schema
│       ├── export_schema.py      # dumps FastAPI OpenAPI → openapi.yaml
│       ├── openapi.yaml          # committed artifact
│       └── src/
│           └── types.gen.ts      # generated, committed, never hand-edited
├── apps/
│   ├── backend/                  # unchanged
│   └── cli/
│       └── source/types/api.ts   # deleted — replaced by @clide/schema import
└── turbo.json                    # codegen task added to pipeline
```

Root `package.json` workspaces gains `"packages/*"`.

## Data Flow

```
FastAPI app (Pydantic models)
        │
        ▼
export_schema.py          # python -c "from main import app; ..."
        │                 # writes openapi.yaml via app.openapi()
        ▼
openapi.yaml              # committed to git
        │
        ▼
openapi-typescript        # npm run codegen
        │
        ▼
src/types.gen.ts          # committed, never hand-edited
        │
        ▼
apps/cli imports          # import type { components } from "@clide/schema"
```

## packages/schema Scripts

| Script | Command | Purpose |
|--------|---------|---------|
| `export` | `python export_schema.py` | Import FastAPI app, write `openapi.yaml` |
| `codegen` | `openapi-typescript openapi.yaml -o src/types.gen.ts` | Generate TS types |

Both are run together via `npm run generate` (export then codegen).

## Turbo Pipeline

```json
{
  "tasks": {
    "codegen": {
      "outputs": ["openapi.yaml", "src/types.gen.ts"],
      "inputs": ["../../apps/backend/**/*.py", "export_schema.py"]
    },
    "build": {
      "dependsOn": ["^build", "^codegen"]
    }
  }
}
```

`inputs` scopes the cache key to backend Python files — Turbo only reruns `codegen` when Pydantic models change. The CLI's `build` depends on `@clide/schema#codegen` completing first.

## CLI Migration

`apps/cli/package.json` gains `"@clide/schema": "*"`.

`source/types/api.ts` is deleted. Imports switch to:

```ts
import type { components } from "@clide/schema";
type ModelInfo = components["schemas"]["OllamaModelInfo"];
```

The CLI gains access to all 8 backend types automatically. No manual re-exporting needed.

## What Is Removed

- `apps/cli/source/types/api.ts` — hand-maintained interface file
- The "Mirrors Pydantic models — update both when schema changes" comment
- All manual type drift risk

## Out of Scope

- CI enforcement (can be added later as a `turbo check` step)
- Runtime validation (e.g. Zod) — types only, no parse/validate at runtime
