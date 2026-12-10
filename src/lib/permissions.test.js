import { describe, expect, it } from 'vitest'
import { BasePermission, IsAdmin, IsAuthenticated } from './permissions'

describe('permissions', () => {
  it('BasePermission forces subclasses to implement hasPermission', () => {
    expect(() => new BasePermission().hasPermission({})).toThrow(/must be implemented/)
  })

  describe('IsAuthenticated', () => {
    const permission = new IsAuthenticated()

    it('allows an authenticated user of any role', () => {
      expect(permission.hasPermission({ isAuthenticated: true, role: 'PARENT' })).toBe(true)
    })

    it('denies an anonymous user', () => {
      expect(permission.hasPermission({ isAuthenticated: false, role: null })).toBe(false)
    })
  })

  describe('IsAdmin', () => {
    const permission = new IsAdmin()

    it('allows an authenticated admin', () => {
      expect(permission.hasPermission({ isAuthenticated: true, role: 'ADMIN' })).toBe(true)
    })

    it.each(['OPERATIONS_STAFF', 'TEACHER', 'PARENT', 'STUDENT', null])(
      'denies an authenticated %s',
      (role) => {
        expect(permission.hasPermission({ isAuthenticated: true, role })).toBe(false)
      },
    )

    it('denies an admin role without an active session', () => {
      expect(permission.hasPermission({ isAuthenticated: false, role: 'ADMIN' })).toBe(false)
    })
  })

  it('lets new rules be added as subclasses without touching the guard', () => {
    class IsTeacher extends BasePermission {
      hasPermission(auth) {
        return auth.role === 'TEACHER'
      }
    }

    expect(new IsTeacher().hasPermission({ role: 'TEACHER' })).toBe(true)
    expect(new IsTeacher()).toBeInstanceOf(BasePermission)
  })
})
