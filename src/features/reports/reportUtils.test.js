import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  adaptReport,
  currentMonth,
  formatAmount,
  periodLabel,
  reportFileName,
} from './reportUtils'

const API_REPORT = {
  date_from: '2026-10-01',
  date_to: '2026-10-26',
  teachers: [
    {
      teacher_id: 7,
      full_name: 'Ana Pérez',
      email: null,
      institution_name: 'Sede A',
      consumptions: 2,
      total: '8.75',
      statement_status: 'QUEUED',
      statement_sent_at: null,
      sales: [
        {
          id: 100,
          created_at: '2026-10-18T10:35:00',
          total_amount: '5.25',
          items: [
            { quantity: 2, menu_item_name: 'Empanada' },
            { quantity: 1, menu_item_name: 'Jugo' },
          ],
        },
      ],
    },
  ],
  totals: { teachers: 1, consumptions: 2, amount: '8.75' },
}

describe('reportUtils', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  describe('periodLabel', () => {
    it('describes a day range inside one month', () => {
      expect(periodLabel('2026-10-01', '2026-10-26')).toBe('1 al 26 de octubre de 2026')
    })

    it('collapses a single-day period', () => {
      expect(periodLabel('2026-10-01', '2026-10-01')).toBe('1 de octubre de 2026')
    })

    it('uses the month of the end date', () => {
      expect(periodLabel('2026-12-01', '2026-12-31')).toBe('1 al 31 de diciembre de 2026')
    })
  })

  describe('formatAmount', () => {
    it('renders dollars with two decimals', () => {
      expect(formatAmount('8.7')).toBe('$8.70')
      expect(formatAmount(0)).toBe('$0.00')
    })
  })

  describe('currentMonth', () => {
    it('returns the current month as YYYY-MM with zero padding', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date(2026, 2, 15))

      expect(currentMonth()).toBe('2026-03')
    })
  })

  describe('reportFileName', () => {
    it('slugifies the institution and keeps the period and extension', () => {
      expect(reportFileName('Sede A', '2026-10-01', '2026-10-26', 'pdf')).toBe(
        'consumo-docentes-sede-a-2026-10-01_2026-10-26.pdf',
      )
    })

    it('strips accents and punctuation', () => {
      expect(reportFileName('Colegio Educación  (Norte)', '2026-09-01', '2026-09-30', 'xlsx')).toBe(
        'consumo-docentes-colegio-educacion-norte-2026-09-01_2026-09-30.xlsx',
      )
    })

    it('falls back to "sede" when nothing usable is left', () => {
      expect(reportFileName('¡¿?!', '2026-09-01', '2026-09-30', 'pdf')).toBe(
        'consumo-docentes-sede-2026-09-01_2026-09-30.pdf',
      )
    })
  })

  describe('adaptReport', () => {
    it('maps the period, totals and teacher basics', () => {
      const report = adaptReport(API_REPORT)

      expect(report.dateFrom).toBe('2026-10-01')
      expect(report.dateTo).toBe('2026-10-26')
      expect(report.period).toBe('1 al 26 de octubre de 2026')
      expect(report.totals).toEqual({ teachers: 1, consumptions: 2, amount: 8.75 })
      const [teacher] = report.teachers
      expect(teacher.key).toBe('7-Sede A')
      expect(teacher.fullName).toBe('Ana Pérez')
      expect(teacher.total).toBe(8.75)
      expect(teacher.statementStatus).toBe('QUEUED')
    })

    it('defaults a missing email to an empty string', () => {
      expect(adaptReport(API_REPORT).teachers[0].email).toBe('')
    })

    it('adapts each sale: local date and time, product summary and numeric amount', () => {
      const [sale] = adaptReport(API_REPORT).teachers[0].sales

      expect(sale.id).toBe(100)
      expect(sale.date).toBe('18/10/2026')
      expect(sale.time).toMatch(/^10:35\s+a\.\s*m\.$/)
      expect(sale.products).toBe('2× Empanada, 1× Jugo')
      expect(sale.amount).toBe(5.25)
    })

    it('handles a report without teachers', () => {
      const report = adaptReport({
        ...API_REPORT,
        teachers: [],
        totals: { teachers: 0, consumptions: 0, amount: '0.00' },
      })

      expect(report.teachers).toEqual([])
      expect(report.totals.amount).toBe(0)
    })
  })
})
