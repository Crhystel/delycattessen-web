import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
const institution = vi.hoisted(() => ({ current: { selectedInstitution: null } }))
const api = vi.hoisted(() => ({
  getStaff: vi.fn(),
  createStaff: vi.fn(),
  updateStaff: vi.fn(),
  deleteStaff: vi.fn(),
}))

vi.mock('../../../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../../context/InstitutionContext', () => ({
  useInstitution: () => institution.current,
}))
vi.mock('../services', () => api)

import { useStaff } from './useStaff'

const FORM = { first_name: 'Ana', second_name: '', last_name: 'Pérez', second_last_name: '', email: 'ana@x.com' }

async function renderLoaded() {
  const hook = renderHook(() => useStaff())
  await waitFor(() => expect(hook.result.current.loading).toBe(false))
  return hook
}

describe('useStaff', () => {
  beforeEach(() => {
    institution.current = { selectedInstitution: null }
    api.getStaff.mockResolvedValue([{ id: 1, first_name: 'Luis', last_name: 'Mora', is_active: true }])
  })

  it('loads the staff of the selected institution', async () => {
    institution.current = { selectedInstitution: 4 }

    const { result } = await renderLoaded()

    expect(api.getStaff).toHaveBeenCalledWith(4)
    expect(result.current.staff).toHaveLength(1)
    expect(result.current.loadError).toBe('')
  })

  it('exposes a Spanish load error message', async () => {
    api.getStaff.mockRejectedValue(new Error('boom'))

    const { result } = renderHook(() => useStaff())

    await waitFor(() =>
      expect(result.current.loadError).toBe('No se pudo cargar el personal. Intenta de nuevo.'),
    )
  })

  describe('createMember', () => {
    it('returns the credentials info and toasts success when the email was sent', async () => {
      api.createStaff.mockResolvedValue({ email: 'ana@x.com', email_sent: true })
      const { result } = await renderLoaded()

      let outcome
      await act(async () => {
        outcome = await result.current.createMember(FORM, 'OPERATIONS_STAFF')
      })

      expect(api.createStaff).toHaveBeenCalledWith({ ...FORM, role: 'OPERATIONS_STAFF' }, null)
      expect(outcome).toEqual({ credentials: { email: 'ana@x.com', emailSent: true } })
      expect(toast.success).toHaveBeenCalledWith('Cuenta creada', 'Ana Pérez recibirá sus credenciales por correo.')
    })

    it('warns when the account was created but the email failed', async () => {
      api.createStaff.mockResolvedValue({ email: 'ana@x.com', email_sent: false })
      const { result } = await renderLoaded()

      let outcome
      await act(async () => {
        outcome = await result.current.createMember(FORM, 'TEACHER')
      })

      expect(outcome.credentials.emailSent).toBe(false)
      expect(toast.warning).toHaveBeenCalledWith(
        'Cuenta creada sin correo',
        'No se pudo enviar las credenciales a ana@x.com.',
      )
      expect(toast.success).not.toHaveBeenCalled()
    })

    it('returns { error } so the form can show it inline', async () => {
      api.createStaff.mockRejectedValue(new Error('El correo ya existe.'))
      const { result } = await renderLoaded()

      let outcome
      await act(async () => {
        outcome = await result.current.createMember(FORM, 'TEACHER')
      })

      expect(outcome).toEqual({ error: 'El correo ya existe.' })
      expect(toast.error).toHaveBeenCalledWith('No se pudo crear la cuenta', 'El correo ya existe.')
    })
  })

  describe('updateMember', () => {
    it('saves and returns an empty result', async () => {
      api.updateStaff.mockResolvedValue({})
      const { result } = await renderLoaded()

      let outcome
      await act(async () => {
        outcome = await result.current.updateMember(1, FORM)
      })

      expect(api.updateStaff).toHaveBeenCalledWith(1, FORM, null)
      expect(outcome).toEqual({})
      expect(toast.success).toHaveBeenCalledWith('Cambios guardados', expect.stringContaining('Ana Pérez'))
    })

    it('returns { error } on failure', async () => {
      api.updateStaff.mockRejectedValue(new Error(''))
      const { result } = await renderLoaded()

      let outcome
      await act(async () => {
        outcome = await result.current.updateMember(1, FORM)
      })

      expect(outcome).toEqual({ error: 'No se pudo guardar los cambios.' })
    })
  })

  describe('toggleStatus', () => {
    it('deactivates an active member', async () => {
      api.updateStaff.mockResolvedValue({})
      const { result } = await renderLoaded()

      await act(async () => {
        await result.current.toggleStatus({ id: 1, first_name: 'Luis', last_name: 'Mora', is_active: true })
      })

      expect(api.updateStaff).toHaveBeenCalledWith(1, { is_active: false }, null)
      expect(toast.success).toHaveBeenCalledWith('Cuenta desactivada', 'Luis Mora ahora está inactivo.')
    })

    it('activates an inactive member', async () => {
      api.updateStaff.mockResolvedValue({})
      const { result } = await renderLoaded()

      await act(async () => {
        await result.current.toggleStatus({ id: 2, first_name: 'Eva', is_active: false })
      })

      expect(toast.success).toHaveBeenCalledWith('Cuenta activada', 'Eva ahora está activo.')
    })

    it('toasts an error when the status cannot be changed', async () => {
      api.updateStaff.mockRejectedValue(new Error('Sin permiso.'))
      const { result } = await renderLoaded()

      await act(async () => {
        await result.current.toggleStatus({ id: 1, is_active: true })
      })

      expect(toast.error).toHaveBeenCalledWith('No se pudo actualizar el estado', 'Sin permiso.')
    })
  })

  describe('removeMember', () => {
    it('resolves true after deleting and reloading', async () => {
      api.deleteStaff.mockResolvedValue(null)
      const { result } = await renderLoaded()

      let removed
      await act(async () => {
        removed = await result.current.removeMember({ id: 1, first_name: 'Luis', last_name: 'Mora' })
      })

      expect(removed).toBe(true)
      expect(api.deleteStaff).toHaveBeenCalledWith(1, null)
      await waitFor(() => expect(api.getStaff).toHaveBeenCalledTimes(2))
    })

    it('resolves false and toasts when the server refuses', async () => {
      api.deleteStaff.mockRejectedValue(new Error('No se puede eliminar.'))
      const { result } = await renderLoaded()

      let removed
      await act(async () => {
        removed = await result.current.removeMember({ id: 1 })
      })

      expect(removed).toBe(false)
      expect(toast.error).toHaveBeenCalledWith('No se pudo eliminar', 'No se puede eliminar.')
    })
  })
})
