import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  comboAvailableUnits,
  comboToForm,
  emptyComboForm,
  formToComboPayload,
  regularPrice,
  shortItems,
  unavailableItems,
  validateCombo,
} from './comboForm'

const products = [
  { id: 1, name: 'Sándwich', price: '3.00', stock: 10, is_active: true },
  { id: 2, name: 'Jugo', price: '1.50', stock: 3, is_active: true },
  { id: 3, name: 'Galleta', price: '0.75', stock: 50, is_active: false },
]

function validForm(overrides = {}) {
  return {
    name: 'Combo Escolar',
    price: '4.00',
    items: [{ productId: 1, quantity: 1 }],
    startDate: '2026-10-14',
    endDate: '2026-10-21',
    image: null,
    imageFile: new File(['x'], 'banner.png'),
    ...overrides,
  }
}

describe('comboForm (RF-05 combos)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('emptyComboForm', () => {
    it('defaults to today through the next 7 days', () => {
      const form = emptyComboForm()

      expect(form.startDate).toBe('2026-10-14')
      expect(form.endDate).toBe('2026-10-21')
      expect(form.items).toEqual([])
      expect(form.imageFile).toBeNull()
    })
  })

  describe('comboToForm', () => {
    it('turns an adapted combo into editable text/ids', () => {
      const form = comboToForm({
        name: 'Combo',
        price: 4.5,
        items: [{ productId: 1, quantity: 2, name: 'X', price: 3 }],
        startDate: '2026-10-01',
        endDate: '2026-10-31',
        image: '/media/c.png',
      })

      expect(form).toEqual({
        name: 'Combo',
        price: '4.50',
        items: [{ productId: 1, quantity: 2 }],
        startDate: '2026-10-01',
        endDate: '2026-10-31',
        image: '/media/c.png',
        imageFile: null,
      })
    })
  })

  describe('regularPrice', () => {
    it('adds up price x quantity of each product', () => {
      expect(
        regularPrice(
          [
            { productId: 1, quantity: 2 },
            { productId: 2, quantity: 1 },
          ],
          products,
        ),
      ).toBe(7.5)
    })

    it('ignores products that are no longer in the catalog', () => {
      expect(regularPrice([{ productId: 99, quantity: 5 }], products)).toBe(0)
    })
  })

  describe('comboAvailableUnits', () => {
    it('is limited by the scarcest product', () => {
      // 10 / 2 = 5 sandwiches, 3 / 1 = 3 juices -> 3 combos.
      expect(
        comboAvailableUnits(
          [
            { productId: 1, quantity: 2 },
            { productId: 2, quantity: 1 },
          ],
          products,
        ),
      ).toBe(3)
    })

    it('floors partial units', () => {
      expect(comboAvailableUnits([{ productId: 2, quantity: 2 }], products)).toBe(1)
    })

    it('is 0 for an empty combo, an inactive product or a missing one', () => {
      expect(comboAvailableUnits([], products)).toBe(0)
      expect(comboAvailableUnits([{ productId: 3, quantity: 1 }], products)).toBe(0)
      expect(comboAvailableUnits([{ productId: 99, quantity: 1 }], products)).toBe(0)
    })

    it('is 0 when a quantity is not positive', () => {
      expect(comboAvailableUnits([{ productId: 1, quantity: 0 }], products)).toBe(0)
    })
  })

  describe('unavailableItems', () => {
    it('returns items whose product was deleted, with the name the combo saved', () => {
      const result = unavailableItems(
        [
          { productId: 1, quantity: 1 },
          { productId: 99, quantity: 2 },
        ],
        products,
        [{ productId: 99, name: 'Producto borrado', quantity: 2 }],
      )

      expect(result).toEqual([{ productId: 99, quantity: 2, name: 'Producto borrado' }])
    })
  })

  describe('shortItems', () => {
    it('flags items without enough stock', () => {
      const result = shortItems([{ productId: 2, quantity: 5 }], products)

      expect(result).toEqual([{ productId: 2, quantity: 5, name: 'Jugo' }])
    })

    it('flags inactive products', () => {
      expect(shortItems([{ productId: 3, quantity: 1 }], products)).toHaveLength(1)
    })

    it('when editing, ignores items that did not grow (the backend only checks new or higher quantities)', () => {
      const original = [{ productId: 2, quantity: 5, name: 'Jugo' }]

      expect(shortItems([{ productId: 2, quantity: 5 }], products, original)).toEqual([])
      expect(shortItems([{ productId: 2, quantity: 4 }], products, original)).toEqual([])
      expect(shortItems([{ productId: 2, quantity: 6 }], products, original)).toHaveLength(1)
    })
  })

  describe('validateCombo', () => {
    it('accepts a valid new combo', () => {
      expect(validateCombo(validForm(), false, products)).toEqual({})
    })

    it('requires a name', () => {
      expect(validateCombo(validForm({ name: '   ' }), false, products).name).toBeDefined()
    })

    it('requires at least one product', () => {
      expect(validateCombo(validForm({ items: [] }), false, products).items).toMatch(
        /al menos un producto/,
      )
    })

    it('names the products without stock', () => {
      const errors = validateCombo(
        validForm({ items: [{ productId: 2, quantity: 9 }] }),
        false,
        products,
      )

      expect(errors.items).toBe('Sin stock suficiente: Jugo.')
    })

    it.each(['', '0', '-1'])('rejects the price "%s"', (price) => {
      expect(validateCombo(validForm({ price }), false, products).price).toBeDefined()
    })

    it('requires an image only when creating', () => {
      const noImage = validForm({ imageFile: null })

      expect(validateCombo(noImage, false, products).image).toBeDefined()
      expect(validateCombo(noImage, true, products).image).toBeUndefined()
    })

    it('requires both dates', () => {
      expect(validateCombo(validForm({ endDate: '' }), false, products).endDate).toMatch(
        /fechas de inicio y fin/,
      )
    })

    it('rejects an end date before the start date', () => {
      const errors = validateCombo(
        validForm({ startDate: '2026-10-20', endDate: '2026-10-15' }),
        false,
        products,
      )

      expect(errors.endDate).toMatch(/anterior a la de inicio/)
    })

    it('rejects an end date in the past for a new combo but not when editing', () => {
      const past = validForm({ startDate: '2026-10-01', endDate: '2026-10-10' })

      expect(validateCombo(past, false, products).endDate).toMatch(/en el pasado/)
      expect(validateCombo(past, true, products).endDate).toBeUndefined()
    })

    it('accepts an end date equal to today', () => {
      const today = validForm({ startDate: '2026-10-14', endDate: '2026-10-14' })

      expect(validateCombo(today, false, products).endDate).toBeUndefined()
    })
  })

  describe('formToComboPayload', () => {
    it('trims the name, fixes the price to 2 decimals and includes the image', () => {
      const form = validForm({ name: '  Combo  ', price: '4.5' })

      const payload = formToComboPayload(form)

      expect(payload).toEqual({
        name: 'Combo',
        price: '4.50',
        items: form.items,
        startDate: '2026-10-14',
        endDate: '2026-10-21',
        imageFile: form.imageFile,
      })
    })

    it('leaves the image out when none was chosen (editing without changing it)', () => {
      expect(formToComboPayload(validForm({ imageFile: null }))).not.toHaveProperty('imageFile')
    })
  })
})
