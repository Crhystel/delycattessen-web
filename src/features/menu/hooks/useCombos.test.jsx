import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
const api = vi.hoisted(() => ({
  getCombos: vi.fn(),
  createCombo: vi.fn(),
  updateCombo: vi.fn(),
  deleteCombo: vi.fn(),
}))

vi.mock('../../../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../../context/InstitutionContext', () => ({
  useInstitution: () => ({ selectedInstitution: 'all' }),
}))
vi.mock('../services', () => api)

import { useCombos } from './useCombos'

const API_COMBO = {
  id: 1,
  name: 'Combo Escolar',
  price: '4.50',
  regular_price: '5.00',
  status: 'ACTIVE',
  start_date: '2026-10-01',
  end_date: '2026-10-31',
  items: [],
}

async function renderLoaded() {
  const hook = renderHook(() => useCombos())
  await waitFor(() => expect(hook.result.current.loading).toBe(false))
  return hook
}

describe('useCombos', () => {
  beforeEach(() => {
    api.getCombos.mockResolvedValue([API_COMBO])
  })

  it('loads the combos of the selected institution and adapts them to the UI shape', async () => {
    const { result } = await renderLoaded()

    expect(api.getCombos).toHaveBeenCalledWith('all')
    expect(result.current.combos[0]).toMatchObject({ id: 1, price: 4.5, regularPrice: 5, startDate: '2026-10-01' })
  })

  it('toasts when the promotions cannot be loaded', async () => {
    api.getCombos.mockRejectedValue(new Error('Sin conexión'))

    renderHook(() => useCombos())

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('No se pudieron cargar las promociones', 'Sin conexión'),
    )
  })

  describe('saveCombo', () => {
    it('creates a combo, mentions that the parents were notified and reloads', async () => {
      api.createCombo.mockResolvedValue({})
      const { result } = await renderLoaded()

      let saved
      await act(async () => {
        saved = await result.current.saveCombo({ name: 'Nuevo' })
      })

      expect(saved).toBe(true)
      expect(api.createCombo).toHaveBeenCalledWith({ name: 'Nuevo' }, 'all')
      expect(toast.success).toHaveBeenCalledWith('Promoción creada', expect.stringContaining('padres'))
      await waitFor(() => expect(api.getCombos).toHaveBeenCalledTimes(2))
    })

    it('updates when an id is given', async () => {
      api.updateCombo.mockResolvedValue({})
      const { result } = await renderLoaded()

      let saved
      await act(async () => {
        saved = await result.current.saveCombo({ name: 'Editado' }, 1)
      })

      expect(saved).toBe(true)
      expect(api.updateCombo).toHaveBeenCalledWith(1, { name: 'Editado' }, 'all')
      expect(toast.success).toHaveBeenCalledWith('Promoción actualizada', expect.any(String))
    })

    it('resolves false and toasts the server message on failure', async () => {
      api.createCombo.mockRejectedValue(new Error('Sin stock suficiente: Jugo.'))
      const { result } = await renderLoaded()

      let saved
      await act(async () => {
        saved = await result.current.saveCombo({ name: 'Nuevo' })
      })

      expect(saved).toBe(false)
      expect(toast.error).toHaveBeenCalledWith('No se pudo guardar la promoción', 'Sin stock suficiente: Jugo.')
    })
  })

  describe('removeCombo', () => {
    it('resolves true after deleting', async () => {
      api.deleteCombo.mockResolvedValue(null)
      const { result } = await renderLoaded()

      let removed
      await act(async () => {
        removed = await result.current.removeCombo(1)
      })

      expect(removed).toBe(true)
      expect(api.deleteCombo).toHaveBeenCalledWith(1, 'all')
      expect(toast.success).toHaveBeenCalledWith('Promoción eliminada', expect.any(String))
    })

    it('resolves false and toasts on failure', async () => {
      api.deleteCombo.mockRejectedValue(new Error('No existe.'))
      const { result } = await renderLoaded()

      let removed
      await act(async () => {
        removed = await result.current.removeCombo(1)
      })

      expect(removed).toBe(false)
      expect(toast.error).toHaveBeenCalledWith('No se pudo eliminar la promoción', 'No existe.')
    })
  })
})
