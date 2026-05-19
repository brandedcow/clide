# CLI Error Boundary Design

**Date:** 2026-05-18  
**Status:** Approved

## Problem

The CLI has no global error boundary. A render crash or escaped unhandled rejection produces a raw Node.js stack dump and abrupt exit. The existing inline `try/catch` in `ChatApp` handles recoverable async errors well, but fatal paths are uncovered.

## Goals

- Catch render crashes, fatal startup errors, unhandled rejections, and uncaught exceptions
- Exit cleanly with a human-readable message on fatal errors (no raw stack traces for end users)
- Provide a single extensibility point for future fatal error behavior (log files, telemetry, etc.)
- Leave the existing recoverable error path (`ChatApp` try/catch → inline message) untouched

## Non-Goals

- Typed error classes (NetworkError, ConfigError, etc.) — severity-based only for now
- React error context/provider
- Retry or recovery logic for fatal errors

## Severity Model

| Severity    | Examples                                          | Handler                        |
|-------------|---------------------------------------------------|--------------------------------|
| Recoverable | Stream failure, network timeout mid-conversation  | `ChatApp` try/catch (existing) |
| Fatal       | Render crash, uncaught exception, unhandled rejection | `handleFatalError` (new)   |

## Architecture

Three new files; zero changes to existing component logic.

```
source/
  errors/
    handler.ts          ← handleFatalError(err): format, stderr, exit(1)
    ErrorBoundary.tsx   ← React class component; calls handleFatalError on render crash
  cli.tsx               ← add process handlers, wrap render in <ErrorBoundary>
```

## Component Details

### `source/errors/handler.ts`

```ts
export function handleFatalError(err: unknown): never {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`\nFatal error: ${message}\n`);
  process.exit(1);
}
```

- No Ink dependency — safe to call before or after `render()`
- `never` return type enforces that callers don't continue after calling it
- Single place to extend: add log file writes, stack trace verbosity flag, etc.

### `source/errors/ErrorBoundary.tsx`

```tsx
import { Component, type ReactNode } from "react";
import { handleFatalError } from "./handler.js";

type Props = { children: ReactNode };
type State = { hasError: boolean };

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(err: unknown): void {
    handleFatalError(err);
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}
```

- `componentDidCatch` calls `handleFatalError` (exits) before the fallback renders — no broken UI flashes in the terminal
- Fallback renders `null` as a safety net in case `process.exit` is mocked in tests

### `source/cli.tsx` (updated)

```tsx
#!/usr/bin/env node
import { render } from "ink";
import App from "./ChatApp.js";
import ErrorBoundary from "./errors/ErrorBoundary.js";
import { handleFatalError } from "./errors/handler.js";

process.on("uncaughtException", handleFatalError);
process.on("unhandledRejection", handleFatalError);

render(<ErrorBoundary><App /></ErrorBoundary>);
```

## Data Flow

```
Render crash           → ErrorBoundary.componentDidCatch → handleFatalError → stderr + exit(1)
uncaughtException      → process handler                 → handleFatalError → stderr + exit(1)
unhandledRejection     → process handler                 → handleFatalError → stderr + exit(1)
Async chat error       → ChatApp try/catch               → inline message in UI (unchanged)
```

## Testing

### `test/errors/handler.test.ts`
- Spy `process.stderr.write` and `process.exit`
- Assert `handleFatalError` writes a message containing the error text and exits with code 1
- Test `Error` instances and non-Error values (strings, plain objects)

### `test/errors/ErrorBoundary.test.tsx`
- Mount `<ErrorBoundary>` wrapping a component that throws during render
- Mock `handleFatalError`; assert it is called with the thrown error
- No need to assert fallback UI (process exits before it renders in production)

### `test/cli.test.ts` (addition)
- After importing `cli.tsx`, assert `process.listenerCount('uncaughtException') >= 1` and same for `unhandledRejection`
