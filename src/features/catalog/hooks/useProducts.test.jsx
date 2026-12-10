import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}))
const institution = vi.hoisted(() => ({ current: { selectedInstitution: null } }))
const api = vi.hoisted(() => ({
  getAdminProducts: vi.fn(),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  deleteProduct: vi.fn(),
}))

vi.mock('../../../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../../context/InstitutionContext', () => ({
  useInstitution: () => institution.current,
}))
vi.mock('../services', () => api)

import { useProducts } from './useProducts'

const PAYLOAD = { name: 'Empanada', ingredients: [1] }

async function renderLoaded() {
  const hook = renderHook(() => useProducts())
  await waitFor(() => expect(hook.result.current.loading).toBe(false))
  return hook
}

describe('useProducts', () => {
  beforeEach(() => {
    institution.current = { selectedInstitution: null }
    api.getAdminProducts.mockResolvedValue([{ id: 1, name: 'Empanada' }])
  })

  describe('loading', () => {
    it('loads the products of the selected institution', async () => {
      institution.current = { selectedInstitution: 3 }

      const { result } = await renderLoaded()

      expect(api.getAdminProducts).toHaveBeenCalledWith(3)
      expect(result.current.products).toEqual([{ id: 1, name: 'Empanada' }])
    })

    it('starts with an empty list', () => {
      const { result } = renderHook(() => useProducts())

      expect(result.current.products).toEqual([])
      expect(result.current.loading).toBe(true)
    })

    it('reloads when the institution changes', async () => {
      const { result, rerender } = await renderLoaded()

      institution.current = { selectedInstitution: 'all' }
      rerender()

      await waitFor(() => expect(api.getAdminProducts).toHaveBeenCalledWith('all'))
      await waitFor(() => expect(result.current.loading).toBe(false))
    })

    it('toasts when the catalog cannot be loaded', async () => {
      api.getAdminProducts.mockRejectedValue(new Error('Sin conexión'))

      renderHook(() => useProducts())

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith('No se pudo cargar el catálogo', 'Sin conexión'),
      )
    })
  })

  describe('saveProduct (d8f5549, 437d30a: saving products)', () => {
    it('creates a product, toasts and resolves true so the form can close', async () => {
      api.createProduct.mockResolvedValue({})
      const { result } = await renderLoaded()

      let saved
      await act(async () => {
        saved = await result.current.saveProduct(PAYLOAD)
      })

      expect(saved).toBe(true)
      expect(api.createProduct).toHaveBeenCalledWith(PAYLOAD, null)
      expect(api.updateProduct).not.toHaveBeenCalled()
      expect(toast.success).toHaveBeenCalledWith('Producto creado', expect.any(String))
    })

    it('updates when an id is given', async () => {
      api.updateProduct.mockResolvedValue({})
      institution.current = { selectedInstitution: 2 }
      const { result } = await renderLoaded()

      let saved
      await act(async () => {
        saved = await result.current.saveProduct(PAYLOAD, 5)
      })

      expect(saved).toBe(true)
      expect(api.updateProduct).toHaveBeenCalledWith(5, PAYLOAD, 2)
      expect(api.createProduct).not.toHaveBeenCalled()
      expect(toast.success).toHaveBeenCalledWith('Producto actualizado', expect.any(String))
    })

    it('reloads the catalog after saving', async () => {
      api.createProduct.mockResolvedValue({})
      const { result } = await renderLoaded()

      await act(async () => {
        await result.current.saveProduct(PAYLOAD)
      })

      await waitFor(() => expect(api.getAdminProducts).toHaveBeenCalledTimes(2))
    })

    it('resolves false and toasts the server message when saving fails', async () => {
      api.createProduct.mockRejectedValue(new Error('El nombre ya existe.'))
      const { result } = await renderLoaded()

      let saved
      await act(async () => {
        saved = await result.current.saveProduct(PAYLOAD)
      })

      expect(saved).toBe(false)
      expect(toast.error).toHaveBeenCalledWith('No se pudo guardar', 'El nombre ya existe.')
      expect(toast.success).not.toHaveBeenCalled()
      expect(api.getAdminProducts).toHaveBeenCalledTimes(1)
    })
  })

  describe('removeProduct', () => {
    it('deletes, toasts and reloads', async () => {
      api.deleteProduct.mockResolvedValue(null)
      institution.current = { selectedInstitution: 4 }
      const { result } = await renderLoaded()

      await act(async () => {
        await result.current.removeProduct(8)
      })

      expect(api.deleteProduct).toHaveBeenCalledWith(8, 4)
      expect(toast.success).toHaveBeenCalledWith('Producto eliminado', expect.any(String))
      await waitFor(() => expect(api.getAdminProducts).toHaveBeenCalledTimes(2))
    })

    it('toasts the reason when the product cannot be deleted (e.g. it is in a combo)', async () => {
      api.deleteProduct.mockRejectedValue(new Error('Está en el combo "Escolar".'))
      const { result } = await renderLoaded()

      await act(async () => {
        await result.current.removeProduct(8)
      })

      expect(toast.error).toHaveBeenCalledWith('No se pudo eliminar', 'Está en el combo "Escolar".')
      expect(toast.success).not.toHaveBeenCalled()
    })
  })
})
