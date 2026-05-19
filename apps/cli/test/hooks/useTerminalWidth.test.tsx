// apps/cli/test/hooks/useTerminalWidth.test.tsx
import { render } from 'ink-testing-library'
import React, { act } from 'react'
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

import { Text } from 'ink'
import { useTerminalWidth } from '../../source/hooks/useTerminalWidth.js'

function WidthDisplay() {
  const width = useTerminalWidth()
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
    act(() => {
      resizeHandler()
    })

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
