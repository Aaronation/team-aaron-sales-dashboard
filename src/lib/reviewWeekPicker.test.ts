import { describe, expect, it } from 'vitest'
import {
  isoWeeksInYear,
  isDuoCalendarWeek,
  isDuoReviewWeek,
  openingReviewWeekCursor,
  reviewWeekYearReady,
  weekButtonLabel,
  weekOverlapsCalendarMonth,
  weeksForReviewMonth,
} from './reviewWeekPicker'

describe('Duo Review week Design B', () => {
  it('opens on October 2026 when the review week is 2026-W42', () => {
    expect(openingReviewWeekCursor('2026-W42')).toEqual({ year: 2026, month: 10 })
  })

  it('lists October 2026 weeks newest first, including the straddling W40 and W44', () => {
    expect(weeksForReviewMonth(2026, 10)).toEqual([
      '2026-W44',
      '2026-W43',
      '2026-W42',
      '2026-W41',
      '2026-W40',
    ])
    expect(weekOverlapsCalendarMonth('2026-W40', 2026, 9)).toBe(true)
    expect(weekOverlapsCalendarMonth('2026-W40', 2026, 10)).toBe(true)
    expect(weekOverlapsCalendarMonth('2026-W44', 2026, 10)).toBe(true)
    expect(weekOverlapsCalendarMonth('2026-W44', 2026, 11)).toBe(true)
  })

  it('keeps 2026-W53 in December because 2026 has 53 ISO weeks', () => {
    expect(isoWeeksInYear(2026)).toBe(53)
    expect(weeksForReviewMonth(2026, 12)).toEqual([
      '2026-W53',
      '2026-W52',
      '2026-W51',
      '2026-W50',
      '2026-W49',
    ])
    expect(weekButtonLabel('2026-W53')).toBe('W53')
  })

  it('lists October 2025 weeks and leaves 2025-W42 unchecked against the 2026 review week', () => {
    expect(weeksForReviewMonth(2025, 10)).toEqual([
      '2025-W44',
      '2025-W43',
      '2025-W42',
      '2025-W41',
      '2025-W40',
    ])
  })

  it('keeps a boundary week with its own ISO year', () => {
    expect(weekOverlapsCalendarMonth('2026-W01', 2025, 12)).toBe(true)
    expect(weeksForReviewMonth(2025, 12)).not.toContain('2026-W01')
    expect(weeksForReviewMonth(2026, 1)).toContain('2026-W01')
    expect(weeksForReviewMonth(2027, 1)).not.toContain('2026-W53')
    expect(weeksForReviewMonth(2026, 12)).toContain('2026-W53')
  })

  it('shows 2027 only after 2027 weeks are imported', () => {
    expect(reviewWeekYearReady(2025, ['2026-W42'])).toBe(true)
    expect(reviewWeekYearReady(2026, ['2026-W42'])).toBe(true)
    expect(reviewWeekYearReady(2027, ['2026-W42'])).toBe(false)
    expect(reviewWeekYearReady(2027, ['2026-W42', '2027-W01'])).toBe(true)
    expect(isDuoReviewWeek('2026-W53', ['2026-W42'])).toBe(true)
    expect(isDuoReviewWeek('2027-W01', ['2026-W42'])).toBe(false)
    expect(isDuoReviewWeek('2027-W01', ['2027-W10'])).toBe(true)
    expect(isDuoCalendarWeek('2026-W53')).toBe(true)
    expect(isDuoCalendarWeek('2025-W53')).toBe(false)
  })
})
