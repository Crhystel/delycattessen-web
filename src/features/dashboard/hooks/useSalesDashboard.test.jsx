import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
const institution = vi.hoisted(() => ({ current: { selectedInstitution: null } }))
const api = vi.hoisted(() => ({
  getSalesSummary: vi.fn(),
  getSalesTimeseries: vi.fn(),
  getTopCombos: vi.fn(),
  getTopProducts: vi.fn(),
}))

vi.mock('../../../context/ToastContext', () => ({ useToast: () => toast }))
vi.mock('../../../context/InstitutionContext', () => ({
  useInstitution: () => institution.current,
}))
vi.mock('../services', () => api)

import { presetRange } from '../dashboardUtils'
import { useSalesDashboard } from './useSalesDashboard'

const ROW = { bucket_start: '2026-10-01', date_from: '2026-10-01', date_to: '2026-10-01' }

async function renderDashboard() {
  const hook = renderHook(() => useSalesDashboard())
  await waitFor(() => expect(hook.result.current.summary.loading).toBe(false))
  return hook
}

describe('useSalesDashboard', () => {
  beforeEach(() => {
    institution.current = { selectedInstitution: null }
    api.getSalesSummary.mockResolvedValue({ kpis: { transactions: { current: 1 } }, channels: {} })
    api.getSalesTimeseries.mockResolvedValue([])
    api.getTopProducts.mockResolvedValue([])
    api.getTopCombos.mockResolvedValue({ items: [], totals: {} })
  })

  it('starts on the current month and loads every metric for the user\'s institution', async () => {
    const { result } = await renderDashboard()

    const range = presetRange('month')
    expect(result.current.presetId).toBe('month')
    expect(result.current.range).toEqual(range)
    expect(api.getSalesSummary).toHaveBeenCalledWith(range, null)
    expect(api.getSalesTimeseries).toHaveBeenCalledWith(range, result.current.granularity, null)
    expect(api.getTopProducts).toHaveBeenCalledWith(range, null)
    expect(api.getTopCombos).toHaveBeenCalledWith(range, null)
  })

  it('does not request bucket details until a bucket is picked', async () => {
    await renderDashboard()

    expect(api.getSalesSummary).toHaveBeenCalledTimes(1)
    expect(api.getTopProducts).toHaveBeenCalledTimes(1)
  })

  // 11e92cc: switching campus crashed the dashboard and the teacher-credit report.
  describe('changing campus (11e92cc)', () => {
    it('refetches with each institution value without crashing', async () => {
      const { rerender } = await renderDashboard()

      for (const next of ['all', 3, null]) {
        institution.current = { selectedInstitution: next }
        rerender()
        await waitFor(() =>
          expect(api.getSalesSummary).toHaveBeenLastCalledWith(expect.any(Object), next),
        )
      }
      expect(api.getTopCombos).toHaveBeenLastCalledWith(expect.any(Object), null)
    })

    it('drops the clicked bucket when the institution changes', async () => {
      const { result, rerender } = await renderDashboard()
      act(() => result.current.selectBucket(ROW))
      expect(result.current.bucket).not.toBeNull()

      institution.current = { selectedInstitution: 3 }
      rerender()

      expect(result.current.bucket).toBeNull()
    })
  })

  describe('bucket detail', () => {
    it('loads the summary and top products of the picked bucket range', async () => {
      const { result } = await renderDashboard()

      act(() => result.current.selectBucket(ROW))

      await waitFor(() =>
        expect(api.getSalesSummary).toHaveBeenCalledWith(
          { date_from: '2026-10-01', date_to: '2026-10-01' },
          null,
        ),
      )
      expect(api.getTopProducts).toHaveBeenCalledWith(
        { date_from: '2026-10-01', date_to: '2026-10-01' },
        null,
      )
    })

    it('clearBucket removes the selection', async () => {
      const { result } = await renderDashboard()
      act(() => result.current.selectBucket(ROW))

      act(() => result.current.clearBucket())

      expect(result.current.bucket).toBeNull()
    })

    it('changing the granularity discards the selection', async () => {
      const { result } = await renderDashboard()
      act(() => result.current.selectBucket(ROW))

      act(() => result.current.setGranularity('week'))

      expect(result.current.bucket).toBeNull()
      expect(result.current.granularity).toBe('week')
    })
  })

  describe('period selection', () => {
    it('selectPreset applies the preset range and resets the granularity choice', async () => {
      const { result } = await renderDashboard()
      act(() => result.current.setGranularity('month'))

      act(() => result.current.selectPreset('today'))

      expect(result.current.presetId).toBe('today')
      expect(result.current.range).toEqual(presetRange('today'))
      expect(result.current.granularity).toBe('day')
    })

    it('setCustomRange accepts a valid range and clears the preset', async () => {
      const { result } = await renderDashboard()

      act(() => result.current.setCustomRange({ date_from: '2026-01-01', date_to: '2026-06-30' }))

      expect(result.current.presetId).toBeNull()
      expect(result.current.range).toEqual({ date_from: '2026-01-01', date_to: '2026-06-30' })
      expect(result.current.granularity).toBe('month')
    })

    it('setCustomRange ignores an inverted or incomplete range', async () => {
      const { result } = await renderDashboard()
      const before = result.current.range

      act(() => result.current.setCustomRange({ date_from: '2026-10-10', date_to: '2026-10-01' }))
      act(() => result.current.setCustomRange({ date_from: '', date_to: '2026-10-01' }))

      expect(result.current.range).toEqual(before)
      expect(result.current.presetId).toBe('month')
    })
  })

  it('reload() refetches the four main metrics', async () => {
    const { result } = await renderDashboard()

    act(() => result.current.reload())

    await waitFor(() => expect(api.getSalesSummary).toHaveBeenCalledTimes(2))
    expect(api.getSalesTimeseries).toHaveBeenCalledTimes(2)
    expect(api.getTopProducts).toHaveBeenCalledTimes(2)
    expect(api.getTopCombos).toHaveBeenCalledTimes(2)
  })
})
