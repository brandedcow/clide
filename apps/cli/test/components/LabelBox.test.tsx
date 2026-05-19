import { render } from 'ink-testing-library'
import { Text } from 'ink'
import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders title in top border', () => {
    const { lastFrame } = render(<LabelBox title="Test"><Text>child</Text></LabelBox>)
    expect(lastFrame()).toContain('Test')
  })

  it('renders children', () => {
    const { lastFrame } = render(<LabelBox title="Box"><Text>hello world</Text></LabelBox>)
    expect(lastFrame()).toContain('hello world')
  })

  it('starts top border with ╭─', () => {
    const { lastFrame } = render(<LabelBox title="X"><></></LabelBox>)
    expect(lastFrame()).toContain('╭─')
  })
})
