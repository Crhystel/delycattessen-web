import { describe, expect, it } from 'vitest'
import { ALL_INSTITUTIONS, institutionQuery } from './institutions'

describe('institutions', () => {
  it('uses "all" as the consolidated-view marker', () => {
    expect(ALL_INSTITUTIONS).toBe('all')
  })

  it('builds no query for the user\'s own institution (null)', () => {
    expect(institutionQuery(null)).toBe('')
  })

  it('builds ?institution=all for the consolidated view', () => {
    expect(institutionQuery(ALL_INSTITUTIONS)).toBe('?institution=all')
  })

  it('builds ?institution=<id> for a specific campus', () => {
    expect(institutionQuery(7)).toBe('?institution=7')
  })
})
