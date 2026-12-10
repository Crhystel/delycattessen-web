import { describe, expect, it } from 'vitest'
import {
  adaptCombo,
  adaptDish,
  adaptMonthlyMenu,
  comboMissingItems,
  dayStatus,
  formatLongDate,
  getMonthWeekdays,
  monthLabel,
  monthStats,
  sortMenusNewestFirst,
} from './menuUtils'

describe('menuUtils (RF-05 monthly menu and combos)', () => {
  describe('getMonthWeekdays', () => {
    it('returns only Monday to Friday', () => {
      // October 2026 starts on a Thursday and has 31 days: 22 business days.
      const days = getMonthWeekdays(2026, 9)

      expect(days).toHaveLength(22)
      expect(days.every((d) => d.weekday >= 1 && d.weekday <= 5)).toBe(true)
      expect(days[0]).toEqual({ date: '2026-10-01', day: 1, weekday: 4 })
    })

    it('skips weekends', () => {
      const dates = getMonthWeekdays(2026, 9).map((d) => d.date)

      expect(dates).not.toContain('2026-10-03')
      expect(dates).not.toContain('2026-10-04')
    })

    it('handles February of a leap year', () => {
      const dates = getMonthWeekdays(2028, 1).map((d) => d.date)

      expect(dates).toContain('2028-02-29')
      expect(dates).toHaveLength(21)
    })
  })

  describe('labels', () => {
    it('monthLabel names the month in Spanish', () => {
      expect(monthLabel(2026, 0)).toBe('Enero 2026')
      expect(monthLabel(2026, 11)).toBe('Diciembre 2026')
    })

    it('formatLongDate capitalizes the weekday', () => {
      expect(formatLongDate('2026-10-14')).toBe('Miércoles, 14 de octubre')
    })
  })

  describe('dayStatus', () => {
    it.each([
      [0, 'pending'],
      [1, 'incomplete'],
      [2, 'complete'],
      [5, 'complete'],
    ])('%i dishes -> %s', (count, status) => {
      expect(dayStatus(count)).toBe(status)
    })
  })

  describe('monthStats', () => {
    const base = { year: 2026, monthIndex: 9, days: {} }

    it('counts configured business days and registered dishes', () => {
      const stats = monthStats({
        ...base,
        days: {
          '2026-10-01': ['d1', 'd2'],
          '2026-10-02': ['d1'],
          '2026-10-05': [],
        },
      })

      expect(stats.totalDays).toBe(22)
      expect(stats.configuredDays).toBe(2)
      expect(stats.registeredDishes).toBe(3)
    })

    it('ignores dishes assigned to weekend dates', () => {
      const stats = monthStats({ ...base, days: { '2026-10-03': ['d1'] } })

      expect(stats.configuredDays).toBe(0)
      expect(stats.registeredDishes).toBe(0)
    })

    it('prefers totalPreorders when the API sends it', () => {
      expect(monthStats({ ...base, totalPreorders: 9, preorders: { '2026-10-01': 2 } }).totalPreorders).toBe(9)
    })

    it('otherwise sums the per-day preorders', () => {
      expect(
        monthStats({ ...base, preorders: { '2026-10-01': 2, '2026-10-02': 3 } }).totalPreorders,
      ).toBe(5)
      expect(monthStats(base).totalPreorders).toBe(0)
    })
  })

  describe('adaptMonthlyMenu', () => {
    it('maps a published menu', () => {
      const menu = adaptMonthlyMenu({
        id: 3,
        year: 2026,
        month: 10,
        status: 'PUBLISHED',
        published_at: '2026-09-28T12:00:00Z',
        total_preorders: 4,
        institution_name: 'Sede A',
        days: [{ date: '2026-10-01', dish_ids: [1, 2], preorder_count: 4 }],
      })

      expect(menu).toMatchObject({
        id: 3,
        year: 2026,
        monthIndex: 9,
        month: 'Octubre 2026',
        status: 'Publicado',
        statusRaw: 'PUBLISHED',
        publicationDate: '2026-09-28',
        totalPreorders: 4,
        institutionName: 'Sede A',
      })
      expect(menu.days).toEqual({ '2026-10-01': [1, 2] })
      expect(menu.preorders).toEqual({ '2026-10-01': 4 })
    })

    it('treats anything not published as a draft and tolerates missing fields', () => {
      const menu = adaptMonthlyMenu({ id: 1, year: 2026, month: 1, status: 'DRAFT' })

      expect(menu.status).toBe('Borrador')
      expect(menu.publicationDate).toBeNull()
      expect(menu.days).toEqual({})
      expect(menu.totalPreorders).toBe(0)
      expect(menu.institutionName).toBeNull()
    })
  })

  describe('adaptDish', () => {
    it('maps the API dish', () => {
      expect(
        adaptDish({
          id: 1,
          name: 'Arroz',
          price: '3.50',
          is_active: true,
          ingredients: [{ id: 1, name: 'Arroz' }, 'Pollo'],
          allergens: ['Gluten'],
          institution_name: 'Sede A',
        }),
      ).toEqual({
        id: 1,
        name: 'Arroz',
        description: '',
        price: '3.50',
        image: null,
        ingredients: ['Arroz', 'Pollo'],
        allergens: ['Gluten'],
        isActive: true,
        institutionName: 'Sede A',
      })
    })

    it('defaults optional collections', () => {
      const dish = adaptDish({ id: 2, name: 'Sopa', price: '2.00', is_active: false })

      expect(dish.ingredients).toEqual([])
      expect(dish.allergens).toEqual([])
      expect(dish.isActive).toBe(false)
    })
  })

  describe('adaptCombo', () => {
    const apiCombo = {
      id: 9,
      name: 'Combo Clásico',
      price: '4.50',
      regular_price: '5.00',
      available_quantity: 12,
      is_available: true,
      status: 'ACTIVE',
      start_date: '2026-10-01',
      end_date: '2026-10-31',
      items: [{ product_id: 1, name: 'Sándwich', price: '3.00', quantity: 1, stock: 20, is_active: true }],
    }

    it('converts amounts to numbers and renames item fields', () => {
      const combo = adaptCombo(apiCombo)

      expect(combo.price).toBe(4.5)
      expect(combo.regularPrice).toBe(5)
      expect(combo.availableQuantity).toBe(12)
      expect(combo.items[0]).toEqual({
        productId: 1,
        name: 'Sándwich',
        price: 3,
        quantity: 1,
        stock: 20,
        isActive: true,
      })
      expect(combo.startDate).toBe('2026-10-01')
      expect(combo.image).toBeNull()
    })

    it('tolerates an older backend without stock fields', () => {
      const combo = adaptCombo({
        ...apiCombo,
        available_quantity: undefined,
        is_available: undefined,
        items: [{ product_id: 1, name: 'X', price: '1', quantity: 2 }],
      })

      expect(combo.availableQuantity).toBeNull()
      expect(combo.isAvailable).toBe(true)
      expect(combo.items[0].stock).toBeNull()
      expect(combo.items[0].isActive).toBe(true)
    })

    it('keeps a stock of 0 instead of treating it as unknown', () => {
      const combo = adaptCombo({ ...apiCombo, available_quantity: 0 })

      expect(combo.availableQuantity).toBe(0)
    })
  })

  describe('comboMissingItems', () => {
    const item = (overrides) => ({ productId: 1, quantity: 2, stock: 10, isActive: true, ...overrides })

    it('flags inactive products and products without enough stock', () => {
      const missing = comboMissingItems({
        items: [
          item({ productId: 1 }),
          item({ productId: 2, isActive: false }),
          item({ productId: 3, stock: 1 }),
        ],
      })

      expect(missing.map((i) => i.productId)).toEqual([2, 3])
    })

    it('does not flag unknown stock', () => {
      expect(comboMissingItems({ items: [item({ stock: null })] })).toEqual([])
    })

    it('accepts stock exactly equal to the needed quantity', () => {
      expect(comboMissingItems({ items: [item({ stock: 2 })] })).toEqual([])
    })
  })

  describe('sortMenusNewestFirst', () => {
    it('orders by year and month descending without mutating the input', () => {
      const menus = [
        { id: 1, year: 2026, monthIndex: 8 },
        { id: 2, year: 2027, monthIndex: 0 },
        { id: 3, year: 2026, monthIndex: 11 },
      ]

      expect(sortMenusNewestFirst(menus).map((m) => m.id)).toEqual([2, 3, 1])
      expect(menus.map((m) => m.id)).toEqual([1, 2, 3])
    })
  })
})
