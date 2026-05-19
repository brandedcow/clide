# CLI Error Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a global error boundary to the CLI that catches render crashes and process-level unhandled errors, exiting cleanly with a human-readable message instead of a raw stack dump.

**Architecture:** A centralized `handleFatalError` function is the single extensibility point for fatal behavior. A React `ErrorBoundary` class component calls it on render crashes. Process-level handlers in `cli.tsx` call it for uncaught exceptions and unhandled rejections. The existing inline try/catch in `ChatApp` remains the recoverable error path and is not touched.

**Tech Stack:** TypeScript, React (class component for error boundary), Ink, Vitest, ink-testing-library

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `source/errors/handler.ts` | `handleFatalError` — format, stderr, exit(1) |
| Create | `source/errors/ErrorBoundary.tsx` | React class component, calls `handleFatalError` on render crash |
| Modify | `source/cli.tsx` | Register process handlers, wrap render in `<ErrorBoundary>` |
| Create | `test/errors/handler.test.ts` | Unit tests for `handleFatalError` |
| Create | `test/errors/ErrorBoundary.test.tsx` | Component tests for `ErrorBoundary` |
| Create | `test/errors/cli-listeners.test.ts` | Verify process listeners are registered |

---

### Task 1: `source/errors/handler.ts` + tests

**Files:**
- Create: `source/errors/handler.ts`
- Create: `test/errors/handler.test.ts`

- [ ] **Step 1: Create `source/errors/handler.ts`**

```ts
export function handleFatalError(err: unknown): never {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`\nFatal error: ${message}\n`);
  process.exit(1);
}
```

- [ ] **Step 2: Create `test/errors/handler.test.ts`**

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handleFatalError } from '../../source/errors/handler.js'

describe('handleFatalError', () => {
  beforeEach(() => {
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    vi.spyOn(process, 'exit').mockImplementation((() => {}) as never)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('writes the error message to stderr', () => {
    handleFatalError(new Error('something broke'))
    expect(process.stderr.write).toHaveBeenCalledWith(
      expect.stringContaining('something broke')
    )
  })

  it('exits with code 1', () => {
    handleFatalError(new Error('boom'))
    expect(process.exit).toHaveBeenCalledWith(1)
  })

  it('handles non-Error values (string)', () => {
    handleFatalError('plain string error')
    expect(process.stderr.write).toHaveBeenCalledWith(
      expect.stringContaining('plain string error')
    )
  })

  it('handles non-Error values (object)', () => {
    handleFatalError({ code: 42 })
    expect(process.stderr.write).toHaveBeenCalledWith(
      expect.stringContaining('[object Object]')
    )
  })
})
```

- [ ] **Step 3: Run tests**

```bash
cd apps/cli && npm test -- test/errors/handler.test.ts
```

Expected: 4 passing tests.

- [ ] **Step 4: Commit**

```bash
git add apps/cli/source/errors/handler.ts apps/cli/test/errors/handler.test.ts
git commit -m "feat(cli): add handleFatalError for clean fatal exits"
```

---

### Task 2: `source/errors/ErrorBoundary.tsx` + tests

**Files:**
- Create: `source/errors/ErrorBoundary.tsx`
- Create: `test/errors/ErrorBoundary.test.tsx`

- [ ] **Step 1: Create `source/errors/ErrorBoundary.tsx`**

```tsx
import { Component, type ReactNode } from 'react'
import { handleFatalError } from './handler.js'

type Props = { children: ReactNode }
type State = { hasError: boolean }

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(err: unknown): void {
    handleFatalError(err)
  }

  render() {
    if (this.state.hasError) return null
    return this.props.children
  }
}
```

- [ ] **Step 2: Create `test/errors/ErrorBoundary.test.tsx`**

```tsx
import { render } from 'ink-testing-library'
import { Text } from 'ink'
import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockHandleFatalError } = vi.hoisted(() => ({
  mockHandleFatalError: vi.fn(),
}))

vi.mock('../../source/errors/handler.js', () => ({
  handleFatalError: mockHandleFatalError,
}))

import ErrorBoundary from '../../source/errors/ErrorBoundary.js'

function Bomb(): never {
  throw new Error('render exploded')
}

function Safe() {
  return <Text>safe content</Text>
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Suppress React's console.error for expected boundary errors
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('calls handleFatalError when a child throws during render', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>
    )
    expect(mockHandleFatalError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'render exploded' })
    )
  })

  it('does not call handleFatalError when children render without error', () => {
    render(
      <ErrorBoundary>
        <Safe />
      </ErrorBoundary>
    )
    expect(mockHandleFatalError).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 3: Run tests**

```bash
cd apps/cli && npm test -- test/errors/ErrorBoundary.test.tsx
```

Expected: 2 passing tests.

- [ ] **Step 4: Commit**

```bash
git add apps/cli/source/errors/ErrorBoundary.tsx apps/cli/test/errors/ErrorBoundary.test.tsx
git commit -m "feat(cli): add ErrorBoundary component for render crash handling"
```

---

### Task 3: Update `source/cli.tsx` + listener tests

**Files:**
- Modify: `source/cli.tsx`
- Create: `test/errors/cli-listeners.test.ts`

- [ ] **Step 1: Update `source/cli.tsx`**

Replace the entire file:

```tsx
#!/usr/bin/env node
import { render } from 'ink'
import App from './ChatApp.js'
import ErrorBoundary from './errors/ErrorBoundary.js'
import { handleFatalError } from './errors/handler.js'

process.on('uncaughtException', handleFatalError)
process.on('unhandledRejection', handleFatalError)

render(<ErrorBoundary><App /></ErrorBoundary>)
```

- [ ] **Step 2: Create `test/errors/cli-listeners.test.ts`**

```ts
import { describe, expect, it, vi } from 'vitest'

vi.mock('ink', () => ({ render: vi.fn() }))
vi.mock('../source/ChatApp.js', () => ({ default: vi.fn() }))
vi.mock('../source/errors/ErrorBoundary.js', () => ({ default: vi.fn() }))
vi.mock('../source/errors/handler.js', () => ({ handleFatalError: vi.fn() }))

describe('cli process listeners', () => {
  it('registers uncaughtException and unhandledRejection handlers', async () => {
    const beforeUncaught = process.listenerCount('uncaughtException')
    const beforeUnhandled = process.listenerCount('unhandledRejection')

    await import('../source/cli.js')

    expect(process.listenerCount('uncaughtException')).toBeGreaterThan(beforeUncaught)
    expect(process.listenerCount('unhandledRejection')).toBeGreaterThan(beforeUnhandled)
  })
})
```

- [ ] **Step 3: Run all error boundary tests**

```bash
cd apps/cli && npm test -- test/errors/
```

Expected: 7 passing tests across all three files.

- [ ] **Step 4: Run the full test suite**

```bash
cd apps/cli && npm test
```

Expected: all existing tests still pass.

- [ ] **Step 5: Commit**

```bash
git add apps/cli/source/cli.tsx apps/cli/test/errors/cli-listeners.test.ts
git commit -m "feat(cli): wire ErrorBoundary and process-level error handlers in cli entry"
```
