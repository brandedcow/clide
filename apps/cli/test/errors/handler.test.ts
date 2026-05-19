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
    expect(process.exit).toHaveBeenCalledWith(1)
  })

  it('handles non-Error values (object)', () => {
    handleFatalError({ code: 42 })
    expect(process.stderr.write).toHaveBeenCalledWith(
      expect.stringContaining('[object Object]')
    )
    expect(process.exit).toHaveBeenCalledWith(1)
  })
})
