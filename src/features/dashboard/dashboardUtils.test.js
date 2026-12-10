import { describe, expect, it } from 'vitest'
import {
  bucketLabel,
  defaultGranularity,
  formatChange,
  formatCount,
  formatMoney,
  hasSales,
  parseIsoDate,
  presetRange,
  rangeDays,
  rangeLabel,
  toChartData,
  toIsoDate,
} from './dashboardUtils'

// Wednesday, 14 October 2026 (local time).
const TODAY = new Date(2026, 9, 14, 18, 30)

describe('dashboardUtils (RF-07 sales analytics)', () => {
  describe('toIsoDate / parseIsoDate', () => {
    it('formats the local date with zero padding', () => {
      expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05')
    })

    it('round-trips with parseIsoDate', () => {
      expect(toIsoDate(parseIsoDate('2026-03-09'))).toBe('2026-03-09')
    })
  })

  describe('presetRange', () => {
    it('"today" is a single-day range', () => {
      expect(presetRange('today', TODAY)).toEqual({
        date_from: '2026-10-14',
        date_to: '2026-10-14',
      })
    })

    it('"7d" covers today and the 6 previous days', () => {
      expect(presetRange('7d', TODAY)).toEqual({
        date_from: '2026-10-08',
        date_to: '2026-10-14',
      })
    })

    it('"30d" covers today and the 29 previous days (crossing months)', () => {
      expect(presetRange('30d', TODAY)).toEqual({
        date_from: '2026-09-15',
        date_to: '2026-10-14',
      })
    })

    it('"month" runs from the 1st until today', () => {
      expect(presetRange('month', TODAY)).toEqual({
        date_from: '2026-10-01',
        date_to: '2026-10-14',
      })
    })

    it('ignores the time of day', () => {
      expect(presetRange('today', new Date(2026, 9, 14, 23, 59, 59)).date_to).toBe('2026-10-14')
    })
  })

  describe('rangeDays', () => {
    it('counts both ends of the range', () => {
      expect(rangeDays({ date_from: '2026-10-01', date_to: '2026-10-01' })).toBe(1)
      expect(rangeDays({ date_from: '2026-10-01', date_to: '2026-10-31' })).toBe(31)
    })
  })

  describe('defaultGranularity', () => {
    it.each([
      [1, 'day'],
      [31, 'day'],
      [32, 'week'],
      [120, 'week'],
      [121, 'month'],
    ])('a %i-day range is shown by %s', (days, expected) => {
      const range = { date_from: '2026-01-01', date_to: toIsoDate(new Date(2026, 0, days)) }

      expect(defaultGranularity(range)).toBe(expected)
    })
  })

  describe('formatting', () => {
    it('formatMoney renders USD with the es-EC separators', () => {
      expect(formatMoney(1234.5)).toMatch(/^\$\s?1\.234,50$/)
      expect(formatMoney('0')).toMatch(/^\$\s?0,00$/)
    })

    it('formatCount uses thousands separators', () => {
      expect(formatCount(1234567)).toBe('1.234.567')
    })

    it('formatChange prefixes positive changes with +', () => {
      expect(formatChange(12.5)).toBe('+12,5 %')
    })

    it('formatChange keeps the sign of negative changes and has no sign for 0', () => {
      expect(formatChange(-3)).toBe('-3 %')
      expect(formatChange(0)).toBe('0 %')
    })
  })

  describe('labels', () => {
    it('bucketLabel adapts to the granularity', () => {
      expect(bucketLabel('2026-10-01', 'day')).toMatch(/^jue\.? 1$/)
      expect(bucketLabel('2026-10-01', 'week')).toMatch(/^1 oct/)
      expect(bucketLabel('2026-10-01', 'month')).toMatch(/^oct\.? 26$/)
    })

    it('rangeLabel shows a long date for a single day', () => {
      expect(rangeLabel({ date_from: '2026-10-01', date_to: '2026-10-01' })).toBe(
        'jueves, 1 de octubre de 2026',
      )
    })

    it('rangeLabel shows both ends for a multi-day range', () => {
      const label = rangeLabel({ date_from: '2026-10-01', date_to: '2026-10-14' })

      expect(label).toMatch(/^1 oct.* 2026 – 14 oct.* 2026$/)
    })
  })

  describe('toChartData', () => {
    const series = [
      {
        bucket_start: '2026-10-01',
        revenue: '12.50',
        transactions: 3,
        channels: { CASH: '5.00', WALLET: '7.50', CREDIT: '0.00', PREORDER: '0.00' },
      },
    ]

    it('flattens each bucket with numeric amounts per channel', () => {
      const [row] = toChartData(series, 'day')

      expect(row.revenue).toBe(12.5)
      expect(row.CASH).toBe(5)
      expect(row.WALLET).toBe(7.5)
      expect(row.CREDIT).toBe(0)
      expect(row.PREORDER).toBe(0)
    })

    it('keeps the original fields and adds a label', () => {
      const [row] = toChartData(series, 'day')

      expect(row.bucket_start).toBe('2026-10-01')
      expect(row.transactions).toBe(3)
      expect(row.label).toBeTruthy()
    })

    it('returns an empty list for an empty series', () => {
      expect(toChartData([], 'day')).toEqual([])
    })
  })

  describe('hasSales', () => {
    it('is true when there is at least one transaction in the period', () => {
      expect(hasSales({ kpis: { transactions: { current: 4 } } })).toBe(true)
    })

    it('is false when there were no transactions', () => {
      expect(hasSales({ kpis: { transactions: { current: 0 } } })).toBe(false)
    })
  })
})
