import { describe, expect, it, vi } from 'vitest'
import { tokenStore } from './tokenStore'

describe('tokenStore', () => {
  it('returns null when nothing is stored', () => {
    expect(tokenStore.getAccess()).toBeNull()
    expect(tokenStore.getRefresh()).toBeNull()
    expect(tokenStore.getProfile()).toBeNull()
    expect(tokenStore.getLastActivity()).toBeNull()
  })

  it('stores and reads the token pair', () => {
    tokenStore.setTokens({ access: 'a', refresh: 'r' })

    expect(tokenStore.getAccess()).toBe('a')
    expect(tokenStore.getRefresh()).toBe('r')
  })

  it('removes a key when set to null or undefined', () => {
    tokenStore.setTokens({ access: 'a', refresh: 'r' })

    tokenStore.setTokens({ access: 'b', refresh: undefined })

    expect(tokenStore.getAccess()).toBe('b')
    expect(tokenStore.getRefresh()).toBeNull()
  })

  it('round-trips the profile as JSON and clears it with null', () => {
    tokenStore.setProfile({ id: 1, role: 'ADMIN' })
    expect(tokenStore.getProfile()).toEqual({ id: 1, role: 'ADMIN' })

    tokenStore.setProfile(null)
    expect(tokenStore.getProfile()).toBeNull()
  })

  it('returns null for a corrupted profile instead of throwing', () => {
    localStorage.setItem('user_profile', '{not json')

    expect(tokenStore.getProfile()).toBeNull()
  })

  it('tracks the last activity as a number', () => {
    tokenStore.touchActivity(1234)

    expect(tokenStore.getLastActivity()).toBe(1234)
  })

  it('ignores an invalid or non-positive stored activity time', () => {
    localStorage.setItem('last_activity', 'abc')
    expect(tokenStore.getLastActivity()).toBeNull()

    localStorage.setItem('last_activity', '0')
    expect(tokenStore.getLastActivity()).toBeNull()
  })

  it('clear() wipes tokens, profile and activity', () => {
    tokenStore.setTokens({ access: 'a', refresh: 'r' })
    tokenStore.setProfile({ id: 1 })
    tokenStore.touchActivity(99)

    tokenStore.clear()

    expect(tokenStore.getAccess()).toBeNull()
    expect(tokenStore.getRefresh()).toBeNull()
    expect(tokenStore.getProfile()).toBeNull()
    expect(tokenStore.getLastActivity()).toBeNull()
  })

  it('does not throw when storage is unavailable (private mode / quota)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })

    expect(tokenStore.getAccess()).toBeNull()
    expect(() => tokenStore.setTokens({ access: 'a', refresh: 'r' })).not.toThrow()
    expect(tokenStore.getProfile()).toBeNull()
  })
})
