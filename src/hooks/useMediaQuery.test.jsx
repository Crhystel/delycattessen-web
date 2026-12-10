import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import useMediaQuery from './useMediaQuery'

// jsdom has no matchMedia: a tiny controllable fake.
function installMatchMedia(initialMatches) {
  const state = { matches: initialMatches, listeners: new Set() }
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      get matches() {
        return state.matches
      },
      addEventListener: (_, handler) => state.listeners.add(handler),
      removeEventListener: (_, handler) => state.listeners.delete(handler),
    })),
  )
  return {
    state,
    set(matches) {
      state.matches = matches
      state.listeners.forEach((handler) => handler())
    },
  }
}

describe('useMediaQuery', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns whether the query matches right now', () => {
    installMatchMedia(true)

    const { result } = renderHook(() => useMediaQuery('(min-width: 1024px)'))

    expect(result.current).toBe(true)
    expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 1024px)')
  })

  it('updates when the media query changes', () => {
    const media = installMatchMedia(false)
    const { result } = renderHook(() => useMediaQuery('(min-width: 1024px)'))
    expect(result.current).toBe(false)

    act(() => media.set(true))

    expect(result.current).toBe(true)
  })

  it('unsubscribes on unmount', () => {
    const media = installMatchMedia(false)
    const { unmount } = renderHook(() => useMediaQuery('(min-width: 1024px)'))
    expect(media.state.listeners.size).toBe(1)

    unmount()

    expect(media.state.listeners.size).toBe(0)
  })
})
