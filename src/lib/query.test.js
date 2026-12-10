import { describe, expect, it } from 'vitest'
import { buildQuery } from './query'

describe('buildQuery', () => {
  it('returns an empty string when there is nothing to send', () => {
    expect(buildQuery()).toBe('')
    expect(buildQuery({})).toBe('')
  })

  it('serializes params as a query string', () => {
    expect(buildQuery({ date_from: '2026-10-01', date_to: '2026-10-31' })).toBe(
      '?date_from=2026-10-01&date_to=2026-10-31',
    )
  })

  it('skips undefined, null and empty-string values', () => {
    expect(buildQuery({ a: undefined, b: null, c: '', d: 'ok' })).toBe('?d=ok')
  })

  it('keeps falsy-but-meaningful values such as 0', () => {
    expect(buildQuery({ page: 0 })).toBe('?page=0')
  })

  it('adds the institution when one is selected', () => {
    expect(buildQuery({}, 3)).toBe('?institution=3')
    expect(buildQuery({ month: '2026-09' }, 'all')).toBe('?month=2026-09&institution=all')
  })

  it('leaves the institution out when null (the user\'s own)', () => {
    expect(buildQuery({ month: '2026-09' }, null)).toBe('?month=2026-09')
  })

  it('encodes special characters', () => {
    expect(buildQuery({ q: 'a b&c' })).toBe('?q=a+b%26c')
  })
})
