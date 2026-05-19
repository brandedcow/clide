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
    const { lastFrame: withUndefined } = render(
      <ChatHistory messages={MESSAGES} streaming={undefined} />
    )
    const { lastFrame: withStreaming } = render(
      <ChatHistory messages={MESSAGES} streaming="secret-token-xyz" />
    )
    expect(withUndefined()).not.toContain('secret-token-xyz')
    expect(withStreaming()).toContain('secret-token-xyz')
  })
})
