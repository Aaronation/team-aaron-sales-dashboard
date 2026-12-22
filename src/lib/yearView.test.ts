/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CustomerYearField } from '../components/CustomerYearField'
import { YearReview } from '../components/YearReview'
import {
  currentSalespeople,
  formatCompactMoney,
  isoWeekKey,
  reviewWindow,
  sameSalesperson,
} from './aggregates'
import { reconcileFilters } from './filters'
import type { LineItem, SalesPayload } from './types'
import {
  COWEASY_NOTE_EARLY_ONLY,
  COWEASY_NOTE_MISSING,
  COWEASY_NOTE_PRIOR_ONLY,
  COWEASY_NOTE_READY,
  coweasySourceNote,
  formatPriorYearMoney,
  formatYearDelta,
  initialReviewGrain,
  reviewGrainLabel,
  customerMatchesQuery,
  yearAxisTicks,
  yearCustomerLines,
  yearCustomerOptions,
  yearIsInFile,
  yearSummaryFor,
  yearFollowUpAccounts,
  yearMonthSeries,
  yearSalespersonRows,
  yearStretch,
  yearToDateInvoiceCount,
  yearTopCustomers,
  yearTotals,
  type ReviewGrain,
} from './yearView'

function line(date: string, totalAmount: number, extra: Partial<LineItem> = {}): LineItem {
  return {
    source: 'test',
    invoice: extra.invoice ?? `INV-${date}-${extra.customer ?? 'Harbour'}-${extra.salesperson ?? 'Aaron'}`,
    tradingPartner: null,
    customer: extra.customer ?? 'Harbour',
    date,
    year: date.slice(0, 4),
    month: date.slice(5, 7),
    week: null,
    day: null,
    department: extra.department ?? 'Galaxy',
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

describe('year to date invoice count', () => {
  it('counts this year’s invoices through the cutoff and skips last year', () => {
    const stretch = yearStretch('2026-10-18')
    const items = [
      line('2026-02-02', 10, { invoice: 'A' }),
      line('2026-02-03', 10, { invoice: 'A' }),
      line('2026-10-18', 10, { invoice: 'B' }),
      line('2026-10-19', 10, { invoice: 'C' }),
      line('2025-04-04', 10, { invoice: 'D' }),
      line('2026-03-03', 10, { invoice: '' }),
    ]
    expect(yearToDateInvoiceCount(items, stretch)).toBe(2)
  })
})

describe('year cutoff and same stretch', () => {
  it('follows the month switch on a week that spans November and December', () => {
    const november = reviewWindow('2026-W49', '2026-11')
    const december = reviewWindow('2026-W49', '2026-12')
    expect(november?.throughDate).toBe('2026-11-30')
    expect(december?.throughDate).toBe('2026-12-06')

    const nov = yearStretch(november!.throughDate)
    const dec = yearStretch(december!.throughDate)
    expect(nov).toMatchObject({
      thisYear: 2026,
      priorYear: 2025,
      thisStart: '2026-01-01',
      thisEnd: '2026-11-30',
      priorStart: '2025-01-01',
      priorEnd: '2025-11-30',
    })
    expect(dec.thisEnd).toBe('2026-12-06')
    expect(dec.priorEnd).toBe('2025-12-06')
    expect(yearMonthSeries([], nov).map((point) => point.label)).toEqual([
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
    ])
    expect(yearMonthSeries([], dec)).toHaveLength(12)
  })

  it('clamps 29 February back onto 28 February', () => {
    expect(yearStretch('2024-02-29').priorEnd).toBe('2023-02-28')
  })

  it('uses the cutoff year when the selected month is January of the next year', () => {
    const january = reviewWindow('2026-W53', '2027-01')
    expect(january?.throughDate).toBe('2027-01-03')
    const stretch = yearStretch(january!.throughDate)
    expect(stretch.thisYear).toBe(2027)
    expect(stretch.priorEnd).toBe('2026-01-03')
    expect(yearMonthSeries([], stretch).map((point) => point.label)).toEqual(['Jan'])
  })

  it('sums the same stretch and leaves later days out of the partial month', () => {
    const stretch = yearStretch('2026-12-06')
    const items = [
      line('2026-01-15', 100, { invoice: 'a' }),
      line('2026-12-06', 40, { invoice: 'b' }),
      line('2026-12-07', 999, { invoice: 'c' }),
      line('2025-12-06', 25, { invoice: 'd' }),
      line('2025-12-07', 888, { invoice: 'e' }),
      line('2025-03-01', 10, { invoice: 'f' }),
      line('2024-12-06', 7, { invoice: 'g' }),
    ]
    const totals = yearTotals(items, stretch)
    expect(totals).toMatchObject({ current: 140, prior: 35, delta: 105 })
    expect(totals.deltaPct).toBeCloseTo(105 / 35)
    const months = yearMonthSeries(items, stretch)
    expect(months).toHaveLength(12)
    expect(months[0]).toMatchObject({ label: 'Jan', current: 100, prior: 0 })
    expect(months[2]).toMatchObject({ label: 'Mar', current: 0, prior: 10 })
    expect(months[11]).toMatchObject({ label: 'Dec', current: 40, prior: 25 })
    expect(months.reduce((sum, month) => sum + month.current, 0)).toBe(totals.current)
    expect(months.reduce((sum, month) => sum + month.prior, 0)).toBe(totals.prior)
  })

  it('shows an honest zero series when last year is missing', () => {
    const stretch = yearStretch('2026-10-18')
    const totals = yearTotals([line('2026-08-03', 80)], stretch)
    expect(totals).toMatchObject({ current: 80, prior: 0, delta: 80, deltaPct: null })
    expect(yearMonthSeries([line('2026-08-03', 80)], stretch).map((point) => point.prior)).toEqual(
      Array.from({ length: 10 }, () => 0),
    )
  })
})

describe('year top customers', () => {
  const stretch = yearStretch('2026-11-30')

  it('keeps last year as a second figure and drops accounts with nothing this year', () => {
    const rows = yearTopCustomers(
      [
        line('2026-02-01', 50, { customer: 'Harbour', invoice: 'h1' }),
        line('2025-02-01', 20, { customer: 'Harbour', invoice: 'h0' }),
        line('2025-05-01', 500, { customer: 'Quiet Last Year', invoice: 'q' }),
        line('2026-06-01', 10, { customer: 'Small', invoice: 's' }),
      ],
      stretch,
    )
    expect(rows).toEqual([
      { name: 'Harbour', current: 50, prior: 20 },
      { name: 'Small', current: 10, prior: 0 },
    ])
  })

  it('groups whitespace and the CTM alias, and drops excluded customers', () => {
    const rows = yearTopCustomers(
      [
        line('2026-02-01', 30, { customer: 'YOHO友和', invoice: 'y1' }),
        line('2026-03-01', 20, { customer: 'YOHO 友和', invoice: 'y2' }),
        line('2025-02-01', 5, { customer: 'yoho友和', invoice: 'y0' }),
        line('2026-04-01', 40, { customer: 'CTM Limited', invoice: 'c1' }),
        line('2025-04-01', 15, { customer: '澳門電訊股份有限公司', invoice: 'c0' }),
        line('2026-05-01', 90, { customer: '星馳通訊器材有限公司', invoice: 'x' }),
        line('2026-05-02', 8, { customer: '星馳數碼', invoice: 'ok' }),
      ],
      stretch,
    )
    expect(rows.map((row) => row.name)).toEqual(['YOHO 友和', 'CTM', '星馳數碼'])
    expect(rows.find((row) => row.name === 'YOHO 友和')).toEqual({ name: 'YOHO 友和', current: 50, prior: 5 })
    expect(rows.find((row) => row.name === 'CTM')).toEqual({ name: 'CTM', current: 40, prior: 15 })
  })

  it('caps the list at ten customers with sell-out this year', () => {
    const items = Array.from({ length: 12 }, (_, index) =>
      line('2026-01-02', 100 - index, { customer: `Account ${index}`, invoice: `n-${index}` }),
    )
    const rows = yearTopCustomers(items, stretch)
    expect(rows).toHaveLength(10)
    expect(rows[0]?.name).toBe('Account 0')
    expect(rows.some((row) => row.name === 'Account 11')).toBe(false)
  })
})

describe('year follow up', () => {
  const stretch = yearStretch('2026-11-30')

  it('is hidden on all reps', () => {
    expect(yearFollowUpAccounts([line('2025-03-01', 40)], stretch, 'all')).toBeNull()
  })

  it('lists customers still behind last year’s same stretch, including ones who bought this year', () => {
    const items = [
      line('2025-03-01', 80, { customer: 'Early', invoice: 'e' }),
      line('2025-12-20', 40, { customer: 'December Only', invoice: 'd' }),
      line('2026-11-01', 10, { customer: 'Still Buying', invoice: 's1' }),
      line('2025-06-01', 200, { customer: 'Still Buying', invoice: 's0' }),
      line('2025-01-04', 15, { customer: 'YOHO友和', invoice: 'y1', salesperson: 'Aaron Chang' }),
      line('2025-08-01', 5, { customer: 'YOHO 友和', invoice: 'y2', salesperson: 'Aaron Chang' }),
      line('2025-04-01', 70, { customer: '星馳通訊', invoice: 'x' }),
      line('2025-04-02', 9, { customer: 'Kelvin Account', invoice: 'k', salesperson: 'Kelvin Lai' }),
      line('2026-12-15', 500, { customer: 'After Cutoff', invoice: 'late' }),
      line('2025-02-01', 12, { customer: 'After Cutoff', invoice: 'late0' }),
    ]
    const aaron = yearFollowUpAccounts(items, stretch, 'Aaron Chang')
    expect(aaron).toEqual([
      { name: 'Still Buying', current: 10, windowAmount: 200, gap: 190 },
      { name: 'Early', current: 0, windowAmount: 80, gap: 80 },
      { name: 'YOHO 友和', current: 0, windowAmount: 20, gap: 20 },
      { name: 'After Cutoff', current: 0, windowAmount: 12, gap: 12 },
    ])
    expect(aaron?.some((account) => account.name.includes('星馳'))).toBe(false)
    expect(yearFollowUpAccounts(items, stretch, 'Kelvin Lai')).toEqual([
      { name: 'Kelvin Account', current: 0, windowAmount: 9, gap: 9 },
    ])
  })

  it('shows the gap, this year, and last year, and hides the list while a customer is selected', () => {
    const account = { name: 'Behind Shop', current: 10_000, windowAmount: 40_000, gap: 30_000 }
    const shared = {
      stretch,
      totals: { current: 10_000, prior: 40_000, delta: -30_000, deltaPct: -0.75 },
      months: [],
      customers: [],
      reps: [],
      salesperson: 'Kenny Ma',
      priorYearInFile: true,
      sourceNote: '',
      onSelectCustomer: () => undefined,
    }
    const html = renderToStaticMarkup(
      createElement(YearReview, { ...shared, followUp: [account], customer: null }),
    )
    expect(html).toContain('Top 10 still behind last year’s same period, largest gap first.')
    const follow = html.slice(html.indexOf('Follow up'))
    expect(follow.indexOf('Behind')).toBeLessThan(follow.indexOf('2026'))
    expect(follow.indexOf('2026')).toBeLessThan(follow.indexOf('2025'))
    const row = html.slice(html.indexOf('Behind Shop'))
    expect(row.indexOf('$30k')).toBeGreaterThan(-1)
    expect(row.indexOf('$30k')).toBeLessThan(row.indexOf('$10k'))
    expect(row.indexOf('$10k')).toBeLessThan(row.indexOf('$40k'))
    const hidden = renderToStaticMarkup(
      createElement(YearReview, { ...shared, followUp: [account], customer: 'Vision' }),
    )
    expect(hidden).not.toContain('Follow up')
    const css = readFileSync('src/App.css', 'utf8')
    expect(css).toMatch(
      /\.year-panel--follow \.compare-head,\s*\.year-panel--follow \.compare-row\s*\{[^}]*repeat\(3, minmax\(8ch, max-content\)\)/,
    )
  })
})

describe('former salesperson rollup', () => {
  const stretch = yearStretch('2026-11-30')
  const items = [
    line('2026-08-01', 100, { salesperson: 'Aaron Chang', invoice: 'a1' }),
    line('2025-08-01', 40, { salesperson: 'Aaron Chang', invoice: 'a0' }),
    line('2026-08-02', 50, { salesperson: 'Kelvin Lai', invoice: 'k1' }),
    line('2026-09-01', 10, { salesperson: 'Riley Cho', invoice: 'r1' }),
    line('2025-03-01', 70, { salesperson: 'Pat Lee', invoice: 'p0' }),
    line('2025-02-01', 5, { salesperson: null, invoice: 'u0' }),
    line('2025-01-01', 999, { salesperson: 'Kenny Ma', customer: '星馳通訊器材', invoice: 'drop' }),
  ]

  it('keeps departed sales in the all total and one quieter row', () => {
    expect(yearTotals(items, stretch)).toMatchObject({ current: 160, prior: 115 })
    const rows = yearSalespersonRows(items, stretch, 'all')
    expect(rows.map((row) => row.name)).toEqual(['Aaron', 'Kelvin', 'Former salesperson'])
    expect(rows.find((row) => row.id === 'former')).toEqual({
      id: 'former',
      name: 'Former salesperson',
      current: 10,
      prior: 75,
      former: true,
    })
    expect(rows.some((row) => row.name === 'Riley' || row.name === 'Pat')).toBe(false)
  })

  it('shows one selected rep and leaves the former names off the filter', () => {
    expect(yearSalespersonRows(items, stretch, 'Aaron Chang')).toEqual([
      { id: 'Aaron Chang', name: 'Aaron', current: 100, prior: 40, former: false },
    ])
    expect(currentSalespeople(items)).toEqual(['Aaron Chang', 'Kelvin Lai', 'Kenny Ma'])
    const weekKey = isoWeekKey('2026-08-01')
    expect(
      reconcileFilters(
        { weekKey, salesperson: 'Riley Cho', department: 'all', query: '' },
        items,
      ).salesperson,
    ).toBe('all')
    expect(
      reconcileFilters(
        { weekKey, salesperson: 'Aaron Chang', department: 'all', query: '' },
        items,
      ).salesperson,
    ).toBe('Aaron Chang')
  })
})

describe('missing prior year', () => {
  it('uses an em dash when that year is not in the file, and $0k for a real zero', () => {
    const onlyThisYear = [line('2026-08-01', 100, { invoice: 'now' })]
    expect(yearIsInFile(onlyThisYear, 2025)).toBe(false)
    expect(formatPriorYearMoney(0, false)).toBe('—')
    expect(formatPriorYearMoney(80, false)).toBe('—')

    const loaded = [
      line('2026-08-01', 100, { customer: 'Harbour', invoice: 'now' }),
      line('2025-03-01', 40_000, { customer: 'Other', invoice: 'then' }),
    ]
    expect(yearIsInFile(loaded, 2025)).toBe(true)
    expect(formatPriorYearMoney(0, true)).toBe('$0k')
    expect(formatPriorYearMoney(40_000, true)).toBe('$40k')
    const harbour = yearTopCustomers(loaded, yearStretch('2026-11-30')).find((row) => row.name === 'Harbour')
    expect(harbour).toEqual({ name: 'Harbour', current: 100, prior: 0 })
    expect(formatPriorYearMoney(harbour?.prior ?? 0, yearIsInFile(loaded, 2025))).toBe('$0k')
  })

  it('does not treat an excluded 2025 customer as the year being loaded', () => {
    const excludedOnly = [line('2025-04-01', 90, { customer: '星馳通訊', invoice: 'x' })]
    expect(yearIsInFile(excludedOnly, 2025)).toBe(false)
    expect(formatPriorYearMoney(0, yearIsInFile(excludedOnly, 2025))).toBe('—')
  })

  it('names each Coweasy stretch when only one of them is in the file', () => {
    const seedLike = [line('2026-08-03', 80, { invoice: 'aug' }), line('2026-10-12', 20, { invoice: 'oct' })]
    expect(coweasySourceNote(seedLike)).toBe(COWEASY_NOTE_MISSING)
    expect(coweasySourceNote(seedLike)).toBe('2025 and January–April 2026 figures are not in the app yet.')

    const onlyLastYear = [line('2025-06-01', 10, { invoice: 'y' }), line('2026-08-01', 10, { invoice: 'aug' })]
    expect(coweasySourceNote(onlyLastYear)).toBe(COWEASY_NOTE_PRIOR_ONLY)
    expect(coweasySourceNote(onlyLastYear)).toBe(
      'January–April 2026 figures are not in the app yet. 2025 figures are from Coweasy.',
    )

    const onlyEarly = [line('2026-02-01', 10, { invoice: 'early' })]
    expect(coweasySourceNote(onlyEarly)).toBe(COWEASY_NOTE_EARLY_ONLY)
    expect(coweasySourceNote(onlyEarly)).toBe(
      '2025 figures are not in the app yet. January–April 2026 figures are from Coweasy.',
    )

    const both = [
      line('2025-06-01', 10, { invoice: 'y' }),
      line('2026-03-15', 10, { invoice: 'early' }),
    ]
    expect(coweasySourceNote(both)).toBe(COWEASY_NOTE_READY)
    expect(coweasySourceNote(both)).toBe('2025 and January–April 2026 figures are from Coweasy.')
  })

  it('reads the seed as a missing prior year', () => {
    const payload = JSON.parse(readFileSync('public/data/sales-line-items.json', 'utf8')) as SalesPayload
    expect(yearIsInFile(payload.lineItems, 2025)).toBe(false)
    expect(coweasySourceNote(payload.lineItems)).toBe(COWEASY_NOTE_MISSING)
    const stretch = yearStretch(reviewWindow('2026-W42')!.throughDate)
    const totals = yearTotals(payload.lineItems, stretch)
    expect(formatPriorYearMoney(totals.prior, false)).toBe('—')
    const customers = yearTopCustomers(payload.lineItems, stretch, 3)
    expect(customers.every((row) => formatPriorYearMoney(row.prior, false) === '—')).toBe(true)
  })
})

describe('compact year columns', () => {
  it('keeps compact year amounts in thousands and a leading plus on a gain', () => {
    expect(formatCompactMoney(1_499_999)).toBe('$1,500k')
    expect(formatCompactMoney(1_500_000)).toBe('$1,500k')
    expect(formatCompactMoney(18_600_000)).toBe('$18,600k')
    expect(formatCompactMoney(16_100_000)).toBe('$16,100k')
    expect(formatYearDelta(2_500_000)).toBe('+$2,500k')
    expect(formatYearDelta(-320_400)).toBe('-$320k')
    expect(formatYearDelta(0)).toBe('$0k')
    expect(formatYearDelta(Number.NaN)).toBe('—')
  })

  it('spaces the chart ticks so a label is not rounded onto its neighbor', () => {
    expect(yearAxisTicks(0)).toEqual([0])
    expect(yearAxisTicks(2_600_000)).toEqual([0, 1_500_000, 3_000_000])
    expect(yearAxisTicks(2_600_000).slice(1).map((tick) => formatCompactMoney(tick))).toEqual(['$1,500k', '$3,000k'])
    expect(yearAxisTicks(800_000)).toEqual([0, 500_000, 1_000_000])
    expect(yearAxisTicks(Number.NaN)).toEqual([0])
  })
})

describe('year customer compare', () => {
  const stretch = yearStretch('2026-10-18')

  it('groups the wGAL Vision name into one customer the search can find', () => {
    const items = [
      line('2026-02-02', 400, { customer: 'Vision', invoice: 'short', salesperson: 'Aaron Chang' }),
      line('2026-03-03', 250, {
        customer: '駿業電腦用品公司 Vision computer',
        invoice: 'long',
        salesperson: 'Kelvin Lai',
      }),
      line('2025-02-02', 100, { customer: 'Vision', invoice: 'last', salesperson: 'Aaron Chang' }),
      line('2026-04-04', 80, { customer: 'New Vision Technology Ltd', invoice: 'other' }),
    ]
    const options = yearCustomerOptions(items, stretch)
    expect(options.map((row) => row.name)).toEqual(['Vision', 'New Vision Technology Ltd'])
    expect(options[0]).toMatchObject({ current: 650, prior: 100 })
    expect(yearCustomerOptions(items, stretch).filter((row) => customerMatchesQuery('vis', row.name)).map((row) => row.name)).toEqual([
      'Vision',
      'New Vision Technology Ltd',
    ])
    expect(customerMatchesQuery('駿業電腦用品公司 Vision computer', 'Vision')).toBe(true)
    const vision = yearCustomerLines(items, 'Vision')
    expect(yearTotals(vision, stretch)).toMatchObject({ current: 650, prior: 100 })
    const aaron = yearCustomerLines(
      items.filter((row) => row.salesperson === 'Aaron Chang'),
      'Vision',
    )
    expect(yearTotals(aaron, stretch)).toMatchObject({ current: 400, prior: 100 })
    expect(yearMonthSeries(aaron, stretch).find((month) => month.monthKey === '2026-02')?.current).toBe(400)
  })

  it('uses an em dash when 2025 is absent and $0k when that year is loaded but the customer is zero', () => {
    const onlyThisYear = [line('2026-05-05', 40, { customer: 'Aeon', invoice: 'now' })]
    expect(yearIsInFile(onlyThisYear, 2025)).toBe(false)
    expect(yearTotals(yearCustomerLines(onlyThisYear, 'Aeon'), stretch).prior).toBe(0)
    expect(formatPriorYearMoney(0, false)).toBe('—')
    const both = [
      ...onlyThisYear,
      line('2025-01-01', 10, { customer: 'Harbour', invoice: 'other-year' }),
    ]
    expect(yearIsInFile(both, 2025)).toBe(true)
    expect(yearTotals(yearCustomerLines(both, 'Aeon'), stretch).prior).toBe(0)
    expect(formatPriorYearMoney(0, true)).toBe('$0k')
  })

  it('keeps a rep’s 2025 on Top customers when Coweasy stored the short roster name', () => {
    const stretch = yearStretch('2026-10-18')
    const items = [
      line('2026-04-04', 500, { customer: 'Vision', salesperson: 'Aaron Chang', invoice: 'now' }),
      line('2025-04-04', 320, {
        customer: '駿業電腦用品公司 Vision computer',
        salesperson: 'Aaron',
        invoice: 'then-long',
      }),
      line('2025-04-04', 900, { customer: 'Vision', salesperson: 'Yan', invoice: 'yan' }),
      line('2026-05-05', 40, { customer: 'Harbour', salesperson: 'Kelvin Lai', invoice: 'k-now' }),
      line('2025-05-05', 70, { customer: 'Harbour', salesperson: 'Kelvin', invoice: 'k-then' }),
    ]
    const aaron = items.filter((row) => sameSalesperson(row.salesperson, 'Aaron Chang'))
    const top = yearSummaryFor(aaron, stretch, 'Aaron Chang').customers.find((row) => row.name === 'Vision')
    expect(top).toMatchObject({ current: 500, prior: 320 })
    const kelvin = items.filter((row) => sameSalesperson(row.salesperson, 'Kelvin Lai'))
    const harbour = yearSummaryFor(kelvin, stretch, 'Kelvin Lai').customers.find((row) => row.name === 'Harbour')
    expect(harbour).toMatchObject({ current: 40, prior: 70 })
    const everyone = yearCustomerLines(items, 'Vision')
    expect(yearTotals(everyone, stretch)).toMatchObject({ current: 500, prior: 1220 })
    expect(yearMonthSeries(everyone, stretch).find((month) => month.label === 'Apr')).toMatchObject({
      current: 500,
      prior: 1220,
    })
    const all = yearSummaryFor(items, stretch, 'all')
    expect(all.reps.find((row) => row.id === 'Kelvin Lai')).toMatchObject({ current: 40, prior: 70 })
    expect(all.customers.find((row) => row.name === 'Harbour')).toMatchObject({ current: 40, prior: 70 })
  })

  it('lists the top 10 customers still behind last year’s same stretch', () => {
    const stretch = yearStretch('2026-06-30')
    const items = Array.from({ length: 21 }, (_, index) => [
      line('2026-02-01', index, { customer: `Shop ${index}`, salesperson: 'Kenny Ma', invoice: `n-${index}` }),
      line('2025-02-01', 1000 - index, { customer: `Shop ${index}`, salesperson: 'Kenny', invoice: `p-${index}` }),
    ]).flat()
    const rows = yearFollowUpAccounts(items, stretch, 'Kenny Ma')
    expect(rows).toHaveLength(10)
    expect(rows?.[0]).toMatchObject({ name: 'Shop 0', current: 0, windowAmount: 1000, gap: 1000 })
    expect(rows?.[9]?.name).toBe('Shop 9')
    expect(rows?.some((row) => row.name === 'Shop 10')).toBe(false)
    expect(rows?.every((row) => row.current < row.windowAmount)).toBe(true)
  })

  it('uses the amber filled border only when a customer is selected', () => {
    const filled = renderToStaticMarkup(
      createElement(CustomerYearField, {
        options: [],
        value: 'Vision',
        onSelect: () => undefined,
        onClear: () => undefined,
      }),
    )
    expect(filled).toContain('customer-year__control is-filled')
    const idle = renderToStaticMarkup(
      createElement(CustomerYearField, {
        options: [],
        value: null,
        onSelect: () => undefined,
        onClear: () => undefined,
      }),
    )
    expect(idle).toContain('customer-year__control')
    expect(idle).not.toContain('is-filled')
    const css = readFileSync('src/App.css', 'utf8')
    expect(css).toMatch(/\.customer-year__control\.is-filled\s*\{[^}]*border-color:\s*var\(--amber\)/)
    expect(css).toMatch(/\.customer-year__control\.is-filled\s*\{[^}]*box-shadow:[^;]*var\(--amber-wash\)/)
  })
})

describe('review grain', () => {
  it('defaults to week and does not grow the saved filter shape', () => {
    expect(initialReviewGrain()).toBe('week')
    const labels = (['week', 'month', 'year'] as const).map((grain) => reviewGrainLabel(grain))
    expect(labels).toEqual(['Week', 'Month', 'Year'])
    const unseen: ReviewGrain = 'week'
    expect(reviewGrainLabel(unseen)).toBe('Week')
  })

  it('reads the seeded October cutoff as this year against an empty last year', () => {
    const payload = JSON.parse(readFileSync('public/data/sales-line-items.json', 'utf8')) as SalesPayload
    const window = reviewWindow('2026-W42')
    expect(window?.throughDate).toBe('2026-10-18')
    const stretch = yearStretch(window!.throughDate)
    const totals = yearTotals(payload.lineItems, stretch)
    const months = yearMonthSeries(payload.lineItems, stretch)
    expect(months.map((point) => point.label)).toEqual([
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
    ])
    expect(totals.prior).toBe(0)
    expect(totals.current).toBeGreaterThan(0)
    expect(months.reduce((sum, point) => sum + point.current, 0)).toBeCloseTo(totals.current, 6)
    expect(yearSalespersonRows(payload.lineItems, stretch, 'all').some((row) => row.former)).toBe(false)
    expect(currentSalespeople(payload.lineItems)).toEqual(['Aaron Chang', 'Kelvin Lai', 'Kenny Ma'])
  })
})
