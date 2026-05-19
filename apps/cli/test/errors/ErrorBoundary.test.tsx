import { render } from 'ink-testing-library'
import { Text } from 'ink'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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

  afterEach(() => {
    vi.restoreAllMocks()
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
