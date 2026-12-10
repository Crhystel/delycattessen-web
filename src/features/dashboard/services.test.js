import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../services/apiClient', () => ({ apiClient: vi.fn().mockResolvedValue({}) }))

import { apiClient } from '../../services/apiClient'
import { getSalesSummary, getSalesTimeseries, getTopCombos, getTopProducts } from './services'

const RANGE = { date_from: '2026-10-01', date_to: '2026-10-14' }

describe('dashboard services', () => {
  beforeEach(() => {
    apiClient.mockClear()
  })

  it('getSalesSummary sends the range and no institution for the user\'s own', async () => {
    await getSalesSummary(RANGE, null)

    expect(apiClient).toHaveBeenCalledWith(
      '/pos/analytics/summary/?date_from=2026-10-01&date_to=2026-10-14',
    )
  })

  it('getSalesSummary appends the selected institution', async () => {
    await getSalesSummary(RANGE, 5)

    expect(apiClient).toHaveBeenCalledWith(
      '/pos/analytics/summary/?date_from=2026-10-01&date_to=2026-10-14&institution=5',
    )
  })

  it('getSalesTimeseries adds the granularity', async () => {
    await getSalesTimeseries(RANGE, 'week', 'all')

    expect(apiClient).toHaveBeenCalledWith(
      '/pos/analytics/timeseries/?date_from=2026-10-01&date_to=2026-10-14&granularity=week&institution=all',
    )
  })

  it('getTopProducts and getTopCombos hit their own endpoints', async () => {
    await getTopProducts(RANGE, null)
    await getTopCombos(RANGE, 2)

    expect(apiClient).toHaveBeenNthCalledWith(
      1,
      '/pos/analytics/top-products/?date_from=2026-10-01&date_to=2026-10-14',
    )
    expect(apiClient).toHaveBeenNthCalledWith(
      2,
      '/pos/analytics/top-combos/?date_from=2026-10-01&date_to=2026-10-14&institution=2',
    )
  })

  it('does not mutate the range object it receives', async () => {
    const range = { ...RANGE }

    await getSalesTimeseries(range, 'day', null)

    expect(range).toEqual(RANGE)
  })
})
