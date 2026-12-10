import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Stable toast object: the hook lists it in its effect dependencies.
const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}))
vi.mock('../context/ToastContext', () => ({ useToast: () => toast }))

import { useAsyncData } from './useAsyncData'

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useAsyncData', () => {
  it('starts loading, then exposes the fetched data', async () => {
    const fetcher = vi.fn().mockResolvedValue(['a', 'b'])

    const { result } = renderHook(() => useAsyncData(fetcher, { initialData: [] }))

    expect(result.current.loading).toBe(true)
    expect(result.current.data).toEqual([])
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toEqual(['a', 'b'])
    expect(result.current.error).toBeNull()
    expect(result.current.lastUpdated).toBeInstanceOf(Date)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('exposes the error and toasts it when errorTitle is given', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('Servidor caído'))

    const { result } = renderHook(() =>
      useAsyncData(fetcher, { errorTitle: 'No se pudo cargar' }),
    )

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.error.message).toBe('Servidor caído')
    expect(result.current.loading).toBe(false)
    expect(toast.error).toHaveBeenCalledWith('No se pudo cargar', 'Servidor caído')
  })

  it('does not toast when there is no errorTitle', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('boom'))

    const { result } = renderHook(() => useAsyncData(fetcher))

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('does not fetch while disabled', () => {
    const fetcher = vi.fn().mockResolvedValue([])

    const { result } = renderHook(() => useAsyncData(fetcher, { enabled: false }))

    expect(fetcher).not.toHaveBeenCalled()
    expect(result.current.loading).toBe(false)
  })

  it('fetches when it becomes enabled', async () => {
    const fetcher = vi.fn().mockResolvedValue('ok')
    const { result, rerender } = renderHook(
      ({ enabled }) => useAsyncData(fetcher, { enabled }),
      { initialProps: { enabled: false } },
    )

    rerender({ enabled: true })

    await waitFor(() => expect(result.current.data).toBe('ok'))
  })

  it('reloads when the fetcher identity changes (e.g. another institution)', async () => {
    const first = vi.fn().mockResolvedValue('sede-1')
    const second = vi.fn().mockResolvedValue('sede-2')
    const { result, rerender } = renderHook(({ fetcher }) => useAsyncData(fetcher), {
      initialProps: { fetcher: first },
    })
    await waitFor(() => expect(result.current.data).toBe('sede-1'))

    rerender({ fetcher: second })

    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.data).toBe('sede-2'))
  })

  it('ignores a stale response that arrives after the fetcher changed', async () => {
    const slow = deferred()
    const fast = vi.fn().mockResolvedValue('new')
    const { result, rerender } = renderHook(({ fetcher }) => useAsyncData(fetcher), {
      initialProps: { fetcher: () => slow.promise },
    })

    rerender({ fetcher: fast })
    await waitFor(() => expect(result.current.data).toBe('new'))
    await act(async () => {
      slow.resolve('old')
    })

    expect(result.current.data).toBe('new')
  })

  it('does not update state after unmounting', async () => {
    const pending = deferred()
    const { result, unmount } = renderHook(() => useAsyncData(() => pending.promise))

    unmount()
    await act(async () => {
      pending.resolve('late')
    })

    expect(result.current.data).toBeNull()
  })

  it('reload() fetches again', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce('one').mockResolvedValueOnce('two')
    const { result } = renderHook(() => useAsyncData(fetcher))
    await waitFor(() => expect(result.current.data).toBe('one'))

    act(() => result.current.reload())

    await waitFor(() => expect(result.current.data).toBe('two'))
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('setData accepts a value or an updater for local edits', async () => {
    const fetcher = vi.fn().mockResolvedValue([1])
    const { result } = renderHook(() => useAsyncData(fetcher, { initialData: [] }))
    await waitFor(() => expect(result.current.data).toEqual([1]))

    act(() => result.current.setData((rows) => [...rows, 2]))
    expect(result.current.data).toEqual([1, 2])

    act(() => result.current.setData([9]))
    expect(result.current.data).toEqual([9])
  })

  describe('refreshInterval', () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })

    afterEach(() => {
      vi.useRealTimers()
      Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    })

    async function flush() {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0)
      })
    }

    it('refreshes in the background without flipping loading', async () => {
      const fetcher = vi.fn().mockResolvedValueOnce('v1').mockResolvedValueOnce('v2')
      const { result } = renderHook(() => useAsyncData(fetcher, { refreshInterval: 1000 }))
      await flush()
      expect(result.current.data).toBe('v1')

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000)
      })

      expect(fetcher).toHaveBeenCalledTimes(2)
      expect(result.current.data).toBe('v2')
      expect(result.current.loading).toBe(false)
    })

    it('does not toast failures of a background refresh and keeps the data', async () => {
      const fetcher = vi
        .fn()
        .mockResolvedValueOnce('v1')
        .mockRejectedValueOnce(new Error('blip'))
      const { result } = renderHook(() =>
        useAsyncData(fetcher, { refreshInterval: 1000, errorTitle: 'Falló' }),
      )
      await flush()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000)
      })

      expect(result.current.data).toBe('v1')
      expect(toast.error).not.toHaveBeenCalled()
    })

    it('skips ticks while the tab is hidden', async () => {
      const fetcher = vi.fn().mockResolvedValue('v')
      renderHook(() => useAsyncData(fetcher, { refreshInterval: 1000 }))
      await flush()
      Object.defineProperty(document, 'hidden', { value: true, configurable: true })

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000)
      })

      expect(fetcher).toHaveBeenCalledTimes(1)
    })

    it('stops the timer on unmount', async () => {
      const fetcher = vi.fn().mockResolvedValue('v')
      const { unmount } = renderHook(() => useAsyncData(fetcher, { refreshInterval: 1000 }))
      await flush()

      unmount()
      await vi.advanceTimersByTimeAsync(5000)

      expect(fetcher).toHaveBeenCalledTimes(1)
    })
  })
})
