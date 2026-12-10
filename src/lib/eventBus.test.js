import { describe, expect, it, vi } from 'vitest'
import { authEvents, EmitterMixin, SESSION_EXPIRED } from './eventBus'

function createEmitter() {
  return new (EmitterMixin(class {}))()
}

describe('eventBus', () => {
  it('calls every handler subscribed to an event with its payload', () => {
    const bus = createEmitter()
    const first = vi.fn()
    const second = vi.fn()
    bus.on('ping', first)
    bus.on('ping', second)

    bus.emit('ping', { n: 1 })

    expect(first).toHaveBeenCalledWith({ n: 1 })
    expect(second).toHaveBeenCalledWith({ n: 1 })
  })

  it('does not call handlers of other events', () => {
    const bus = createEmitter()
    const handler = vi.fn()
    bus.on('a', handler)

    bus.emit('b')

    expect(handler).not.toHaveBeenCalled()
  })

  it('on() returns an unsubscribe function', () => {
    const bus = createEmitter()
    const handler = vi.fn()
    const unsubscribe = bus.on('a', handler)

    unsubscribe()
    bus.emit('a')

    expect(handler).not.toHaveBeenCalled()
  })

  it('off() removes only the given handler', () => {
    const bus = createEmitter()
    const removed = vi.fn()
    const kept = vi.fn()
    bus.on('a', removed)
    bus.on('a', kept)

    bus.off('a', removed)
    bus.emit('a')

    expect(removed).not.toHaveBeenCalled()
    expect(kept).toHaveBeenCalledTimes(1)
  })

  it('ignores emit() and off() for events nobody listens to', () => {
    const bus = createEmitter()

    expect(() => bus.emit('nobody')).not.toThrow()
    expect(() => bus.off('nobody', () => {})).not.toThrow()
  })

  it('keeps listeners private to each instance', () => {
    const one = createEmitter()
    const other = createEmitter()
    const handler = vi.fn()
    one.on('a', handler)

    other.emit('a')

    expect(handler).not.toHaveBeenCalled()
  })

  it('exposes the app-wide authEvents bus with the SESSION_EXPIRED event', () => {
    const handler = vi.fn()
    const unsubscribe = authEvents.on(SESSION_EXPIRED, handler)

    authEvents.emit(SESSION_EXPIRED)
    unsubscribe()

    expect(handler).toHaveBeenCalledTimes(1)
  })
})
