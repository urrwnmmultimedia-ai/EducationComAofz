import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { throttled } from './useLive'

describe('throttled', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('merges a burst into one run and keeps the minimum gap', () => {
    const run = vi.fn()
    const t = throttled(run, 10_000, () => 1_000, () => true)
    t.poke()
    t.poke()
    vi.advanceTimersByTime(1_000)
    expect(run).toHaveBeenCalledTimes(1)
    t.poke()
    vi.advanceTimersByTime(9_000)
    expect(run).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1_000)
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('waits while the tab is hidden and runs after wake', () => {
    const run = vi.fn()
    let visible = false
    const t = throttled(run, 0, () => 10, () => visible)
    t.poke()
    vi.advanceTimersByTime(100)
    expect(run).not.toHaveBeenCalled()
    visible = true
    t.wake()
    vi.advanceTimersByTime(10)
    expect(run).toHaveBeenCalledTimes(1)
  })
})
