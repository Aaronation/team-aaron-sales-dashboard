import { describe, expect, it } from 'vitest'
import {
  defaultReviewMonth,
  filterItems,
  filterMtdThroughWeek,
  formatMonthLabel,
  formatMonthShort,
  formatMonthSwitchLabel,
  monthSwitchLabels,
  hongKongToday,
  resolveReviewMonth,
  reviewMonthPinForWeek,
  reviewWindow,
  straddlingWeekMonths,
  sumRevenue,
} from './aggregates'
import { followUpAccounts } from './chartSeries'
import type { Filters, LineItem } from './types'

const filters = (weekKey: string): Filters => ({
  weekKey,
  salesperson: 'all',
  department: 'all',
  query: '',
})

function line(date: string, totalAmount: number, extra: Partial<LineItem> = {}): LineItem {
  return {
    source: 'test',
    invoice: extra.invoice ?? `INV-${date}`,
    tradingPartner: null,
    customer: extra.customer ?? 'Harbour',
    date,
    year: date.slice(0, 4),
    month: date.slice(5, 7),
    week: null,
    day: null,
    department: 'Galaxy',
    salesperson: extra.salesperson ?? 'Aaron Chang',
    sku: 'SKU',
    productModel: 'Model',
    category: null,
    quantity: 1,
    unitPrice: totalAmount,
    totalAmount,
    productName: null,
    customerCode: null,
    ...extra,
  }
}

function opened(weekKey: string, todayIso: string, pinMonth?: string) {
  const pin = pinMonth ? { weekKey, monthKey: pinMonth } : null
  const monthKey = resolveReviewMonth(weekKey, todayIso, pin)
  return reviewWindow(weekKey, monthKey ?? undefined)
}

describe('month switch visibility', () => {
  it('shows the two short month names only when the week spans two months', () => {
    expect(straddlingWeekMonths('2026-W49')).toEqual(['2026-11', '2026-12'])
    expect(straddlingWeekMonths('2026-W44')).toEqual(['2026-10', '2026-11'])
    expect(monthSwitchLabels('2026-W49')).toEqual(['Nov', 'Dec'])
    expect(monthSwitchLabels('2026-W44')).toEqual(['Oct', 'Nov'])
    expect(monthSwitchLabels('2026-W42')).toBeNull()
    expect(monthSwitchLabels('all')).toBeNull()
    for (const monthKey of straddlingWeekMonths('2026-W49') ?? []) {
      expect(formatMonthLabel(monthKey).startsWith(`${formatMonthShort(monthKey)} `)).toBe(true)
    }
  })

  it('adds the year when the week crosses into January', () => {
    expect(straddlingWeekMonths('2026-W53')).toEqual(['2026-12', '2027-01'])
    expect(monthSwitchLabels('2026-W53')).toEqual(['Dec \u201926', 'Jan \u201927'])
    expect(formatMonthSwitchLabel('2026-12', false)).toBe('Dec')
    expect(formatMonthSwitchLabel('2027-01', true)).toBe('Jan \u201927')
  })

  it('hides the switch on a mid-month week, on all weeks, and on a bad key', () => {
    expect(straddlingWeekMonths('2026-W42')).toBeNull()
    expect(straddlingWeekMonths('all')).toBeNull()
    expect(straddlingWeekMonths('2026-W9')).toBeNull()
    expect(straddlingWeekMonths('nope')).toBeNull()
  })
})

describe('default review month', () => {
  it('uses the month of today when today falls inside W49', () => {
    expect(opened('2026-W49', '2026-11-30')).toMatchObject({
      range: { start: '2026-11-30', end: '2026-12-06' },
      monthKey: '2026-11',
      throughDate: '2026-11-30',
    })
    expect(opened('2026-W49', '2026-12-01')).toMatchObject({
      monthKey: '2026-12',
      throughDate: '2026-12-06',
    })
    expect(opened('2026-W49', '2026-12-06')).toMatchObject({
      monthKey: '2026-12',
      throughDate: '2026-12-06',
    })
    expect(opened('2026-W49', '2026-12-03')?.monthKey).toBe('2026-12')
  })

  it('keeps the Thursday month when today is outside W49', () => {
    expect(opened('2026-W49', '2026-11-29')).toMatchObject({
      monthKey: '2026-12',
      throughDate: '2026-12-06',
    })
    expect(opened('2026-W49', '2026-12-07')).toMatchObject({
      monthKey: '2026-12',
      throughDate: '2026-12-06',
    })
    expect(reviewWindow('2026-W49')).toMatchObject({
      monthKey: '2026-12',
      throughDate: '2026-12-06',
    })
  })

  it('keeps W44 in October unless today is inside that week and in November', () => {
    expect(opened('2026-W44', '2026-11-30')).toMatchObject({
      range: { start: '2026-10-26', end: '2026-11-01' },
      monthKey: '2026-10',
      throughDate: '2026-10-31',
    })
    expect(opened('2026-W44', '2026-10-26')).toMatchObject({
      monthKey: '2026-10',
      throughDate: '2026-10-31',
    })
    expect(opened('2026-W44', '2026-10-31')).toMatchObject({
      monthKey: '2026-10',
      throughDate: '2026-10-31',
    })
    expect(opened('2026-W44', '2026-11-01')).toMatchObject({
      monthKey: '2026-11',
      throughDate: '2026-11-01',
    })
    expect(reviewWindow('2026-W44', '2026-11')).toMatchObject({
      monthKey: '2026-11',
      throughDate: '2026-11-01',
    })
  })

  it('uses the Thursday month for a normal week, with or without today inside it', () => {
    expect(straddlingWeekMonths('2026-W42')).toBeNull()
    expect(defaultReviewMonth('2026-W42', '2026-10-15')).toBe('2026-10')
    expect(defaultReviewMonth('2026-W42', '2026-11-30')).toBe('2026-10')
    expect(opened('2026-W42', '2026-10-15')).toMatchObject({
      monthKey: '2026-10',
      throughDate: '2026-10-18',
    })
    expect(reviewWindow('2026-W42')).toMatchObject({
      monthKey: '2026-10',
      throughDate: '2026-10-18',
    })
    expect(defaultReviewMonth('all', '2026-11-30')).toBeNull()
    expect(resolveReviewMonth('all', '2026-11-30', null)).toBeNull()
  })
})

describe('review month pin', () => {
  it('sticks for the selected week and clears when the week changes', () => {
    const pin = { weekKey: '2026-W49', monthKey: '2026-11' }
    expect(reviewMonthPinForWeek(pin, '2026-W49')).toEqual(pin)
    expect(reviewMonthPinForWeek(pin, '2026-W44')).toBeNull()
    expect(reviewMonthPinForWeek(pin, '2026-W42')).toBeNull()
    expect(reviewMonthPinForWeek({ weekKey: '2026-W49', monthKey: '2026-01' }, '2026-W49')).toBeNull()
    expect(opened('2026-W49', '2026-12-03', '2026-11')).toMatchObject({
      monthKey: '2026-11',
      throughDate: '2026-11-30',
    })
    expect(resolveReviewMonth('2026-W49', '2026-12-03', null)).toBe('2026-12')
  })
})

describe('throughDate clamp', () => {
  const rows = [
    line('2026-10-27', 3000, { invoice: 'oct-27' }),
    line('2026-11-01', 4000, { invoice: 'nov-01' }),
    line('2026-11-30', 1000, { invoice: 'nov-30' }),
    line('2026-12-01', 2000, { invoice: 'dec-01' }),
  ]

  it('keeps the full ISO week on the week filter', () => {
    expect(filterItems(rows, filters('2026-W49')).map((row) => row.invoice)).toEqual(['nov-30', 'dec-01'])
    expect(filterItems(rows, filters('2026-W44')).map((row) => row.invoice)).toEqual(['oct-27', 'nov-01'])
  })

  it('clamps MTD to the chosen month for W49 and W44', () => {
    const november = filterMtdThroughWeek(rows, filters('2026-W49'), '2026-W49', '2026-11')
    expect(november.map((row) => row.invoice)).toEqual(['nov-01', 'nov-30'])
    expect(sumRevenue(november)).toBe(5000)

    const december = filterMtdThroughWeek(rows, filters('2026-W49'), '2026-W49', '2026-12')
    expect(december.map((row) => row.invoice)).toEqual(['dec-01'])
    expect(reviewWindow('2026-W49', '2026-12')?.throughDate).toBe('2026-12-06')

    const october = filterMtdThroughWeek(rows, filters('2026-W44'), '2026-W44', '2026-10')
    expect(october.map((row) => row.invoice)).toEqual(['oct-27'])
    expect(reviewWindow('2026-W44', '2026-10')?.throughDate).toBe('2026-10-31')

    const earlyNovember = filterMtdThroughWeek(rows, filters('2026-W44'), '2026-W44', '2026-11')
    expect(earlyNovember.map((row) => row.invoice)).toEqual(['nov-01'])
    expect(reviewWindow('2026-W44', '2026-11')?.throughDate).toBe('2026-11-01')
  })

  it('sends Follow up to the chosen month against the previous calendar month', () => {
    const items = [
      line('2026-10-15', 80, { invoice: 'oct', customer: 'Vision' }),
      line('2026-11-30', 10, { invoice: 'nov', customer: 'Harbour' }),
      line('2026-12-02', 20, { invoice: 'dec', customer: 'Vision' }),
    ]
    const november = reviewWindow('2026-W49', '2026-11')!
    const december = reviewWindow('2026-W49', '2026-12')!
    expect(
      followUpAccounts(items, november.monthKey, november.throughDate, 'Aaron Chang')?.map(
        (account) => account.name,
      ),
    ).toEqual(['Vision'])
    expect(
      followUpAccounts(items, december.monthKey, december.throughDate, 'Aaron Chang')?.map(
        (account) => account.name,
      ),
    ).toEqual(['Harbour'])
  })
})

describe('hongKongToday', () => {
  it('uses the Asia/Hong_Kong calendar date across midnight', () => {
    expect(hongKongToday(new Date('2026-11-30T15:30:00Z'))).toBe('2026-11-30')
    expect(hongKongToday(new Date('2026-11-30T16:30:00Z'))).toBe('2026-12-01')
  })
})
