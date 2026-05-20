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
import type { components } from "@clide/schema";
type ModelInfo = components["schemas"]["OllamaModelInfo"];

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
