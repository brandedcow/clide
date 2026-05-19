# Startup Banner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Print a full-width welcome banner with model info to stdout on CLI startup, before Ink renders.

**Architecture:** A new `services/backend.ts` owns the HTTP fetch and banner print logic. A new `hooks/useTerminalWidth.ts` extracts `Divider`'s inline resize logic into a reusable hook. `cli.tsx` becomes an async entry point that fetches model info and prints the banner before handing off to Ink.

**Tech Stack:** TypeScript, Ink 7, Vitest, ink-testing-library

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `source/hooks/useTerminalWidth.ts` | Ink hook: terminal width + resize |
| Create | `source/services/backend.ts` | Backend HTTP client + banner print |
| Modify | `source/components/Divider.tsx` | Use `useTerminalWidth` hook |
| Modify | `source/services/openai.ts` | Export `defaultModel` |
| Modify | `source/cli.tsx` | Async entry: fetch → banner → render |
| Create | `test/hooks/useTerminalWidth.test.tsx` | Hook tests |
| Create | `test/components/Divider.test.tsx` | Divider render tests |
| Create | `test/services/backend.test.ts` | fetch + banner output tests |

---

## Task 1: `useTerminalWidth` hook

**Files:**
- Create: `apps/cli/source/hooks/useTerminalWidth.ts`
- Create: `apps/cli/test/hooks/useTerminalWidth.test.tsx`

- [ ] **Step 1: Implement the hook**

Create `apps/cli/source/hooks/useTerminalWidth.ts`:

```ts
import { useStdout } from "ink";
import { useEffect, useState } from "react";

export function useTerminalWidth(): number {
  const { stdout } = useStdout();
  const [width, setWidth] = useState(Math.max(4, stdout.columns ?? 80));

  useEffect(() => {
    const onResize = () => {
      setWidth(Math.max(4, stdout.columns ?? 80));
    };
    stdout.on("resize", onResize);
    return () => {
      stdout.off("resize", onResize);
    };
  }, [stdout]);

  return width;
}
```

- [ ] **Step 2: Write tests**

Create `apps/cli/test/hooks/useTerminalWidth.test.tsx`:

```tsx
import { expect, test } from "vitest";
import { render } from "ink-testing-library";
import { Text } from "ink";
import { useTerminalWidth } from "../../source/hooks/useTerminalWidth.js";

function WidthDisplay() {
  const width = useTerminalWidth();
  return <Text>{String(width)}</Text>;
}

test("returns a positive integer of at least 4", () => {
  const { lastFrame } = render(<WidthDisplay />);
  const value = Number(lastFrame());
  expect(Number.isInteger(value)).toBe(true);
  expect(value).toBeGreaterThanOrEqual(4);
});
```

- [ ] **Step 3: Commit**

```bash
git add apps/cli/source/hooks/useTerminalWidth.ts apps/cli/test/hooks/useTerminalWidth.test.tsx
git commit -m "feat(cli): add useTerminalWidth hook"
```

---

## Task 2: Refactor `Divider` to use hook

**Files:**
- Modify: `apps/cli/source/components/Divider.tsx`
- Create: `apps/cli/test/components/Divider.test.tsx`

- [ ] **Step 1: Refactor `Divider` to use `useTerminalWidth`**

Replace the full contents of `apps/cli/source/components/Divider.tsx`:

```tsx
import { Text } from "ink";
import { useTerminalWidth } from "../hooks/useTerminalWidth.js";

export default function Divider() {
  const cols = useTerminalWidth() - 2;
  return <Text dimColor>{"─".repeat(Math.max(2, cols))}</Text>;
}
```

- [ ] **Step 2: Write test**

Create `apps/cli/test/components/Divider.test.tsx`:

```tsx
import { expect, test } from "vitest";
import { render } from "ink-testing-library";
import Divider from "../../source/components/Divider.js";

test("renders a non-empty line of dash characters", () => {
  const { lastFrame } = render(<Divider />);
  expect(lastFrame()).toMatch(/^─+$/);
});
```

- [ ] **Step 3: Commit**

```bash
git add apps/cli/source/components/Divider.tsx apps/cli/test/components/Divider.test.tsx
git commit -m "refactor(cli): use useTerminalWidth hook in Divider"
```

---

## Task 3: Export `defaultModel` from `openai.ts`

**Files:**
- Modify: `apps/cli/source/services/openai.ts`

- [ ] **Step 1: Export `defaultModel`**

In `apps/cli/source/services/openai.ts`, change line 11:

```ts
// before
const defaultModel = "gemma4:latest";

// after
export const defaultModel = "gemma4:latest";
```

- [ ] **Step 2: Commit**

```bash
git add apps/cli/source/services/openai.ts
git commit -m "feat(cli): export defaultModel from openai service"
```

---

## Task 4: `backend.ts` — `fetchModelInfo`

**Files:**
- Create: `apps/cli/source/services/backend.ts`
- Create: `apps/cli/test/services/backend.test.ts`

- [ ] **Step 1: Implement `fetchModelInfo`**

Create `apps/cli/source/services/backend.ts`:

```ts
const BACKEND_BASE_URL = process.env["BACKEND_URL"] ?? "http://localhost:8000";
const FETCH_TIMEOUT_MS = 2000;

export interface ModelInfo {
  name: string;
  digest: string;
  family: string | null;
  parameter_size: string | null;
  quantization_level: string | null;
  context_length: number | null;
  size_bytes: number | null;
}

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

export function printWelcomeBanner(_info: ModelInfo | null): void {
  // placeholder — implemented in Task 5
}
```

- [ ] **Step 2: Write tests**

Create `apps/cli/test/services/backend.test.ts`:

```ts
import { describe, expect, test, vi, afterEach } from "vitest";
import { fetchModelInfo } from "../../source/services/backend.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchModelInfo", () => {
  test("returns null on network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network error")));
    expect(await fetchModelInfo("gemma4:latest")).toBeNull();
  });

  test("returns null on non-200 response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 404 }),
    );
    expect(await fetchModelInfo("gemma4:latest")).toBeNull();
  });

  test("returns parsed model info on success", async () => {
    const mockData = {
      name: "gemma4:latest",
      digest: "abc123",
      family: "gemma",
      parameter_size: "27B",
      quantization_level: "Q4_K_M",
      context_length: 131072,
      size_bytes: 16_000_000_000,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockData),
      }),
    );
    const result = await fetchModelInfo("gemma4:latest");
    expect(result).toEqual(mockData);
  });

  test("URL-encodes model name with slashes", async () => {
    const spy = vi.fn().mockRejectedValue(new Error("abort"));
    vi.stubGlobal("fetch", spy);
    await fetchModelInfo("org/model:tag");
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining("org%2Fmodel%3Atag"),
      expect.any(Object),
    );
  });
});
```

- [ ] **Step 3: Commit**

```bash
git add apps/cli/source/services/backend.ts apps/cli/test/services/backend.test.ts
git commit -m "feat(cli): add backend service with fetchModelInfo"
```

---

## Task 5: `backend.ts` — `printWelcomeBanner`

**Files:**
- Modify: `apps/cli/source/services/backend.ts`
- Modify: `apps/cli/test/services/backend.test.ts`

- [ ] **Step 1: Implement `printWelcomeBanner`**

Replace the placeholder `printWelcomeBanner` in `apps/cli/source/services/backend.ts`:

```ts
export function printWelcomeBanner(info: ModelInfo | null): void {
  const width = process.stdout.columns ?? 80;
  const dim = "\x1b[2m";
  const reset = "\x1b[0m";

  const header = "─ Clide ";
  const topFill = Math.max(0, width - header.length - 2);
  const topBorder = `╭${header}${"─".repeat(topFill)}╮`;
  const bottomBorder = `╰${"─".repeat(width - 2)}╯`;
  const emptyLine = `│${" ".repeat(width - 2)}│`;

  const welcome = "Welcome! Type a message to start.";
  const welcomePad = Math.max(0, width - 4 - welcome.length);
  const welcomeLine = `│  ${welcome}${" ".repeat(welcomePad)}│`;

  const lines = [topBorder, emptyLine, welcomeLine];

  if (info !== null) {
    const parts: string[] = [info.name];
    if (info.parameter_size) parts.push(info.parameter_size);
    if (info.quantization_level) parts.push(info.quantization_level);
    if (info.context_length != null) {
      const ctx =
        info.context_length >= 1000
          ? `${Math.round(info.context_length / 1000)}k ctx`
          : `${info.context_length} ctx`;
      parts.push(ctx);
    }
    if (info.size_bytes != null) {
      parts.push(`${(info.size_bytes / 1e9).toFixed(1)} GB`);
    }
    const modelText = parts.join(" · ");
    const modelPad = Math.max(0, width - 4 - modelText.length);
    lines.push(`│  ${dim}${modelText}${reset}${" ".repeat(modelPad)}│`);
  }

  lines.push(emptyLine, bottomBorder);
  process.stdout.write(lines.join("\n") + "\n");
}
```

- [ ] **Step 2: Add tests for `printWelcomeBanner`**

Update the import at the top of `apps/cli/test/services/backend.test.ts`:

```ts
// change this line:
import { fetchModelInfo } from "../../source/services/backend.js";

// to this:
import {
  fetchModelInfo,
  printWelcomeBanner,
  type ModelInfo,
} from "../../source/services/backend.js";
```

Then append the following describe block to the bottom of the same file:

```ts
describe("printWelcomeBanner", () => {
  function capture(fn: () => void): string {
    const chunks: string[] = [];
    const spy = vi
      .spyOn(process.stdout, "write")
      .mockImplementation((data) => {
        chunks.push(String(data));
        return true;
      });
    fn();
    spy.mockRestore();
    return chunks.join("");
  }

  test("outputs top border with Clide label", () => {
    const out = capture(() => printWelcomeBanner(null));
    expect(out).toContain("╭─ Clide");
  });

  test("outputs bottom border", () => {
    const out = capture(() => printWelcomeBanner(null));
    expect(out).toContain("╰");
  });

  test("outputs welcome message", () => {
    const out = capture(() => printWelcomeBanner(null));
    expect(out).toContain("Welcome! Type a message to start.");
  });

  test("omits model line when info is null", () => {
    const out = capture(() => printWelcomeBanner(null));
    expect(out).not.toContain("·");
  });

  test("outputs model name and specs when info provided", () => {
    const info: ModelInfo = {
      name: "gemma4:latest",
      digest: "abc123",
      family: "gemma",
      parameter_size: "27B",
      quantization_level: "Q4_K_M",
      context_length: 131072,
      size_bytes: 16_000_000_000,
    };
    const out = capture(() => printWelcomeBanner(info));
    expect(out).toContain("gemma4:latest");
    expect(out).toContain("27B");
    expect(out).toContain("Q4_K_M");
    expect(out).toContain("131k ctx");
    expect(out).toContain("16.0 GB");
  });

  test("skips null fields from model line", () => {
    const info: ModelInfo = {
      name: "gemma4:latest",
      digest: "abc123",
      family: null,
      parameter_size: null,
      quantization_level: null,
      context_length: null,
      size_bytes: null,
    };
    const out = capture(() => printWelcomeBanner(info));
    expect(out).toContain("gemma4:latest");
    expect(out).not.toContain(" · ");
  });

  test("box spans full terminal width", () => {
    Object.defineProperty(process.stdout, "columns", {
      value: 60,
      configurable: true,
    });
    const out = capture(() => printWelcomeBanner(null));
    const lines = out.split("\n").filter(Boolean);
    for (const line of lines) {
      const visible = line.replace(/\x1b\[[0-9;]*m/g, "");
      expect(visible).toHaveLength(60);
    }
    Object.defineProperty(process.stdout, "columns", {
      value: undefined,
      configurable: true,
    });
  });
});
```

- [ ] **Step 3: Commit**

```bash
git add apps/cli/source/services/backend.ts apps/cli/test/services/backend.test.ts
git commit -m "feat(cli): implement printWelcomeBanner"
```

---

## Task 6: Wire `cli.tsx`

**Files:**
- Modify: `apps/cli/source/cli.tsx`

- [ ] **Step 1: Replace `cli.tsx` with async entry point**

Replace the full contents of `apps/cli/source/cli.tsx`:

```tsx
#!/usr/bin/env node
import { render } from "ink";
import App from "./ChatApp.js";
import { fetchModelInfo, printWelcomeBanner } from "./services/backend.js";
import { defaultModel } from "./services/openai.js";

(async () => {
  const info = await fetchModelInfo(defaultModel);
  printWelcomeBanner(info);
  render(<App />);
})();
```

- [ ] **Step 2: Build and smoke-test manually**

```bash
cd apps/cli && npm run build && node dist/cli.js
```

Expected: Banner printed before the chat UI appears:
```
╭─ Clide ──────────────────────────────────── ... ──╮
│                                                    │
│  Welcome! Type a message to start.                 │
│  gemma4:latest · 27B · Q4_K_M · 131k ctx · 16.0 GB │  ← dimmed
│                                                    │
╰────────────────────────────────────────────────────╯
```
(Model info line only appears if backend is running. If backend is not running or times out after 2s, banner still shows without the model line.)

- [ ] **Step 3: Commit**

```bash
git add apps/cli/source/cli.tsx
git commit -m "feat(cli): show welcome banner with model info on startup"
```
