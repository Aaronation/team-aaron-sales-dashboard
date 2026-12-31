import { parseWeekKey, weekDateRange } from './aggregates'

export const REVIEW_WEEK_YEARS = [2025, 2026, 2027] as const
export const REVIEW_WEEK_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const
export const REVIEW_WEEK_MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

export type ReviewWeekYear = (typeof REVIEW_WEEK_YEARS)[number]
export type ReviewWeekMonth = (typeof REVIEW_WEEK_MONTHS)[number]

export type ReviewWeekCursor = {
  year: number
  month: ReviewWeekMonth
}

/** ISO weeks in a year. 2026 has 53. */
export function isoWeeksInYear(year: number): number {
  const dec28 = new Date(Date.UTC(year, 11, 28))
  const day = dec28.getUTCDay() || 7
  dec28.setUTCDate(dec28.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(dec28.getUTCFullYear(), 0, 1))
  return Math.ceil(((dec28.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

function addUtcDays(isoDate: string, days: number): string {
  const date = new Date(isoDate + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`
}

/** True when any Monday–Sunday day of the ISO week falls in that calendar month. */
export function weekOverlapsCalendarMonth(weekKey: string, year: number, month: number): boolean {
  const range = weekDateRange(weekKey)
  if (!range) return false
  const target = monthKey(year, month)
  let cursor = range.start
  while (cursor <= range.end) {
    if (cursor.slice(0, 7) === target) return true
    cursor = addUtcDays(cursor, 1)
  }
  return false
}

/**
 * Weeks of one ISO year that overlap a calendar month, newest first.
 * A week stays with its own ISO year at year boundaries.
 */
export function weeksForReviewMonth(isoYear: number, month: number): string[] {
  const count = isoWeeksInYear(isoYear)
  const weeks: string[] = []
  for (let week = count; week >= 1; week -= 1) {
    const key = `${isoYear}-W${String(week).padStart(2, '0')}`
    if (weekOverlapsCalendarMonth(key, isoYear, month)) weeks.push(key)
  }
  return weeks
}

export function weekButtonLabel(weekKey: string): string {
  const parsed = parseWeekKey(weekKey)
  return parsed ? `W${parsed.week}` : weekKey
}

export function yearHasImportedWeeks(year: number, loadedWeekKeys: readonly string[]): boolean {
  const prefix = `${year}-W`
  return loadedWeekKeys.some((key) => key.startsWith(prefix))
}

/**
 * 2025 and 2026 always list calendar weeks.
 * 2027 stays empty until a 2027 week is in the working set.
 */
export function reviewWeekYearReady(year: number, loadedWeekKeys: readonly string[]): boolean {
  switch (year) {
    case 2025:
    case 2026:
      return true
    case 2027:
      return yearHasImportedWeeks(2027, loadedWeekKeys)
    default:
      return yearHasImportedWeeks(year, loadedWeekKeys)
  }
}

export function openingReviewWeekCursor(weekKey: string): ReviewWeekCursor {
  const parsed = parseWeekKey(weekKey)
  const range = weekDateRange(weekKey)
  if (!parsed || !range) return { year: 2026, month: 10 }
  const thursday = addUtcDays(range.start, 3)
  const month = Number(thursday.slice(5, 7))
  const safeMonth = (REVIEW_WEEK_MONTHS as readonly number[]).includes(month)
    ? (month as ReviewWeekMonth)
    : 10
  return { year: parsed.year, month: safeMonth }
}

export function isDuoCalendarWeek(weekKey: string): boolean {
  const parsed = parseWeekKey(weekKey)
  if (!parsed) return false
  if (!(REVIEW_WEEK_YEARS as readonly number[]).includes(parsed.year)) return false
  return parsed.week >= 1 && parsed.week <= isoWeeksInYear(parsed.year)
}

export function isDuoReviewWeek(weekKey: string, loadedWeekKeys: readonly string[]): boolean {
  const parsed = parseWeekKey(weekKey)
  if (!parsed) return false
  if (!(REVIEW_WEEK_YEARS as readonly number[]).includes(parsed.year)) {
    return loadedWeekKeys.includes(weekKey)
  }
  if (!reviewWeekYearReady(parsed.year, loadedWeekKeys)) return false
  return isDuoCalendarWeek(weekKey)
}
