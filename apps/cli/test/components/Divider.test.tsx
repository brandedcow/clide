import { render } from 'ink-testing-library'
import React from 'react'
import { describe, expect, it, vi } from 'vitest'

const { mockUseTerminalWidth } = vi.hoisted(() => {
  const mockUseTerminalWidth = vi.fn<[], number>()
  return { mockUseTerminalWidth }
})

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
