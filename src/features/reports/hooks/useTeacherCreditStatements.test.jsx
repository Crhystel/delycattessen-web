import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
const api = vi.hoisted(() => ({ sendTeacherCreditStatements: vi.fn() }))

vi.mock('../../../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../../context/InstitutionContext', () => ({
  useInstitution: () => ({ selectedInstitution: 6 }),
}))
vi.mock('../services', () => api)

import { useTeacherCreditStatements } from './useTeacherCreditStatements'

async function send(resend = false, onSent = vi.fn()) {
  const { result } = renderHook(() => useTeacherCreditStatements('2026-09', onSent))
  let ok
  await act(async () => {
    ok = await result.current.sendStatements({ resend })
  })
  return { ok, onSent, result }
}

describe('useTeacherCreditStatements', () => {
  beforeEach(() => {
    api.sendTeacherCreditStatements.mockResolvedValue({ queued: 3, already_sent: 0, without_email: 0 })
  })

  it('sends the month, institution and resend flag to the service', async () => {
    await send(true)

    expect(api.sendTeacherCreditStatements).toHaveBeenCalledWith(6, {
      month: '2026-09',
      resend: true,
    })
  })

  it('toasts success with the number queued and refreshes the report', async () => {
    const { ok, onSent } = await send()

    expect(ok).toBe(true)
    expect(toast.success).toHaveBeenCalledWith('Estados de cuenta', '3 en camino')
    expect(onSent).toHaveBeenCalledTimes(1)
  })

  it('summarizes already-sent and no-email teachers, with plural agreement', async () => {
    api.sendTeacherCreditStatements.mockResolvedValue({ queued: 2, already_sent: 3, without_email: 1 })

    await send()

    expect(toast.success).toHaveBeenCalledWith(
      'Estados de cuenta',
      '2 en camino · 3 ya enviados · 1 sin correo',
    )
  })

  it('uses a singular "ya enviado" for one teacher', async () => {
    api.sendTeacherCreditStatements.mockResolvedValue({ queued: 0, already_sent: 1, without_email: 0 })

    await send()

    expect(toast.info).toHaveBeenCalledWith('Estados de cuenta', '1 ya enviado')
  })

  it('uses an info toast (not success) when nothing was queued', async () => {
    api.sendTeacherCreditStatements.mockResolvedValue({ queued: 0, already_sent: 2, without_email: 0 })

    await send()

    expect(toast.info).toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('returns false and toasts the server error without refreshing', async () => {
    api.sendTeacherCreditStatements.mockRejectedValue(new Error('El mes aún no cierra.'))

    const { ok, onSent, result } = await send()

    expect(ok).toBe(false)
    expect(toast.error).toHaveBeenCalledWith(
      'No se pudieron enviar los estados de cuenta',
      'El mes aún no cierra.',
    )
    expect(onSent).not.toHaveBeenCalled()
    expect(result.current.sending).toBe(false)
  })
})
