import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tokenStore } from '../lib/tokenStore'
import { useIdleLogout } from './useIdleLogout'

const TIMEOUT = 60_000
const START = new Date('2026-03-02T10:00:00Z')

describe('useIdleLogout', () => {
  let onIdle

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(START)
    onIdle = vi.fn()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function mount(props = {}) {
    return renderHook(() => useIdleLogout({ enabled: true, onIdle, timeoutMs: TIMEOUT, ...props }))
  }

  it('records the activity when it starts', () => {
    mount()

    expect(tokenStore.getLastActivity()).toBe(START.getTime())
  })

  it('calls onIdle after the timeout without activity', () => {
    mount()

    vi.advanceTimersByTime(TIMEOUT - 1)
    expect(onIdle).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('calls onIdle only once', () => {
    mount()

    vi.advanceTimersByTime(TIMEOUT * 5)

    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('activity postpones the logout', () => {
    mount()
    vi.advanceTimersByTime(40_000)

    window.dispatchEvent(new Event('mousemove'))
    vi.advanceTimersByTime(40_000)
    expect(onIdle).not.toHaveBeenCalled()

    vi.advanceTimersByTime(20_000)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('shares the activity through the token store (another tab keeps this one alive)', () => {
    mount()
    vi.advanceTimersByTime(50_000)

    tokenStore.touchActivity(Date.now())
    vi.advanceTimersByTime(10_000)

    expect(onIdle).not.toHaveBeenCalled()
  })

  it('does not let activity after a long gap (sleep) revive the session', () => {
    mount()

    vi.setSystemTime(new Date(START.getTime() + 3 * TIMEOUT))
    window.dispatchEvent(new Event('keydown'))

    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('re-checks the clock when the tab becomes visible again', () => {
    mount()

    vi.setSystemTime(new Date(START.getTime() + 2 * TIMEOUT))
    document.dispatchEvent(new Event('visibilitychange'))

    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('does nothing when disabled', () => {
    mount({ enabled: false })

    vi.advanceTimersByTime(TIMEOUT * 2)

    expect(onIdle).not.toHaveBeenCalled()
    expect(tokenStore.getLastActivity()).toBeNull()
  })

  it('does nothing when the timeout is 0 (feature off)', () => {
    mount({ timeoutMs: 0 })

    vi.advanceTimersByTime(TIMEOUT * 2)

    expect(onIdle).not.toHaveBeenCalled()
  })

  it('stops watching on unmount', () => {
    const { unmount } = mount()

    unmount()
    vi.advanceTimersByTime(TIMEOUT * 2)
    window.dispatchEvent(new Event('mousemove'))

    expect(onIdle).not.toHaveBeenCalled()
  })

  it('starts counting only once it becomes enabled (after login)', () => {
    const { rerender } = renderHook(
      ({ enabled }) => useIdleLogout({ enabled, onIdle, timeoutMs: TIMEOUT }),
      { initialProps: { enabled: false } },
    )
    vi.advanceTimersByTime(TIMEOUT * 2)

    rerender({ enabled: true })
    vi.advanceTimersByTime(TIMEOUT - 1)

    expect(onIdle).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onIdle).toHaveBeenCalledTimes(1)
  })
})
