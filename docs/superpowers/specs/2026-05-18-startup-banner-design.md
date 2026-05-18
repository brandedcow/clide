# Startup Banner — Design Spec

**Date:** 2026-05-18

## Overview

Display a welcome banner when the CLI starts, before the Ink chat UI renders. The banner shows the app name, a welcome message, and basic model info fetched from the backend.

## Scope

- New file: `apps/cli/source/services/backend.ts`
- New file: `apps/cli/source/hooks/useTerminalWidth.ts`
- Modified: `apps/cli/source/cli.tsx`
- Modified: `apps/cli/source/components/Divider.tsx`

## Banner Format

Printed to stdout before `render()`. Full terminal width (`process.stdout.columns`). Rounded box-drawing border. Content padded with one blank line top and bottom.

```
╭─ Clide ──────────────────────────────────────────── ... ──╮
│                                                            │
│  Welcome! Type a message to start.                         │
│  gemma4:latest · 27B · Q4_K_M · 131k ctx · 15.2 GB        │  ← dimmed
│                                                            │
╰────────────────────────────────────────────────────────────╯
```

- Top border: `╭─ Clide ─ ... ─╮`, fills to full width
- Bottom border: `╰─ ... ─╯`, full width
- Side borders: `│  content  │`, content left-padded 2 spaces
- ANSI dim (`\x1b[2m`) applied to the model info line
- If backend unreachable: model info line omitted entirely; banner still shown with welcome message only
- Width: `process.stdout.columns ?? 80`

### Model info line format

Fields shown (all optional — omit any that are null):
```
{name} · {parameter_size} · {quantization_level} · {ctx} ctx · {size_gb} GB
```

`context_length` formatted as short form (e.g. 131072 → `131k`). `size_bytes` converted to GB (1 decimal place).

## `services/backend.ts`

Backend API client for the CLI.

```ts
interface OllamaModelInfo {
  name: string;
  digest: string;
  family: string | null;
  parameter_size: string | null;
  quantization_level: string | null;
  context_length: number | null;
  size_bytes: number | null;
}

async function fetchModelInfo(model: string): Promise<OllamaModelInfo | null>
function printWelcomeBanner(model: string, info: OllamaModelInfo | null): void
```

- `BACKEND_BASE_URL`: `process.env.BACKEND_URL ?? "http://localhost:8000"`
- `fetchModelInfo`: GET `/models/{model}`, returns null on any error (network, 4xx, 5xx)
- `printWelcomeBanner`: builds and writes the box to `process.stdout`; if `info` is null, omits the model line

## `hooks/useTerminalWidth.ts`

Extracts `Divider`'s existing width logic into a reusable Ink hook.

```ts
function useTerminalWidth(): number
```

- Uses `useStdout()` from Ink
- Returns `Math.max(4, stdout.columns ?? 80)`
- Subscribes to `stdout` resize events, updates state

## `Divider.tsx` refactor

Replaces inline width state + resize effect with `useTerminalWidth()`. No behavior change.

## `cli.tsx` changes

Wraps entry in an async IIFE:

1. Import `defaultModel` from `openai.ts` (requires exporting it — currently unexported `const`)
2. Call `fetchModelInfo(defaultModel)`
3. Call `printWelcomeBanner(defaultModel, info)`
4. Call `render(<App />)`

## Error handling

- Backend fetch errors: caught silently, `fetchModelInfo` returns null
- `process.stdout.columns` undefined (non-TTY): falls back to 80
- Null model fields: omitted from the info line with no placeholder

## Out of scope

- Making `defaultModel` a shared config constant (separate task)
- Persistent header inside the Ink UI
- Configurable backend URL via CLI flag
