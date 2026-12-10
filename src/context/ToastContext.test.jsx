import { act, render, renderHook, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, useToast, useToastList } from './ToastContext'

function renderToasts() {
  return renderHook(() => ({ toast: useToast(), list: useToastList() }), {
    wrapper: ToastProvider,
  })
}

describe('ToastContext', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('throws when used outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(() => renderHook(() => useToast())).toThrow('useToast must be used within ToastProvider')
  })

  it.each(['success', 'error', 'warning', 'info'])('toast.%s adds a toast of that type', (type) => {
    const { result } = renderToasts()

    act(() => {
      result.current.toast[type]('Título', 'Mensaje')
    })

    expect(result.current.list.toasts).toEqual([
      expect.objectContaining({ type, title: 'Título', message: 'Mensaje' }),
    ])
  })

  it('gives each toast a unique id', () => {
    const { result } = renderToasts()

    act(() => {
      result.current.toast.info('A')
      result.current.toast.info('B')
    })

    const [first, second] = result.current.list.toasts
    expect(first.id).not.toBe(second.id)
  })

  it('removeToast removes only the given toast', () => {
    const { result } = renderToasts()
    act(() => {
      result.current.toast.info('A')
      result.current.toast.info('B')
    })
    const [first] = result.current.list.toasts

    act(() => result.current.list.removeToast(first.id))

    expect(result.current.list.toasts.map((t) => t.title)).toEqual(['B'])
  })

  it('dismisses a toast automatically after 5 seconds', () => {
    vi.useFakeTimers()
    const { result } = renderToasts()
    act(() => {
      result.current.toast.success('Listo')
    })

    act(() => vi.advanceTimersByTime(4999))
    expect(result.current.list.toasts).toHaveLength(1)

    act(() => vi.advanceTimersByTime(1))
    expect(result.current.list.toasts).toHaveLength(0)
  })

  // 42a0ce2: the helpers object was rebuilt on every render, so a hook listing
  // `toast` as an effect dependency (useAsyncData) re-ran in an endless loop.
  describe('stable helpers (42a0ce2)', () => {
    it('keeps the same toast object after the list of toasts changes', () => {
      const { result } = renderToasts()
      const before = result.current.toast

      act(() => {
        result.current.toast.info('Cambio de estado')
      })

      expect(result.current.toast).toBe(before)
    })

    it('an effect that depends on `toast` and shows a toast runs once instead of looping', () => {
      const runs = vi.fn()
      function Notifier() {
        const toast = useToast()
        useEffect(() => {
          runs()
          toast.info('Hola')
        }, [toast])
        return null
      }
      function List() {
        const { toasts } = useToastList()
        return <p data-testid="count">{toasts.length}</p>
      }

      render(
        <ToastProvider>
          <Notifier />
          <List />
        </ToastProvider>,
      )

      expect(runs).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('count')).toHaveTextContent('1')
    })
  })
})
