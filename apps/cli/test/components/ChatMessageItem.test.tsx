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
