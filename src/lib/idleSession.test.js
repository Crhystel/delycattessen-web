import { afterEach, describe, expect, it, vi } from 'vitest'

async function loadWithEnv(value) {
  vi.resetModules()
  vi.stubEnv('VITE_IDLE_TIMEOUT_MINUTES', value)
  return import('./idleSession')
}

describe('idleSession', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  describe('IDLE_TIMEOUT_MS (env parsing)', () => {
    it('defaults to 60 minutes when the variable is empty', async () => {
      const { IDLE_TIMEOUT_MS } = await loadWithEnv('')
      expect(IDLE_TIMEOUT_MS).toBe(60 * 60_000)
    })

    it('reads a custom number of minutes', async () => {
      const { IDLE_TIMEOUT_MS } = await loadWithEnv('15')
      expect(IDLE_TIMEOUT_MS).toBe(15 * 60_000)
    })

    it('accepts 0 to disable the feature', async () => {
      const { IDLE_TIMEOUT_MS } = await loadWithEnv('0')
      expect(IDLE_TIMEOUT_MS).toBe(0)
    })

    it('falls back to the default for invalid or negative values', async () => {
      expect((await loadWithEnv('abc')).IDLE_TIMEOUT_MS).toBe(60 * 60_000)
      expect((await loadWithEnv('-5')).IDLE_TIMEOUT_MS).toBe(60 * 60_000)
    })
  })

  describe('idleRemainingMs', () => {
    it('returns the time left before the limit', async () => {
      const { idleRemainingMs } = await loadWithEnv('1')
      expect(idleRemainingMs(1_000, 11_000, 60_000)).toBe(50_000)
    })

    it('returns zero or less once the limit is reached', async () => {
      const { idleRemainingMs } = await loadWithEnv('1')
      expect(idleRemainingMs(0, 60_000, 60_000)).toBe(0)
      expect(idleRemainingMs(0, 90_000, 60_000)).toBeLessThan(0)
    })

    it('is Infinity when the feature is off', async () => {
      const { idleRemainingMs } = await loadWithEnv('1')
      expect(idleRemainingMs(0, 999_999, 0)).toBe(Infinity)
    })

    it('is Infinity when there is no known activity', async () => {
      const { idleRemainingMs } = await loadWithEnv('1')
      expect(idleRemainingMs(null, 999_999, 60_000)).toBe(Infinity)
      expect(idleRemainingMs(undefined, 999_999, 60_000)).toBe(Infinity)
    })
  })

  describe('isStoredSessionIdle', () => {
    it('is false when there is no stored activity', async () => {
      const { isStoredSessionIdle } = await loadWithEnv('1')
      expect(isStoredSessionIdle()).toBe(false)
    })

    it('is false for recent activity and true after the limit', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-01-01T10:00:00Z'))
      const { isStoredSessionIdle } = await loadWithEnv('1')
      const { tokenStore } = await import('./tokenStore')

      tokenStore.touchActivity(Date.now())
      expect(isStoredSessionIdle()).toBe(false)

      vi.setSystemTime(new Date('2026-01-01T10:01:01Z'))
      expect(isStoredSessionIdle()).toBe(true)
    })

    it('is never idle when the timeout is disabled', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-01-01T10:00:00Z'))
      const { isStoredSessionIdle } = await loadWithEnv('0')
      const { tokenStore } = await import('./tokenStore')
      tokenStore.touchActivity(Date.now() - 10 * 24 * 3_600_000)

      expect(isStoredSessionIdle()).toBe(false)
    })
  })

  it('exposes the reasons a session can end', async () => {
    const { SESSION_END_REASON } = await loadWithEnv('1')
    expect(SESSION_END_REASON).toEqual({ EXPIRED: 'expired', INACTIVITY: 'inactivity' })
  })
})
