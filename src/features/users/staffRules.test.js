import { describe, expect, it } from 'vitest'
import {
  canDeleteStaff,
  canEditEmail,
  canEditStaff,
  isManagedByOwner,
  isPendingActivation,
} from './staffRules'

// Mirrors the backend permission CanManageStaffAccount.
const operative = { role: 'OPERATIONS_STAFF', must_change_password: false }
const pendingOperative = { role: 'OPERATIONS_STAFF', must_change_password: true }
const activeTeacher = { role: 'TEACHER', must_change_password: false }
const pendingTeacher = { role: 'TEACHER', must_change_password: true }

describe('staffRules', () => {
  describe('isPendingActivation', () => {
    it('is true only while the temporary password has not been changed', () => {
      expect(isPendingActivation(pendingTeacher)).toBe(true)
      expect(isPendingActivation(activeTeacher)).toBe(false)
      expect(isPendingActivation({ role: 'TEACHER' })).toBe(false)
    })
  })

  describe('canEditStaff / canDeleteStaff', () => {
    it('lets the admin manage operations staff at any time', () => {
      expect(canEditStaff(operative)).toBe(true)
      expect(canDeleteStaff(operative)).toBe(true)
      expect(canEditStaff(pendingOperative)).toBe(true)
    })

    it('lets the admin manage a teacher only while pending activation', () => {
      expect(canEditStaff(pendingTeacher)).toBe(true)
      expect(canDeleteStaff(pendingTeacher)).toBe(true)
    })

    it('blocks editing and deleting an activated teacher', () => {
      expect(canEditStaff(activeTeacher)).toBe(false)
      expect(canDeleteStaff(activeTeacher)).toBe(false)
    })
  })

  describe('isManagedByOwner', () => {
    it('is true for activated teachers (they own their profile)', () => {
      expect(isManagedByOwner(activeTeacher)).toBe(true)
    })

    it('is false for pending teachers and for operations staff', () => {
      expect(isManagedByOwner(pendingTeacher)).toBe(false)
      expect(isManagedByOwner(operative)).toBe(false)
    })
  })

  describe('canEditEmail', () => {
    it('allows changing the email only before activation', () => {
      expect(canEditEmail(pendingTeacher)).toBe(true)
      expect(canEditEmail(pendingOperative)).toBe(true)
      expect(canEditEmail(operative)).toBe(false)
      expect(canEditEmail(activeTeacher)).toBe(false)
    })
  })
})
