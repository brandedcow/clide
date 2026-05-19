# CLI Testing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a complete unit and integration test suite for `apps/cli` covering services, hooks, components, and the top-level ChatApp.

**Architecture:** Tests live in `apps/cli/test/` mirroring the source structure. Service tests use `vi.stubGlobal`/`vi.mock` to intercept fetch and the OpenAI SDK. Component tests use `ink-testing-library` to render Ink components in a Node environment. Integration tests drive ChatApp via simulated stdin.

**Tech Stack:** Vitest 4, ink-testing-library 4, `vi.mock` / `vi.hoisted`, React 19 automatic JSX transform via esbuild.

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `apps/cli/vitest.config.ts` | Enable TSX transform, set Node environment |
| Create | `apps/cli/test/services/backend.test.ts` | Unit tests for `fetchModelInfo` |
| Create | `apps/cli/test/services/openai.test.ts` | Unit tests for `streamChatResponse` |
| Create | `apps/cli/test/hooks/useTerminalWidth.test.tsx` | Unit tests for `useTerminalWidth` |
| Create | `apps/cli/test/components/ChatMessageItem.test.tsx` | Render tests for `ChatMessageItem` |
| Create | `apps/cli/test/components/ChatHistory.test.tsx` | Render tests for `ChatHistory` |
| Create | `apps/cli/test/components/Divider.test.tsx` | Render tests for `Divider` |
| Create | `apps/cli/test/components/LabelBox.test.tsx` | Render tests for `LabelBox` |
| Create | `apps/cli/test/components/WelcomeBanner.test.tsx` | Render tests for `WelcomeBanner` |
| Create | `apps/cli/test/ChatApp.test.tsx` | Integration tests for `ChatApp` |

---

## Task 1: Vitest Config

**Files:**
- Create: `apps/cli/vitest.config.ts`

- [ ] **Step 1: Create vitest config**

  Vitest 4 uses esbuild by default. It needs `jsx: 'automatic'` to handle `.tsx` files using React 19's automatic JSX runtime. No new packages required.

  ```ts
  // apps/cli/vitest.config.ts
  import { defineConfig } from 'vitest/config'

  export default defineConfig({
    esbuild: {
      jsx: 'automatic',
      jsxImportSource: 'react',
    },
    test: {
      environment: 'node',
    },
  })
  ```

- [ ] **Step 2: Verify the existing smoke test still passes**

  Run from `apps/cli/`:
  ```bash
  npm test
  ```
  Expected: `✓ test/smoke.test.js > smoke` — 1 test passed.

- [ ] **Step 3: Commit**

  ```bash
  git add apps/cli/vitest.config.ts
  git commit -m "test(cli): add vitest config with TSX/JSX transform"
  ```

---

## Task 2: Service test — `fetchModelInfo`

**Files:**
- Create: `apps/cli/test/services/backend.test.ts`
- Reference: `apps/cli/source/services/backend.ts`

Key detail: `BACKEND_BASE_URL` is captured at module load time (`const BACKEND_BASE_URL = process.env["BACKEND_URL"] ?? ...`). Testing the env var requires `vi.resetModules()` + a dynamic import inside the test to get a fresh module.

- [ ] **Step 1: Create the test file**

  ```ts
  // apps/cli/test/services/backend.test.ts
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
  import { fetchModelInfo } from '../../source/services/backend.js'

  const MODEL_INFO = {
    name: 'qwen3',
    digest: 'abc123',
    family: 'qwen',
    parameter_size: '27B',
    quantization_level: 'Q4_K_M',
    context_length: 32768,
    size_bytes: 15_000_000_000,
  }

  describe('fetchModelInfo', () => {
    beforeEach(() => {
      vi.stubGlobal('fetch', vi.fn())
    })
    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it('returns parsed ModelInfo on 200 response', async () => {
      vi.mocked(fetch).mockResolvedValue(
        new Response(JSON.stringify(MODEL_INFO), { status: 200 })
      )
      const result = await fetchModelInfo('qwen3')
      expect(result).toEqual(MODEL_INFO)
    })

    it('returns null on non-ok response', async () => {
      vi.mocked(fetch).mockResolvedValue(new Response('Not Found', { status: 404 }))
      expect(await fetchModelInfo('qwen3')).toBeNull()
    })

    it('returns null on network error', async () => {
      vi.mocked(fetch).mockRejectedValue(new Error('Network failure'))
      expect(await fetchModelInfo('qwen3')).toBeNull()
    })

    it('returns null on abort (timeout)', async () => {
      vi.mocked(fetch).mockRejectedValue(new DOMException('The operation was aborted', 'AbortError'))
      expect(await fetchModelInfo('qwen3')).toBeNull()
    })

    it('encodes the model name in the URL', async () => {
      vi.mocked(fetch).mockResolvedValue(new Response('', { status: 404 }))
      await fetchModelInfo('org/model:tag')
      expect(vi.mocked(fetch)).toHaveBeenCalledWith(
        expect.stringContaining('org%2Fmodel%3Atag'),
        expect.any(Object)
      )
    })

    it('uses BACKEND_URL env var when set', async () => {
      vi.unstubAllGlobals()
      vi.resetModules()
      process.env['BACKEND_URL'] = 'http://custom:9999'
      try {
        const { fetchModelInfo: freshFetch } = await import(
          '../../source/services/backend.js'
        )
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })))
        await freshFetch('test-model')
        expect(vi.mocked(fetch)).toHaveBeenCalledWith(
          'http://custom:9999/models/test-model',
          expect.any(Object)
        )
      } finally {
        delete process.env['BACKEND_URL']
        vi.resetModules()
      }
    })
  })
  ```

- [ ] **Step 2: Run and verify**

  ```bash
  npm test -- --reporter=verbose test/services/backend.test.ts
  ```
  Expected: 6 tests, all green.

- [ ] **Step 3: Commit**

  ```bash
  git add apps/cli/test/services/backend.test.ts
  git commit -m "test(cli): add fetchModelInfo unit tests"
  ```

---

## Task 3: Service test — `streamChatResponse`

**Files:**
- Create: `apps/cli/test/services/openai.test.ts`
- Reference: `apps/cli/source/services/openai.ts`

Key detail: `client` is a module-level singleton (`const client = new OpenAI(...)`). `vi.mock` is hoisted before imports run, so `new OpenAI(...)` in the source calls our mock constructor. We use `vi.hoisted` to share mock references between the `vi.mock` factory (which runs in a hoisted scope) and the test bodies.

The source registers event handlers via `runner.on('response.output_text.delta', handler)` synchronously before `await runner.finalResponse()`. Tests capture registered handlers by inspecting `mockOn.mock.calls`.

- [ ] **Step 1: Create the test file**

  ```ts
  // apps/cli/test/services/openai.test.ts
  import { beforeEach, describe, expect, it, vi } from 'vitest'

  const { mockOn, mockFinalResponse, mockStream } = vi.hoisted(() => ({
    mockOn: vi.fn(),
    mockFinalResponse: vi.fn(),
    mockStream: vi.fn(),
  }))

  vi.mock('openai', () => ({
    default: vi.fn().mockImplementation(() => ({
      responses: { stream: mockStream },
    })),
  }))

  import { streamChatResponse } from '../../source/services/openai.js'

  function getDeltaHandler(): (event: { delta: string }) => void {
    const call = mockOn.mock.calls.find(([event]) => event === 'response.output_text.delta')
    if (!call) throw new Error('No delta handler registered')
    return call[1] as (event: { delta: string }) => void
  }

  describe('streamChatResponse', () => {
    beforeEach(() => {
      mockOn.mockReset()
      mockFinalResponse.mockReset()
      mockStream.mockReset()
      mockStream.mockReturnValue({ on: mockOn, finalResponse: mockFinalResponse })
      mockFinalResponse.mockResolvedValue(undefined)
    })

    it('calls onDelta for each response.output_text.delta event', async () => {
      const onDelta = vi.fn()
      const promise = streamChatResponse('Hello', { onDelta })

      const handler = getDeltaHandler()
      handler({ delta: 'Hi' })
      handler({ delta: ' there' })

      await promise

      expect(onDelta).toHaveBeenCalledTimes(2)
      expect(onDelta).toHaveBeenNthCalledWith(1, 'Hi')
      expect(onDelta).toHaveBeenNthCalledWith(2, ' there')
    })

    it('resolves after finalResponse completes', async () => {
      let resolved = false
      let resolveFinally!: () => void
      mockFinalResponse.mockImplementation(
        () => new Promise<void>((resolve) => { resolveFinally = resolve })
      )

      const promise = streamChatResponse('Hello', { onDelta: vi.fn() }).then(() => { resolved = true })

      expect(resolved).toBe(false)
      resolveFinally()
      await promise
      expect(resolved).toBe(true)
    })

    it('propagates errors thrown by the stream runner', async () => {
      mockFinalResponse.mockRejectedValue(new Error('Stream failed'))
      await expect(
        streamChatResponse('Hello', { onDelta: vi.fn() })
      ).rejects.toThrow('Stream failed')
    })

    it('passes the model option to stream when provided', async () => {
      await streamChatResponse('Hello', { onDelta: vi.fn(), model: 'custom-model' })
      expect(mockStream).toHaveBeenCalledWith(
        expect.objectContaining({ model: 'custom-model' })
      )
    })
  })
  ```

- [ ] **Step 2: Run and verify**

  ```bash
  npm test -- --reporter=verbose test/services/openai.test.ts
  ```
  Expected: 4 tests, all green.

- [ ] **Step 3: Commit**

  ```bash
  git add apps/cli/test/services/openai.test.ts
  git commit -m "test(cli): add streamChatResponse unit tests"
  ```

---

## Task 4: Leaf component tests — `ChatMessageItem` and `ChatHistory`

**Files:**
- Create: `apps/cli/test/components/ChatMessageItem.test.tsx`
- Create: `apps/cli/test/components/ChatHistory.test.tsx`

These components have no external dependencies or hooks to mock — plain render tests.

- [ ] **Step 1: Create ChatMessageItem test**

  ```tsx
  // apps/cli/test/components/ChatMessageItem.test.tsx
  import { render } from 'ink-testing-library'
  import React from 'react'
  import { describe, expect, it } from 'vitest'
  import ChatMessageItem from '../../source/components/Chat/ChatMessageItem.js'

  describe('ChatMessageItem', () => {
    it('renders user message with ❯ prefix', () => {
      const { lastFrame } = render(
        <ChatMessageItem id="1" role="user" content="Hello" />
      )
      expect(lastFrame()).toContain('❯')
      expect(lastFrame()).toContain('Hello')
    })

    it('renders assistant message with ⏺ prefix', () => {
      const { lastFrame } = render(
        <ChatMessageItem id="2" role="assistant" content="World" />
      )
      expect(lastFrame()).toContain('⏺')
      expect(lastFrame()).toContain('World')
    })

    it('does not use ❯ prefix for assistant messages', () => {
      const { lastFrame } = render(
        <ChatMessageItem id="2" role="assistant" content="World" />
      )
      expect(lastFrame()).not.toContain('❯')
    })

    it('does not use ⏺ prefix for user messages', () => {
      const { lastFrame } = render(
        <ChatMessageItem id="1" role="user" content="Hello" />
      )
      expect(lastFrame()).not.toContain('⏺')
    })
  })
  ```

- [ ] **Step 2: Create ChatHistory test**

  ```tsx
  // apps/cli/test/components/ChatHistory.test.tsx
  import { render } from 'ink-testing-library'
  import React from 'react'
  import { describe, expect, it } from 'vitest'
  import ChatHistory from '../../source/components/Chat/ChatHistory.js'

  const MESSAGES = [
    { id: '1', role: 'user' as const, content: 'Hello' },
    { id: '2', role: 'assistant' as const, content: 'World' },
  ]

  describe('ChatHistory', () => {
    it('renders no message prefixes when empty and no streaming', () => {
      const { lastFrame } = render(<ChatHistory messages={[]} streaming={undefined} />)
      expect(lastFrame()).not.toContain('❯')
      expect(lastFrame()).not.toContain('⏺')
    })

    it('renders all messages', () => {
      const { lastFrame } = render(<ChatHistory messages={MESSAGES} streaming={undefined} />)
      expect(lastFrame()).toContain('Hello')
      expect(lastFrame()).toContain('World')
    })

    it('renders streaming text when provided', () => {
      const { lastFrame } = render(<ChatHistory messages={[]} streaming="Loading..." />)
      expect(lastFrame()).toContain('Loading...')
    })

    it('renders both messages and streaming text together', () => {
      const { lastFrame } = render(<ChatHistory messages={MESSAGES} streaming="Typing..." />)
      expect(lastFrame()).toContain('Hello')
      expect(lastFrame()).toContain('World')
      expect(lastFrame()).toContain('Typing...')
    })

    it('does not render streaming text when undefined', () => {
      const { lastFrame } = render(<ChatHistory messages={MESSAGES} streaming={undefined} />)
      expect(lastFrame()).not.toContain('undefined')
    })
  })
  ```

- [ ] **Step 3: Run and verify**

  ```bash
  npm test -- --reporter=verbose test/components/ChatMessageItem.test.tsx test/components/ChatHistory.test.tsx
  ```
  Expected: 9 tests total, all green.

- [ ] **Step 4: Commit**

  ```bash
  git add apps/cli/test/components/ChatMessageItem.test.tsx apps/cli/test/components/ChatHistory.test.tsx
  git commit -m "test(cli): add ChatMessageItem and ChatHistory render tests"
  ```

---

## Task 5: Hook test — `useTerminalWidth`

**Files:**
- Create: `apps/cli/test/hooks/useTerminalWidth.test.tsx`
- Reference: `apps/cli/source/hooks/useTerminalWidth.ts`

Strategy: mock `ink`'s `useStdout` to return a controllable fake stdout. Use a thin React component wrapper to render the hook output as text, which `ink-testing-library` can capture via `lastFrame()`.

- [ ] **Step 1: Create the test file**

  ```tsx
  // apps/cli/test/hooks/useTerminalWidth.test.tsx
  import { render } from 'ink-testing-library'
  import React from 'react'
  import { beforeEach, describe, expect, it, vi } from 'vitest'

  const mockStdout = {
    columns: 80,
    on: vi.fn(),
    off: vi.fn(),
  }

  vi.mock('ink', async (importOriginal) => {
    const actual = await importOriginal<typeof import('ink')>()
    return {
      ...actual,
      useStdout: () => ({ stdout: mockStdout }),
    }
  })

  import { useTerminalWidth } from '../../source/hooks/useTerminalWidth.js'

  function WidthDisplay() {
    const width = useTerminalWidth()
    // Render using the real Text from ink (spread via importOriginal above)
    const { Text } = require('ink')
    return <Text>{String(width)}</Text>
  }

  describe('useTerminalWidth', () => {
    beforeEach(() => {
      mockStdout.columns = 80
      mockStdout.on.mockClear()
      mockStdout.off.mockClear()
    })

    it('returns initial value from stdout.columns', () => {
      const { lastFrame } = render(<WidthDisplay />)
      expect(lastFrame()).toBe('80')
    })

    it('updates when stdout emits resize', () => {
      const { lastFrame } = render(<WidthDisplay />)

      const resizeHandler = mockStdout.on.mock.calls.find(
        ([event]: [string]) => event === 'resize'
      )?.[1] as (() => void) | undefined
      if (!resizeHandler) throw new Error('resize handler not registered')

      mockStdout.columns = 120
      resizeHandler()

      expect(lastFrame()).toBe('120')
    })

    it('removes the resize listener on unmount', () => {
      const { unmount } = render(<WidthDisplay />)

      const registeredHandler = mockStdout.on.mock.calls.find(
        ([event]: [string]) => event === 'resize'
      )?.[1]

      unmount()

      expect(mockStdout.off).toHaveBeenCalledWith('resize', registeredHandler)
    })

    it('clamps to 4 when stdout.columns is 0', () => {
      mockStdout.columns = 0
      const { lastFrame } = render(<WidthDisplay />)
      expect(lastFrame()).toBe('4')
    })
  })
  ```

- [ ] **Step 2: Run and verify**

  ```bash
  npm test -- --reporter=verbose test/hooks/useTerminalWidth.test.tsx
  ```
  Expected: 4 tests, all green.

- [ ] **Step 3: Commit**

  ```bash
  git add apps/cli/test/hooks/useTerminalWidth.test.tsx
  git commit -m "test(cli): add useTerminalWidth hook tests"
  ```

---

## Task 6: Component tests — `Divider` and `LabelBox`

**Files:**
- Create: `apps/cli/test/components/Divider.test.tsx`
- Create: `apps/cli/test/components/LabelBox.test.tsx`

Both depend on `useTerminalWidth`. Mock the hook module directly (cleaner than mocking `useStdout`). `LabelBox` additionally calls `measureElement` from `ink`.

- [ ] **Step 1: Create Divider test**

  ```tsx
  // apps/cli/test/components/Divider.test.tsx
  import { render } from 'ink-testing-library'
  import React from 'react'
  import { beforeEach, describe, expect, it, vi } from 'vitest'

  const mockUseTerminalWidth = vi.fn<[], number>()

  vi.mock('../../source/hooks/useTerminalWidth.js', () => ({
    useTerminalWidth: mockUseTerminalWidth,
  }))

  import Divider from '../../source/components/Divider.js'

  describe('Divider', () => {
    it('renders dashes filling width minus 2', () => {
      mockUseTerminalWidth.mockReturnValue(20)
      const { lastFrame } = render(<Divider />)
      expect(lastFrame()).toBe('─'.repeat(18))
    })

    it('renders at least 2 dashes when computed width is below minimum', () => {
      // useTerminalWidth returns 3 → cols = 3-2 = 1 → Math.max(2, 1) = 2
      mockUseTerminalWidth.mockReturnValue(3)
      const { lastFrame } = render(<Divider />)
      expect(lastFrame()).toBe('─'.repeat(2))
    })
  })
  ```

- [ ] **Step 2: Create LabelBox test**

  ```tsx
  // apps/cli/test/components/LabelBox.test.tsx
  import { render } from 'ink-testing-library'
  import React from 'react'
  import { describe, expect, it, vi } from 'vitest'

  vi.mock('../../source/hooks/useTerminalWidth.js', () => ({
    useTerminalWidth: vi.fn().mockReturnValue(80),
  }))

  vi.mock('ink', async (importOriginal) => {
    const actual = await importOriginal<typeof import('ink')>()
    return {
      ...actual,
      measureElement: vi.fn().mockReturnValue({ width: 80, height: 1 }),
    }
  })

  import LabelBox from '../../source/components/LabelBox.js'

  describe('LabelBox', () => {
    it('renders title in top border', () => {
      const { lastFrame } = render(<LabelBox title="Test">child</LabelBox>)
      expect(lastFrame()).toContain('Test')
    })

    it('renders children', () => {
      const { lastFrame } = render(<LabelBox title="Box">hello world</LabelBox>)
      expect(lastFrame()).toContain('hello world')
    })

    it('starts top border with ╭─', () => {
      const { lastFrame } = render(<LabelBox title="X"><></></LabelBox>)
      expect(lastFrame()).toContain('╭─')
    })
  })
  ```

- [ ] **Step 3: Run and verify**

  ```bash
  npm test -- --reporter=verbose test/components/Divider.test.tsx test/components/LabelBox.test.tsx
  ```
  Expected: 5 tests, all green.

- [ ] **Step 4: Commit**

  ```bash
  git add apps/cli/test/components/Divider.test.tsx apps/cli/test/components/LabelBox.test.tsx
  git commit -m "test(cli): add Divider and LabelBox render tests"
  ```

---

## Task 7: Component test — `WelcomeBanner`

**Files:**
- Create: `apps/cli/test/components/WelcomeBanner.test.tsx`
- Reference: `apps/cli/source/components/WelcomeBanner.tsx`, `apps/cli/source/types/api.ts`

`WelcomeBanner` delegates layout to `LabelBox`, which uses `useTerminalWidth` and `measureElement`. Mock both. Verify all conditional display logic (null info, context length formatting, size_bytes formatting).

- [ ] **Step 1: Create the test file**

  ```tsx
  // apps/cli/test/components/WelcomeBanner.test.tsx
  import { render } from 'ink-testing-library'
  import React from 'react'
  import { describe, expect, it, vi } from 'vitest'

  vi.mock('../../source/hooks/useTerminalWidth.js', () => ({
    useTerminalWidth: vi.fn().mockReturnValue(80),
  }))

  vi.mock('ink', async (importOriginal) => {
    const actual = await importOriginal<typeof import('ink')>()
    return {
      ...actual,
      measureElement: vi.fn().mockReturnValue({ width: 80, height: 1 }),
    }
  })

  import WelcomeBanner from '../../source/components/WelcomeBanner.js'
  import type { ModelInfo } from '../../source/types/api.js'

  const BASE_INFO: ModelInfo = {
    name: 'qwen3',
    digest: 'abc123',
    family: 'qwen',
    parameter_size: '27B',
    quantization_level: 'Q4_K_M',
    context_length: 32768,
    size_bytes: 15_000_000_000,
  }

  describe('WelcomeBanner', () => {
    it('shows welcome text regardless of info', () => {
      const { lastFrame } = render(<WelcomeBanner info={null} />)
      expect(lastFrame()).toContain('Welcome! Type a message to start.')
    })

    it('shows no model metadata when info is null', () => {
      const { lastFrame } = render(<WelcomeBanner info={null} />)
      expect(lastFrame()).not.toContain('qwen3')
    })

    it('shows model name when info is provided', () => {
      const { lastFrame } = render(<WelcomeBanner info={BASE_INFO} />)
      expect(lastFrame()).toContain('qwen3')
    })

    it('shows parameter_size', () => {
      const { lastFrame } = render(<WelcomeBanner info={BASE_INFO} />)
      expect(lastFrame()).toContain('27B')
    })

    it('shows quantization_level', () => {
      const { lastFrame } = render(<WelcomeBanner info={BASE_INFO} />)
      expect(lastFrame()).toContain('Q4_K_M')
    })

    it('formats context_length >= 1000 as Xk ctx', () => {
      // Math.round(32768 / 1000) = 33
      const { lastFrame } = render(<WelcomeBanner info={{ ...BASE_INFO, context_length: 32768 }} />)
      expect(lastFrame()).toContain('33k ctx')
    })

    it('formats context_length < 1000 as raw number', () => {
      const { lastFrame } = render(<WelcomeBanner info={{ ...BASE_INFO, context_length: 512 }} />)
      expect(lastFrame()).toContain('512 ctx')
    })

    it('formats size_bytes as X.X GB', () => {
      // 15_000_000_000 / 1e9 = 15.0
      const { lastFrame } = render(<WelcomeBanner info={BASE_INFO} />)
      expect(lastFrame()).toContain('15.0 GB')
    })

    it('omits context_length when null', () => {
      const { lastFrame } = render(<WelcomeBanner info={{ ...BASE_INFO, context_length: null }} />)
      expect(lastFrame()).not.toContain('ctx')
    })

    it('omits size_bytes when null', () => {
      const { lastFrame } = render(<WelcomeBanner info={{ ...BASE_INFO, size_bytes: null }} />)
      expect(lastFrame()).not.toContain('GB')
    })
  })
  ```

- [ ] **Step 2: Run and verify**

  ```bash
  npm test -- --reporter=verbose test/components/WelcomeBanner.test.tsx
  ```
  Expected: 10 tests, all green.

- [ ] **Step 3: Commit**

  ```bash
  git add apps/cli/test/components/WelcomeBanner.test.tsx
  git commit -m "test(cli): add WelcomeBanner render tests"
  ```

---

## Task 8: Integration test — `ChatApp`

**Files:**
- Create: `apps/cli/test/ChatApp.test.tsx`
- Reference: `apps/cli/source/ChatApp.tsx`

Mock both services and all layout dependencies. Drive input via `stdin.write` from ink-testing-library. Use `vi.waitFor` to await async state updates (fetch on mount, stream completion). Writing to stdin character-by-character then `\r` (Enter) triggers TextInput's `onSubmit`.

- [ ] **Step 1: Create the test file**

  ```tsx
  // apps/cli/test/ChatApp.test.tsx
  import { render } from 'ink-testing-library'
  import React from 'react'
  import { beforeEach, describe, expect, it, vi } from 'vitest'

  // Mock layout deps so LabelBox and Divider render without real terminal
  vi.mock('./source/hooks/useTerminalWidth.js', () => ({
    useTerminalWidth: vi.fn().mockReturnValue(80),
  }))

  vi.mock('ink', async (importOriginal) => {
    const actual = await importOriginal<typeof import('ink')>()
    return {
      ...actual,
      measureElement: vi.fn().mockReturnValue({ width: 80, height: 1 }),
    }
  })

  // Mock services
  const mockFetchModelInfo = vi.fn()
  const mockStreamChatResponse = vi.fn()

  vi.mock('../source/services/backend.js', () => ({
    fetchModelInfo: mockFetchModelInfo,
  }))

  vi.mock('../source/services/openai.js', () => ({
    defaultModel: 'test-model',
    streamChatResponse: mockStreamChatResponse,
  }))

  import ChatApp from '../source/ChatApp.js'

  async function typeAndSubmit(stdin: NodeJS.WritableStream, text: string) {
    stdin.write(text)
    stdin.write('\r')
  }

  describe('ChatApp', () => {
    beforeEach(() => {
      mockFetchModelInfo.mockResolvedValue(null)
      mockStreamChatResponse.mockResolvedValue(undefined)
    })

    it('renders welcome banner on mount', () => {
      const { lastFrame } = render(<ChatApp />)
      expect(lastFrame()).toContain('Welcome! Type a message to start.')
    })

    it('calls fetchModelInfo with defaultModel on mount', async () => {
      render(<ChatApp />)
      await vi.waitFor(() => {
        expect(mockFetchModelInfo).toHaveBeenCalledWith('test-model')
      })
    })

    it('displays model name after fetchModelInfo resolves', async () => {
      mockFetchModelInfo.mockResolvedValue({
        name: 'qwen3',
        digest: 'abc',
        family: null,
        parameter_size: '27B',
        quantization_level: null,
        context_length: null,
        size_bytes: null,
      })
      const { lastFrame } = render(<ChatApp />)
      await vi.waitFor(() => {
        expect(lastFrame()).toContain('qwen3')
      })
    })

    it('adds user message to history on submit', async () => {
      const { stdin, lastFrame } = render(<ChatApp />)
      await typeAndSubmit(stdin, 'Hello')
      await vi.waitFor(() => {
        expect(lastFrame()).toContain('❯')
        expect(lastFrame()).toContain('Hello')
      })
    })

    it('calls streamChatResponse with the submitted input', async () => {
      const { stdin } = render(<ChatApp />)
      await typeAndSubmit(stdin, 'Test message')
      await vi.waitFor(() => {
        expect(mockStreamChatResponse).toHaveBeenCalledWith(
          'Test message',
          expect.objectContaining({ onDelta: expect.any(Function) })
        )
      })
    })

    it('accumulates delta tokens into the assistant reply', async () => {
      mockStreamChatResponse.mockImplementation(
        async (_input: string, { onDelta }: { onDelta: (d: string) => void }) => {
          onDelta('Partial ')
          onDelta('response')
        }
      )
      const { stdin, lastFrame } = render(<ChatApp />)
      await typeAndSubmit(stdin, 'Hello')
      await vi.waitFor(() => {
        expect(lastFrame()).toContain('⏺')
        expect(lastFrame()).toContain('Partial response')
      })
    })

    it('clears streaming state after stream completes', async () => {
      let resolveStream!: () => void
      mockStreamChatResponse.mockImplementation(
        () => new Promise<void>((resolve) => { resolveStream = resolve })
      )
      const { stdin, lastFrame } = render(<ChatApp />)
      await typeAndSubmit(stdin, 'Hello')

      // While streaming, no ⏺ message yet
      expect(lastFrame()).not.toContain('⏺')

      resolveStream()

      await vi.waitFor(() => {
        // After stream ends, assistant message is in history
        expect(lastFrame()).toContain('⏺')
      })
    })

    it('shows error message in history when streamChatResponse rejects', async () => {
      mockStreamChatResponse.mockRejectedValue(new Error('Connection refused'))
      const { stdin, lastFrame } = render(<ChatApp />)
      await typeAndSubmit(stdin, 'Hello')
      await vi.waitFor(() => {
        expect(lastFrame()).toContain('Error: Connection refused')
      })
    })

    it('does not call streamChatResponse for empty input', async () => {
      const { stdin } = render(<ChatApp />)
      stdin.write('\r')
      await vi.waitFor(() => {
        expect(mockStreamChatResponse).not.toHaveBeenCalled()
      })
    })

    it('does not call streamChatResponse for whitespace-only input', async () => {
      const { stdin } = render(<ChatApp />)
      await typeAndSubmit(stdin, '   ')
      await vi.waitFor(() => {
        expect(mockStreamChatResponse).not.toHaveBeenCalled()
      })
    })
  })
  ```

- [ ] **Step 2: Run and verify**

  ```bash
  npm test -- --reporter=verbose test/ChatApp.test.tsx
  ```
  Expected: 10 tests, all green.

- [ ] **Step 3: Run the full suite**

  ```bash
  npm test
  ```
  Expected: all test files pass, including the original smoke test.

- [ ] **Step 4: Commit**

  ```bash
  git add apps/cli/test/ChatApp.test.tsx
  git commit -m "test(cli): add ChatApp integration tests"
  ```

---

## Self-Review

**Spec coverage:**
- Vitest config → Task 1 ✓
- `fetchModelInfo` (200, 404, network error, abort, env var, URL encoding) → Task 2 ✓
- `streamChatResponse` (delta events, finalResponse, error propagation, model option) → Task 3 ✓
- `ChatMessageItem` (user/assistant prefix) → Task 4 ✓
- `ChatHistory` (empty, messages, streaming, both) → Task 4 ✓
- `useTerminalWidth` (initial, resize, cleanup, clamp) → Task 5 ✓
- `Divider` (width calc, minimum) → Task 6 ✓
- `LabelBox` (title, children, border) → Task 6 ✓
- `WelcomeBanner` (null info, name, params, context_length formats, size_bytes, null fields) → Task 7 ✓
- `ChatApp` (mount, fetch, submit, stream, error, empty input, whitespace) → Task 8 ✓

**Placeholder scan:** No TBD/TODO/placeholder text present. All steps contain complete code.

**Type consistency:**
- `ChatMessage` type (id, role, content) is consistent across Tasks 4, 8
- `ModelInfo` interface (`name`, `digest`, `family`, `parameter_size`, `quantization_level`, `context_length`, `size_bytes`) is consistent across Tasks 2, 7, 8
- `StreamChatOptions.onDelta` signature consistent across Tasks 3, 8
- Mock paths (`../source/services/backend.js`, `../source/services/openai.js`) in Task 8 are relative to `test/` — verify these resolve correctly from `test/ChatApp.test.tsx`
