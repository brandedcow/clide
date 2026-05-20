# Unified Type Sharing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate hand-maintained TypeScript types by auto-generating them from the FastAPI OpenAPI schema via a `packages/schema` workspace in the Turbo pipeline.

**Architecture:** A new `@clide/schema` npm workspace package owns `export_schema.py` (dumps FastAPI's OpenAPI to `openapi.yaml`) and a `codegen` npm script (runs `openapi-typescript` to emit `src/types.gen.ts`). The CLI's Turbo `build` task declares `^codegen` as a dependency, so Turbo runs schema generation before every CLI build. Both `openapi.yaml` and `types.gen.ts` are committed artifacts — TypeScript resolves `@clide/schema` via `paths` in the CLI's `tsconfig.json`.

**Tech Stack:** npm workspaces, Turborepo, `openapi-typescript` ^7, PyYAML, FastAPI `app.openapi()`

---

### Task 1: Create `packages/schema` workspace

**Files:**
- Modify: `package.json` (root)
- Modify: `apps/backend/requirements.txt`
- Create: `packages/schema/package.json`
- Create: `packages/schema/export_schema.py`

- [ ] **Step 1: Add `packages/*` to root workspaces**

  Edit `package.json` — change:
  ```json
  "workspaces": [
    "apps/*"
  ]
  ```
  to:
  ```json
  "workspaces": [
    "apps/*",
    "packages/*"
  ]
  ```

- [ ] **Step 2: Add PyYAML to backend requirements**

  Append to `apps/backend/requirements.txt`:
  ```
  pyyaml
  ```

- [ ] **Step 3: Install PyYAML in the backend venv**

  ```bash
  apps/backend/venv/bin/pip install pyyaml
  ```
  Expected: `Successfully installed PyYAML-...`

- [ ] **Step 4: Create `packages/schema/package.json`**

  ```json
  {
    "name": "@clide/schema",
    "version": "0.0.0",
    "private": true,
    "scripts": {
      "export": "../../apps/backend/venv/bin/python export_schema.py",
      "codegen": "mkdir -p src && openapi-typescript openapi.yaml -o src/types.gen.ts",
      "generate": "npm run export && npm run codegen"
    },
    "devDependencies": {
      "openapi-typescript": "^7.0.0"
    }
  }
  ```

- [ ] **Step 5: Create `packages/schema/export_schema.py`**

  ```python
  import sys
  import os
  import yaml

  backend_dir = os.path.abspath(
      os.path.join(os.path.dirname(__file__), "../../apps/backend")
  )
  sys.path.insert(0, backend_dir)

  from main import app

  schema = app.openapi()

  output_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "openapi.yaml")
  with open(output_path, "w") as f:
      yaml.dump(schema, f, sort_keys=False, allow_unicode=True)

  print(f"Wrote {output_path}")
  ```

- [ ] **Step 6: Run `npm install` to link workspace**

  ```bash
  npm install
  ```
  Expected: `packages/schema` appears in `node_modules/@clide/schema` as a symlink.

- [ ] **Step 7: Commit**

  ```bash
  git add package.json package-lock.json apps/backend/requirements.txt packages/schema/package.json packages/schema/export_schema.py
  git commit -m "feat(schema): add @clide/schema workspace with export and codegen scripts"
  ```

---

### Task 2: Generate `openapi.yaml` and `src/types.gen.ts`

**Files:**
- Create: `packages/schema/openapi.yaml` (generated)
- Create: `packages/schema/src/types.gen.ts` (generated)

- [ ] **Step 1: Install `openapi-typescript` in the schema package**

  ```bash
  npm install --workspace=@clide/schema
  ```
  Expected: `openapi-typescript` binary available at `packages/schema/node_modules/.bin/openapi-typescript`.

- [ ] **Step 2: Run full generation**

  ```bash
  npm run generate --workspace=@clide/schema
  ```
  Expected output:
  ```
  Wrote .../packages/schema/openapi.yaml
  packages/schema/src/types.gen.ts  [N types]
  ```

- [ ] **Step 3: Verify the generated files**

  ```bash
  head -20 packages/schema/openapi.yaml
  head -30 packages/schema/src/types.gen.ts
  ```
  `openapi.yaml` should start with `info:` and `openapi:`. `types.gen.ts` should contain `export type components = {`.

- [ ] **Step 4: Commit both generated artifacts**

  ```bash
  git add packages/schema/openapi.yaml packages/schema/src/types.gen.ts package-lock.json
  git commit -m "feat(schema): add generated openapi.yaml and types.gen.ts"
  ```

---

### Task 3: Wire Turbo pipeline

**Files:**
- Create: `packages/schema/turbo.json`
- Modify: `turbo.json` (root)

- [ ] **Step 1: Create `packages/schema/turbo.json`**

  This overrides the root `build` task's outputs for `@clide/schema` only, and defines the `codegen` task:

  ```json
  {
    "$schema": "https://turbo.build/schema.json",
    "extends": ["//"],
    "tasks": {
      "codegen": {
        "inputs": ["export_schema.py", "../../apps/backend/**/*.py"],
        "outputs": ["openapi.yaml", "src/types.gen.ts"]
      }
    }
  }
  ```

- [ ] **Step 2: Update root `turbo.json` to add `codegen` task and CLI dependency**

  Replace the contents of `turbo.json` with:

  ```json
  {
    "$schema": "https://turbo.build/schema.json",
    "tasks": {
      "codegen": {},
      "build": {
        "dependsOn": ["^build", "^codegen"],
        "outputs": ["dist/**"]
      },
      "dev": {
        "cache": false,
        "persistent": true
      },
      "lint": {
        "dependsOn": ["^lint"]
      },
      "test": {
        "dependsOn": ["^test"]
      }
    }
  }
  ```

- [ ] **Step 3: Verify Turbo recognizes the codegen task**

  ```bash
  npx turbo run codegen --dry-run
  ```
  Expected: Output lists `@clide/schema#codegen` as a task to run.

- [ ] **Step 4: Commit**

  ```bash
  git add turbo.json packages/schema/turbo.json
  git commit -m "feat(schema): wire @clide/schema#codegen into Turbo pipeline"
  ```

---

### Task 4: Migrate CLI to `@clide/schema`

**Files:**
- Modify: `apps/cli/package.json`
- Modify: `apps/cli/tsconfig.json`
- Delete: `apps/cli/source/types/api.ts`
- Modify: `apps/cli/source/services/backend.ts`

- [ ] **Step 1: Add `@clide/schema` dependency to the CLI**

  In `apps/cli/package.json`, add to `"dependencies"`:
  ```json
  "@clide/schema": "*"
  ```

  Full dependencies block:
  ```json
  "dependencies": {
    "@clide/schema": "*",
    "ink": "^7.0.3",
    "ink-text-input": "^6.0.0",
    "meow": "^14.1.0",
    "openai": "^6.37.0",
    "react": "^19.2.0"
  }
  ```

- [ ] **Step 2: Add `paths` to CLI tsconfig for TypeScript resolution**

  In `apps/cli/tsconfig.json`, add `paths` to `compilerOptions`:
  ```json
  {
    "extends": "@sindresorhus/tsconfig",
    "compilerOptions": {
      "outDir": "dist",
      "rootDir": "source",
      "module": "NodeNext",
      "moduleResolution": "NodeNext",
      "target": "ES2022",
      "jsx": "react-jsx",
      "paths": {
        "@clide/schema": ["../../packages/schema/src/types.gen.ts"]
      }
    },
    "include": ["source"]
  }
  ```

- [ ] **Step 3: Run `npm install` to link the new dependency**

  ```bash
  npm install
  ```

- [ ] **Step 4: Delete the hand-maintained types file**

  ```bash
  git rm apps/cli/source/types/api.ts
  ```

- [ ] **Step 5: Update `backend.ts` to import from `@clide/schema`**

  Replace `apps/cli/source/services/backend.ts` with:
  ```ts
  import type { components } from "@clide/schema";

  type ModelInfo = components["schemas"]["OllamaModelInfo"];

  const BACKEND_BASE_URL = process.env["BACKEND_URL"] ?? "http://localhost:8000";
  const FETCH_TIMEOUT_MS = 2000;

  export async function fetchModelInfo(
  	model: string,
  ): Promise<ModelInfo | null> {
  	const controller = new AbortController();
  	const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  	try {
  		const response = await fetch(
  			`${BACKEND_BASE_URL}/models/${encodeURIComponent(model)}`,
  			{ signal: controller.signal },
  		);
  		if (!response.ok) return null;
  		return (await response.json()) as ModelInfo;
  	} catch {
  		return null;
  	} finally {
  		clearTimeout(timer);
  	}
  }
  ```

  > Note: The backend's `GET /models/{model}` returns `OllamaModelInfo`, not `ModelInfo` (which is the composite `{ ollama, huggingface }` type). `OllamaModelInfo` matches the original hand-written interface exactly.

- [ ] **Step 6: Verify the CLI builds cleanly**

  ```bash
  npx turbo run build --filter=@clide/cli
  ```
  Expected: `@clide/schema#codegen` runs first (cache hit after Task 2), then `@clide/cli#build` succeeds with no TypeScript errors.

- [ ] **Step 7: Commit**

  ```bash
  git add apps/cli/package.json apps/cli/tsconfig.json apps/cli/source/services/backend.ts package-lock.json
  git commit -m "feat(cli): replace hand-maintained api.ts with @clide/schema generated types"
  ```
