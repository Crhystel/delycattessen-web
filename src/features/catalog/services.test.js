import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../services/apiClient', () => ({ apiClient: vi.fn().mockResolvedValue({}) }))

import { apiClient } from '../../services/apiClient'
import {
  createIngredient,
  createProduct,
  deleteProduct,
  getAdminProducts,
  getAllergens,
  getIngredients,
  updateIngredient,
  updateProduct,
} from './services'

const PRODUCT = {
  name: 'Empanada',
  description: 'De queso',
  category: 'SNACK',
  price: '1.25',
  stock: 10,
  ingredients: [4, 9],
  imageFile: null,
}

function sentFormData() {
  return apiClient.mock.calls[0][1].body
}

describe('catalog services', () => {
  beforeEach(() => {
    apiClient.mockClear()
  })

  describe('getAdminProducts', () => {
    it('GETs the admin catalog of the user\'s own institution by default', async () => {
      await getAdminProducts(null)

      expect(apiClient).toHaveBeenCalledWith('/catalog/menu/admin/')
    })

    it('adds the institution to the query', async () => {
      await getAdminProducts('all')
      await getAdminProducts(3)

      expect(apiClient).toHaveBeenNthCalledWith(1, '/catalog/menu/admin/?institution=all')
      expect(apiClient).toHaveBeenNthCalledWith(2, '/catalog/menu/admin/?institution=3')
    })
  })

  describe('createProduct', () => {
    it('POSTs multipart form data to the create endpoint', async () => {
      await createProduct(PRODUCT, 2)

      const [url, options] = apiClient.mock.calls[0]
      expect(url).toBe('/catalog/menu/create/?institution=2')
      expect(options.method).toBe('POST')
      expect(options.isFormData).toBe(true)
      expect(options.body).toBeInstanceOf(FormData)
    })

    it('sends every field, repeating the ingredient key once per ingredient', async () => {
      await createProduct(PRODUCT, null)

      const form = sentFormData()
      expect(form.get('name')).toBe('Empanada')
      expect(form.get('description')).toBe('De queso')
      expect(form.get('category')).toBe('SNACK')
      expect(form.get('price')).toBe('1.25')
      expect(form.get('stock')).toBe('10')
      expect(form.getAll('ingredients')).toEqual(['4', '9'])
    })

    it('attaches the image only when a file was chosen', async () => {
      await createProduct(PRODUCT, null)
      expect(sentFormData().has('image')).toBe(false)

      apiClient.mockClear()
      const file = new File(['x'], 'photo.png', { type: 'image/png' })
      await createProduct({ ...PRODUCT, imageFile: file }, null)

      expect(sentFormData().get('image')).toBeInstanceOf(File)
    })
  })

  describe('updateProduct / deleteProduct', () => {
    it('PATCHes the product with form data', async () => {
      await updateProduct(5, PRODUCT, 'all')

      const [url, options] = apiClient.mock.calls[0]
      expect(url).toBe('/catalog/menu/5/?institution=all')
      expect(options.method).toBe('PATCH')
      expect(options.isFormData).toBe(true)
    })

    it('DELETEs the product', async () => {
      await deleteProduct(5, null)

      expect(apiClient).toHaveBeenCalledWith('/catalog/menu/5/', { method: 'DELETE' })
    })
  })

  describe('ingredients and allergens', () => {
    it('lists ingredients and allergens', async () => {
      await getIngredients()
      await getAllergens()

      expect(apiClient).toHaveBeenNthCalledWith(1, '/catalog/ingredients/')
      expect(apiClient).toHaveBeenNthCalledWith(2, '/catalog/allergens/')
    })

    it('creates an ingredient from its name', async () => {
      await createIngredient('Tomate')

      expect(apiClient).toHaveBeenCalledWith('/catalog/ingredients/create/', {
        method: 'POST',
        body: { name: 'Tomate' },
      })
    })

    it('updates an ingredient with PATCH', async () => {
      await updateIngredient(8, { allergens: [1] })

      expect(apiClient).toHaveBeenCalledWith('/catalog/ingredients/8/', {
        method: 'PATCH',
        body: { allergens: [1] },
      })
    })
  })
})
