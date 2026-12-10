import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
const api = vi.hoisted(() => ({
  requestTeacherCreditExport: vi.fn(),
  getTeacherCreditExport: vi.fn(),
  downloadTeacherCreditExport: vi.fn(),
}))
const files = vi.hoisted(() => ({ saveBlob: vi.fn() }))

vi.mock('../../../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../../context/InstitutionContext', () => ({
  useInstitution: () => ({ selectedInstitution: 2 }),
}))
vi.mock('../services', () => api)
vi.mock('../reportExport', () => files)

import { useTeacherCreditExport } from './useTeacherCreditExport'

const REQUEST = {
  fileName: 'consumo.pdf',
  period: '1 al 14 de octubre de 2026',
  month: '2026-10',
  fileType: 'pdf',
}

describe('useTeacherCreditExport', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    api.downloadTeacherCreditExport.mockResolvedValue(new Blob(['x']))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  async function runExport(result) {
    let outcome
    await act(async () => {
      const promise = result.current.startExport(REQUEST)
      await vi.runAllTimersAsync()
      outcome = await promise
    })
    return outcome
  }

  it('is idle at first', () => {
    const { result } = renderHook(() => useTeacherCreditExport())

    expect(result.current.status).toBeNull()
    expect(result.current.isExporting).toBe(false)
  })

  it('asks for the export, polls until DONE, downloads and saves the file', async () => {
    api.requestTeacherCreditExport.mockResolvedValue({ id: 9, status: 'PENDING' })
    api.getTeacherCreditExport
      .mockResolvedValueOnce({ id: 9, status: 'PROCESSING' })
      .mockResolvedValueOnce({ id: 9, status: 'DONE' })
    const { result } = renderHook(() => useTeacherCreditExport())

    const ok = await runExport(result)

    expect(ok).toBe(true)
    expect(api.requestTeacherCreditExport).toHaveBeenCalledWith(2, { month: '2026-10', fileType: 'pdf' })
    expect(api.getTeacherCreditExport).toHaveBeenCalledTimes(2)
    expect(api.downloadTeacherCreditExport).toHaveBeenCalledWith(9)
    expect(files.saveBlob).toHaveBeenCalledWith('consumo.pdf', expect.any(Blob))
    expect(toast.success).toHaveBeenCalledWith('Reporte exportado', expect.stringContaining('1 al 14 de octubre'))
  })

  it('does not poll when the server answers DONE right away', async () => {
    api.requestTeacherCreditExport.mockResolvedValue({ id: 9, status: 'DONE' })
    const { result } = renderHook(() => useTeacherCreditExport())

    await runExport(result)

    expect(api.getTeacherCreditExport).not.toHaveBeenCalled()
    expect(files.saveBlob).toHaveBeenCalledTimes(1)
  })

  it('shows the in-progress status while polling and goes back to idle after', async () => {
    api.requestTeacherCreditExport.mockResolvedValue({ id: 9, status: 'PROCESSING' })
    api.getTeacherCreditExport.mockResolvedValue({ id: 9, status: 'DONE' })
    const { result } = renderHook(() => useTeacherCreditExport())

    let promise
    await act(async () => {
      promise = result.current.startExport(REQUEST)
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(result.current.status).toBe('PROCESSING')
    expect(result.current.activeType).toBe('pdf')
    expect(result.current.isExporting).toBe(true)

    await act(async () => {
      await vi.runAllTimersAsync()
      await promise
    })
    expect(result.current.status).toBeNull()
    expect(result.current.activeType).toBeNull()
  })

  it('reports the server error when the export FAILED and recovers the buttons', async () => {
    api.requestTeacherCreditExport.mockResolvedValue({ id: 9, status: 'FAILED', error: 'Sin memoria' })
    const { result } = renderHook(() => useTeacherCreditExport())

    const ok = await runExport(result)

    expect(ok).toBe(false)
    expect(toast.error).toHaveBeenCalledWith('No se pudo exportar el reporte', 'Sin memoria')
    expect(files.saveBlob).not.toHaveBeenCalled()
    expect(result.current.isExporting).toBe(false)
  })

  it('uses a generic message when a FAILED export carries no detail', async () => {
    api.requestTeacherCreditExport.mockResolvedValue({ id: 9, status: 'FAILED' })
    const { result } = renderHook(() => useTeacherCreditExport())

    await runExport(result)

    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo exportar el reporte',
      'El servidor no pudo generar el archivo.',
    )
  })

  it('toasts a request error (e.g. network) and returns false', async () => {
    api.requestTeacherCreditExport.mockRejectedValue(new Error('Failed to fetch'))
    const { result } = renderHook(() => useTeacherCreditExport())

    const ok = await runExport(result)

    expect(ok).toBe(false)
    expect(toast.error).toHaveBeenCalledWith('No se pudo exportar el reporte', 'Failed to fetch')
  })

  it('stops following the export when the page is left', async () => {
    api.requestTeacherCreditExport.mockResolvedValue({ id: 9, status: 'PENDING' })
    api.getTeacherCreditExport.mockResolvedValue({ id: 9, status: 'PROCESSING' })
    const { result, unmount } = renderHook(() => useTeacherCreditExport())

    await act(async () => {
      result.current.startExport(REQUEST)
      await vi.advanceTimersByTimeAsync(0)
    })
    unmount()
    await vi.advanceTimersByTimeAsync(10_000)

    expect(api.getTeacherCreditExport).not.toHaveBeenCalled()
    expect(files.saveBlob).not.toHaveBeenCalled()
  })
})
