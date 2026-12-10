import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../services/apiClient', () => ({ apiClient: vi.fn().mockResolvedValue({}) }))

import { apiClient } from '../../services/apiClient'
import {
  createCombo,
  createMonthlyMenu,
  deleteCombo,
  getCombos,
  getDishes,
  publishMonthlyMenu,
  unpublishMonthlyMenu,
  updateCombo,
  updateDish,
  updateMenuDay,
} from './services'

const COMBO = {
  name: 'Combo Escolar',
  price: '4.50',
  startDate: '2026-10-01',
  endDate: '2026-10-31',
  items: [
    { productId: 1, quantity: 2 },
    { productId: 3, quantity: 1 },
  ],
}

describe('menu services', () => {
  beforeEach(() => {
    apiClient.mockClear()
  })

  it('lists dishes and combos scoped by institution', async () => {
    await getDishes(null)
    await getCombos('all')

    expect(apiClient).toHaveBeenNthCalledWith(1, '/catalog/dishes/')
    expect(apiClient).toHaveBeenNthCalledWith(2, '/catalog/combos/?institution=all')
  })

  describe('monthly menu', () => {
    it('creates a month with year and month', async () => {
      await createMonthlyMenu({ year: 2026, month: 10 }, 2)

      expect(apiClient).toHaveBeenCalledWith('/catalog/monthly_menus/?institution=2', {
        method: 'POST',
        body: { year: 2026, month: 10 },
      })
    })

    it('replaces the dishes of a day with PUT', async () => {
      await updateMenuDay(3, '2026-10-14', [1, 2], null)

      expect(apiClient).toHaveBeenCalledWith('/catalog/monthly_menus/3/days/2026-10-14/', {
        method: 'PUT',
        body: { dish_ids: [1, 2] },
      })
    })

    it('publishes and unpublishes with POST', async () => {
      await publishMonthlyMenu(3, null)
      await unpublishMonthlyMenu(3, 'all')

      expect(apiClient).toHaveBeenNthCalledWith(1, '/catalog/monthly_menus/3/publish/', {
        method: 'POST',
      })
      expect(apiClient).toHaveBeenNthCalledWith(
        2,
        '/catalog/monthly_menus/3/unpublish/?institution=all',
        { method: 'POST' },
      )
    })
  })

  describe('dishes', () => {
    it('sends only the fields that were provided when updating', async () => {
      await updateDish(7, { price: '2.50', ingredients: [1, 2] }, null)

      const [url, options] = apiClient.mock.calls[0]
      const form = options.body
      expect(url).toBe('/catalog/dishes/7/')
      expect(options.method).toBe('PATCH')
      expect(form.get('price')).toBe('2.50')
      expect(form.getAll('ingredients')).toEqual(['1', '2'])
      expect(form.has('name')).toBe(false)
      expect(form.has('description')).toBe(false)
    })
  })

  describe('combos', () => {
    it('creates a combo as multipart with the items as JSON text', async () => {
      const image = new File(['x'], 'banner.png', { type: 'image/png' })

      await createCombo({ ...COMBO, imageFile: image }, null)

      const [url, options] = apiClient.mock.calls[0]
      const form = options.body
      expect(url).toBe('/catalog/combos/')
      expect(options.method).toBe('POST')
      expect(options.isFormData).toBe(true)
      expect(form.get('name')).toBe('Combo Escolar')
      expect(form.get('start_date')).toBe('2026-10-01')
      expect(form.get('end_date')).toBe('2026-10-31')
      expect(JSON.parse(form.get('items'))).toEqual([
        { product_id: 1, quantity: 2 },
        { product_id: 3, quantity: 1 },
      ])
      expect(form.get('image')).toBeInstanceOf(File)
    })

    it('updates a combo with PATCH and no image when it did not change', async () => {
      await updateCombo(9, COMBO, 4)

      const [url, options] = apiClient.mock.calls[0]
      expect(url).toBe('/catalog/combos/9/?institution=4')
      expect(options.method).toBe('PATCH')
      expect(options.body.has('image')).toBe(false)
    })

    it('deletes a combo', async () => {
      await deleteCombo(9, null)

      expect(apiClient).toHaveBeenCalledWith('/catalog/combos/9/', { method: 'DELETE' })
    })
  })
})
