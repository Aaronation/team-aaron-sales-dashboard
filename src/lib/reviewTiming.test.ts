import { describe, expect, it } from 'vitest'
import {
  filterByDateRange,
  filterIgnoringWeek,
  filterItems,
  filterMtdThroughWeek,
  monthlyTotals,
  repMonthAchievements,
  reviewWindow,
  samePeriodLastMonth,
  selectReviewLines,
} from './aggregates'
import { customerWorkingDayMom, modelRepStacks } from './chartSeries'
import { canonicalizeCustomers } from './partnerAliases'
import type { Filters, LineItem } from './types'
import {
  coweasySourceNote,
  yearFollowUpAccounts,
  yearIsInFile,
  yearMonthSeries,
  yearSalespersonRows,
  yearStretch,
  yearSummaryFor,
  yearTopCustomers,
  yearTotals,
} from './yearView'

const LINE_COUNT = 120_000
const REPS = ['Aaron Chang', 'Kelvin Lai', 'Kenny Ma', 'Yan', 'Davy', 'Jovy Lam', 'Exhibition'] as const
const CUSTOMERS = [
  'Vision',
  '駿業電腦用品公司 Vision computer',
  'Aeon',
  'Aeon Store (Hong Kong) Co. Limited 永旺 (香港) 百貨有限公司',
  'YOHO 友和',
  'YOHO友和',
  'CTM',
  'CTM Limited',
  'ADDL',
  'In-Town',
  'Harbour',
  'Something',
  'Something Limited',
]

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function dateFor(index: number): string {
  if (index < 96_000) {
    const day = (index % 365) + 1
    const month = Math.min(12, Math.floor((day - 1) / 30) + 1)
    const date = ((day - 1) % 30) + 1
    return `2025-${pad(month)}-${pad(Math.min(date, month === 2 ? 28 : 30))}`
  }
  const span = index - 96_000
  const day = (span % 291) + 1
  const month = Math.min(10, Math.floor((day - 1) / 29) + 1)
  const date = ((day - 1) % 29) + 1
  return `2026-${pad(month)}-${pad(Math.min(date, 28))}`
}

function fixture(count = LINE_COUNT): LineItem[] {
  const rows: LineItem[] = []
  for (let index = 0; index < count; index += 1) {
    const date = dateFor(index)
    rows.push({
      source: 'bench',
      invoice: `INV-${date}-${index % 4000}`,
      tradingPartner: index % 11 === 0 ? 'Harbour Retail' : null,
      customer: CUSTOMERS[index % CUSTOMERS.length],
      date,
      year: date.slice(0, 4),
      month: null,
      week: null,
      day: null,
      department: index % 17 === 0 ? 'Galaxy - KA' : 'Galaxy',
      salesperson: REPS[index % REPS.length],
      sku: `SKU-${index % 80}`,
      productModel: `MODEL-${index % 40}`,
      category: null,
      quantity: (index % 5) + 1,
      unitPrice: 100,
      totalAmount: ((index % 5) + 1) * 100,
      productName: index % 5 === 0 ? 'Cable' : null,
      customerCode: null,
    })
  }
  return rows
}

function time(run: () => void): number {
  run()
  const start = performance.now()
  run()
  return performance.now() - start
}

describe('review timing on 120k lines', () => {
  const raw = fixture()
  const lines = canonicalizeCustomers(raw)
  const filters: Filters = {
    weekKey: '2026-W42',
    salesperson: 'all',
    department: 'all',
    query: '',
  }

  it('selects the same lines as the separate filters', () => {
    const review = reviewWindow(filters.weekKey)
    if (!review) throw new Error('week')
    const prior = samePeriodLastMonth(review.range)
    const cases: Filters[] = [
      filters,
      { ...filters, salesperson: 'Aaron Chang' },
      { ...filters, department: 'Galaxy' },
      { ...filters, query: 'Vision' },
      { ...filters, query: 'Aeon Store', salesperson: 'Yan' },
      { ...filters, weekKey: 'all', query: 'Aaron' },
    ]
    for (const next of cases) {
      const window = next.weekKey === 'all' ? null : reviewWindow(next.weekKey)
      const slice = selectReviewLines(
        lines,
        next,
        prior.start,
        prior.end,
        window?.monthKey ?? null,
        window?.throughDate ?? null,
      )
      expect(slice.thisWeek).toEqual(filterItems(lines, next))
      expect(slice.priorPeriod).toEqual(filterByDateRange(lines, next, prior.start, prior.end))
      expect(slice.mtd).toEqual(
        window ? filterMtdThroughWeek(lines, next, next.weekKey, window.monthKey) : [],
      )
      expect(slice.monthScoped).toEqual(filterIgnoringWeek(lines, next))
      expect(slice.teamLines).toEqual(filterIgnoringWeek(lines, { ...next, salesperson: 'all' }))
    }
  })

  it('matches the separate year helpers', () => {
    const stretch = yearStretch('2026-10-18')
    for (const salesperson of ['all', 'Aaron Chang', 'Yan'] as const) {
      const scoped = salesperson === 'all' ? lines : lines.filter((row) => row.salesperson === salesperson)
      const summary = yearSummaryFor(scoped, stretch, salesperson)
      expect(summary.totals).toEqual(yearTotals(scoped, stretch))
      expect(summary.months).toEqual(yearMonthSeries(scoped, stretch))
      expect(summary.customers).toEqual(yearTopCustomers(scoped, stretch))
      expect(summary.reps).toEqual(yearSalespersonRows(lines, stretch, salesperson))
      expect(summary.followUp).toEqual(yearFollowUpAccounts(lines, stretch, salesperson))
    }
  })

  it('stays well under the uncached full-list timings', () => {
    const review = reviewWindow(filters.weekKey)
    if (!review) throw new Error('week')
    const prior = samePeriodLastMonth(review.range)
    const aaron: Filters = { ...filters, salesperson: 'Aaron Chang' }
    const search: Filters = { ...filters, query: 'Vision' }

    const weekChange = time(() => {
      const slice = selectReviewLines(
        lines,
        filters,
        prior.start,
        prior.end,
        review.monthKey,
        review.throughDate,
      )
      monthlyTotals(slice.monthScoped)
      customerWorkingDayMom(slice.monthScoped, review.monthKey, review.throughDate)
      modelRepStacks(slice.monthScoped, review.monthKey, review.throughDate)
      repMonthAchievements(slice.teamLines)
    })
    const repChange = time(() => {
      const slice = selectReviewLines(
        lines,
        aaron,
        prior.start,
        prior.end,
        review.monthKey,
        review.throughDate,
      )
      monthlyTotals(slice.monthScoped)
      customerWorkingDayMom(slice.monthScoped, review.monthKey, review.throughDate)
      modelRepStacks(slice.monthScoped, review.monthKey, review.throughDate)
      repMonthAchievements(slice.teamLines)
    })
    const query = time(() => {
      const slice = selectReviewLines(
        lines,
        search,
        prior.start,
        prior.end,
        review.monthKey,
        review.throughDate,
      )
      monthlyTotals(slice.monthScoped)
      customerWorkingDayMom(slice.monthScoped, review.monthKey, review.throughDate)
    })
    const yearChange = time(() => {
      yearSummaryFor(lines, yearStretch(review.throughDate), 'all')
    })
    const grain = time(() => {
      yearIsInFile(lines, 2025)
      coweasySourceNote(lines)
    })
    const clone = time(() => {
      structuredClone(lines)
    })

    // Before this pass, on the same 120k fixture: week change 1119 ms, salesperson
    // change 964 ms, search 776 ms, year block 669 ms, grain scans 431 ms.
    expect(weekChange).toBeLessThan(400)
    expect(repChange).toBeLessThan(400)
    expect(query).toBeLessThan(500)
    expect(yearChange).toBeLessThan(250)
    expect(grain).toBeLessThan(80)
    expect(clone).toBeLessThan(2_000)
    expect(lines.length).toBeGreaterThan(100_000)
  })
})
