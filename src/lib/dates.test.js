import { afterEach, describe, expect, it, vi } from 'vitest'
import { addDaysISO, pad2, todayISO, toISODate } from './dates'

describe('dates', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('pad2 left-pads to two digits', () => {
    expect(pad2(5)).toBe('05')
    expect(pad2(12)).toBe('12')
  })

  it('toISODate formats the local calendar date', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(toISODate(new Date(2026, 11, 31))).toBe('2026-12-31')
  })

  it('toISODate uses local time, not UTC, late at night', () => {
    expect(toISODate(new Date(2026, 9, 14, 23, 59))).toBe('2026-10-14')
  })

  it('todayISO returns the current local date', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 5, 9, 15, 0))

    expect(todayISO()).toBe('2026-06-09')
  })

  it('addDaysISO adds days within a month', () => {
    expect(addDaysISO('2026-10-01', 7)).toBe('2026-10-08')
  })

  it('addDaysISO rolls over month and year boundaries', () => {
    expect(addDaysISO('2026-10-28', 5)).toBe('2026-11-02')
    expect(addDaysISO('2026-12-30', 3)).toBe('2027-01-02')
  })

  it('addDaysISO handles negative offsets and leap days', () => {
    expect(addDaysISO('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDaysISO('2028-03-01', -1)).toBe('2028-02-29')
  })
})
