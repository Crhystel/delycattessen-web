import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  login: vi.fn(),
  getMe: vi.fn(),
  changePassword: vi.fn(),
}))
vi.mock('../features/auth/services', () => api)

import { authEvents, SESSION_EXPIRED } from '../lib/eventBus'
import { SESSION_END_REASON } from '../lib/idleSession'
import { tokenStore } from '../lib/tokenStore'
import { AuthProvider, useAuth } from './AuthContext'

const ADMIN = { id: 1, role: 'ADMIN', must_change_password: false }
const TEACHER = { id: 2, role: 'TEACHER', must_change_password: false }
const TOKENS = { access: 'acc', refresh: 'ref' }

function renderAuth() {
  return renderHook(() => useAuth(), { wrapper: AuthProvider })
}

function seedSession(profile = ADMIN, { idleHours = 0 } = {}) {
  tokenStore.setTokens(TOKENS)
  tokenStore.setProfile(profile)
  tokenStore.touchActivity(Date.now() - idleHours * 3_600_000)
}

describe('AuthContext', () => {
  beforeEach(() => {
    api.getMe.mockResolvedValue(ADMIN)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('throws when useAuth is used outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(() => renderHook(() => useAuth())).toThrow(
      'useAuth must be used within AuthProvider',
    )
  })

  describe('without a stored session', () => {
    it('starts unauthenticated and not loading', () => {
      const { result } = renderAuth()

      expect(result.current.isAuthenticated).toBe(false)
      expect(result.current.isLoadingUser).toBe(false)
      expect(result.current.sessionExpired).toBe(false)
      expect(api.getMe).not.toHaveBeenCalled()
    })
  })

  describe('login', () => {
    it('stores tokens and profile for an admin and authenticates', async () => {
      api.login.mockResolvedValue(TOKENS)
      const { result } = renderAuth()

      let data
      await act(async () => {
        data = await result.current.login('admin@x.com', 'secret')
      })

      expect(api.login).toHaveBeenCalledWith('admin@x.com', 'secret')
      expect(data).toEqual(TOKENS)
      expect(result.current.isAuthenticated).toBe(true)
      expect(result.current.role).toBe('ADMIN')
      expect(tokenStore.getAccess()).toBe('acc')
      expect(tokenStore.getRefresh()).toBe('ref')
      expect(tokenStore.getProfile()).toEqual(ADMIN)
    })

    it('rejects a non-admin account and leaves no stored session (a550892)', async () => {
      api.login.mockResolvedValue(TOKENS)
      api.getMe.mockResolvedValue(TEACHER)
      const { result } = renderAuth()

      await act(async () => {
        await expect(result.current.login('t@x.com', 'secret')).rejects.toThrow(
          /no tiene acceso al panel de administración/,
        )
      })

      expect(result.current.isAuthenticated).toBe(false)
      expect(tokenStore.getAccess()).toBeNull()
      expect(tokenStore.getRefresh()).toBeNull()
      expect(tokenStore.getProfile()).toBeNull()
    })

    it('propagates a bad-credentials error without storing anything', async () => {
      api.login.mockRejectedValue(new Error('Credenciales incorrectas.'))
      const { result } = renderAuth()

      await act(async () => {
        await expect(result.current.login('a@x.com', 'bad')).rejects.toThrow(
          'Credenciales incorrectas.',
        )
      })

      expect(result.current.isAuthenticated).toBe(false)
      expect(tokenStore.getAccess()).toBeNull()
    })

    it('clears the "session expired" notice after a successful login', async () => {
      api.login.mockResolvedValue(TOKENS)
      const { result } = renderAuth()
      act(() => authEvents.emit(SESSION_EXPIRED))
      expect(result.current.sessionExpired).toBe(true)

      await act(async () => {
        await result.current.login('admin@x.com', 'secret')
      })

      expect(result.current.sessionExpired).toBe(false)
    })
  })

  describe('logout', () => {
    it('clears the stored session and the in-memory user', async () => {
      seedSession()
      const { result } = renderAuth()
      await waitFor(() => expect(result.current.isLoadingUser).toBe(false))

      act(() => result.current.logout())

      expect(result.current.isAuthenticated).toBe(false)
      expect(result.current.user).toBeNull()
      expect(tokenStore.getAccess()).toBeNull()
      expect(tokenStore.getProfile()).toBeNull()
    })
  })

  describe('returning visitor', () => {
    it('restores the stored session and refreshes the profile from the server', async () => {
      seedSession({ ...ADMIN, first_name: 'Old' })
      api.getMe.mockResolvedValue({ ...ADMIN, first_name: 'Fresh' })

      const { result } = renderAuth()

      expect(result.current.isAuthenticated).toBe(true)
      expect(result.current.isLoadingUser).toBe(true)
      await waitFor(() => expect(result.current.isLoadingUser).toBe(false))
      expect(result.current.user.first_name).toBe('Fresh')
      expect(tokenStore.getProfile().first_name).toBe('Fresh')
    })

    it('keeps the cached session when the profile request fails (network error)', async () => {
      seedSession()
      api.getMe.mockRejectedValue(new Error('Failed to fetch'))

      const { result } = renderAuth()

      await waitFor(() => expect(result.current.isLoadingUser).toBe(false))
      expect(result.current.isAuthenticated).toBe(true)
      expect(result.current.user).toEqual(ADMIN)
      expect(tokenStore.getAccess()).toBe('acc')
    })

    it('does not restore a stored session that went idle while the app was closed', async () => {
      seedSession(ADMIN, { idleHours: 2 })

      const { result } = renderAuth()

      expect(result.current.isAuthenticated).toBe(false)
      expect(result.current.isLoadingUser).toBe(false)
      expect(result.current.sessionExpired).toBe(true)
      expect(result.current.sessionEndReason).toBe(SESSION_END_REASON.INACTIVITY)
      expect(api.getMe).not.toHaveBeenCalled()
      await waitFor(() => expect(tokenStore.getAccess()).toBeNull())
      expect(tokenStore.getProfile()).toBeNull()
    })

    it('restores a stored session whose last activity is recent', () => {
      seedSession(ADMIN, { idleHours: 0.5 })

      const { result } = renderAuth()

      expect(result.current.isAuthenticated).toBe(true)
      expect(result.current.sessionExpired).toBe(false)
    })
  })

  describe('SESSION_EXPIRED', () => {
    it('leaves the panel in memory only and keeps the stored session', async () => {
      seedSession()
      const { result } = renderAuth()
      await waitFor(() => expect(result.current.isLoadingUser).toBe(false))

      act(() => authEvents.emit(SESSION_EXPIRED))

      expect(result.current.isAuthenticated).toBe(false)
      expect(result.current.user).toBeNull()
      expect(result.current.sessionExpired).toBe(true)
      expect(result.current.sessionEndReason).toBe(SESSION_END_REASON.EXPIRED)
      expect(tokenStore.getAccess()).toBe('acc')
      expect(tokenStore.getRefresh()).toBe('ref')
    })

    it('clearSessionExpired hides the notice', () => {
      const { result } = renderAuth()
      act(() => authEvents.emit(SESSION_EXPIRED))

      act(() => result.current.clearSessionExpired())

      expect(result.current.sessionExpired).toBe(false)
    })
  })

  describe('inactivity logout', () => {
    it('wipes the session and reports inactivity after the idle limit', async () => {
      vi.useFakeTimers()
      seedSession()
      const { result } = renderAuth()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0)
      })
      expect(result.current.isAuthenticated).toBe(true)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(61 * 60_000)
      })

      expect(result.current.isAuthenticated).toBe(false)
      expect(result.current.sessionExpired).toBe(true)
      expect(result.current.sessionEndReason).toBe(SESSION_END_REASON.INACTIVITY)
      expect(tokenStore.getAccess()).toBeNull()
      expect(tokenStore.getProfile()).toBeNull()
    })
  })

  describe('derived state', () => {
    it('exposes mustChangePassword from the profile', async () => {
      seedSession({ ...ADMIN, must_change_password: true })
      api.getMe.mockResolvedValue({ ...ADMIN, must_change_password: true })

      const { result } = renderAuth()

      expect(result.current.mustChangePassword).toBe(true)
      await waitFor(() => expect(result.current.isLoadingUser).toBe(false))
    })

    it('has a null role while there is no user', () => {
      const { result } = renderAuth()

      expect(result.current.role).toBeNull()
      expect(result.current.mustChangePassword).toBe(false)
    })
  })

  describe('changePassword', () => {
    it('stores the rotated tokens and reloads the profile', async () => {
      seedSession({ ...ADMIN, must_change_password: true })
      api.getMe.mockResolvedValueOnce({ ...ADMIN, must_change_password: true })
      const { result } = renderAuth()
      await waitFor(() => expect(result.current.isLoadingUser).toBe(false))
      api.changePassword.mockResolvedValue({ message: 'ok', access: 'new-a', refresh: 'new-r' })
      api.getMe.mockResolvedValueOnce({ ...ADMIN, must_change_password: false })

      await act(async () => {
        await result.current.changePassword({
          currentPassword: 'a',
          newPassword: 'b',
          confirmPassword: 'b',
        })
      })

      expect(tokenStore.getAccess()).toBe('new-a')
      expect(tokenStore.getRefresh()).toBe('new-r')
      expect(result.current.mustChangePassword).toBe(false)
    })
  })
})
