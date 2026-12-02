import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { calendarYearMonthSlots, monthlyTotals, repMonthAchievements, type MonthTotal } from './aggregates'
import { reviewSurface } from './reviewSurface'
import type { LineItem, SalesPayload } from './types'

function line(date: string, salesperson: string): LineItem {
  return {
    source: 'test',
    invoice: `INV-${date}-${salesperson}`,
    tradingPartner: null,
    customer: 'Vision',
    date,
    year: date.slice(0, 4),
    month: null,
    week: null,
    day: null,
    department: 'Galaxy',
    salesperson,
    sku: 'SKU',
    productModel: 'MODEL',
    category: null,
    quantity: 1,
    unitPrice: 100,
    totalAmount: 100,
    productName: null,
    customerCode: null,
  }
}

describe('review surface', () => {
  it('keeps monthly charts and lists off Week and on Month', () => {
    expect(reviewSurface('week')).toEqual({
      scorecard: true,
      forecast: true,
      monthly: false,
      weekDetail: true,
      year: false,
    })
    expect(reviewSurface('month')).toEqual({
      scorecard: true,
      forecast: true,
      monthly: true,
      weekDetail: false,
      year: false,
    })
    expect(reviewSurface('year')).toEqual({
      scorecard: false,
      forecast: false,
      monthly: false,
      weekDetail: false,
      year: true,
    })
  })

  it('charts January–December of the review month’s year, including months with no sales', () => {
    const items = [
      line('2025-03-15', 'Yan'),
      line('2025-11-02', 'Exhibition'),
      line('2026-01-20', 'Aaron Chang'),
      line('2026-04-08', 'Davy'),
      line('2026-10-12', 'Kenny Ma'),
    ]
    const loaded = monthlyTotals(items)
    expect(loaded.map((month) => month.monthKey)).toEqual([
      '2025-03',
      '2025-11',
      '2026-01',
      '2026-04',
      '2026-10',
    ])
    const chart2026 = calendarYearMonthSlots(loaded, '2026-10')
    expect(chart2026).toHaveLength(12)
    expect(chart2026.map((month) => month.monthKey)).toEqual(
      Array.from({ length: 12 }, (_, index) => `2026-${String(index + 1).padStart(2, '0')}`),
    )
    expect(chart2026.find((month) => month.monthKey === '2026-01')?.revenue).toBe(100)
    expect(chart2026.find((month) => month.monthKey === '2026-02')?.revenue).toBe(0)
    expect(chart2026.some((month) => month.monthKey.startsWith('2025'))).toBe(false)
    const chart2025 = calendarYearMonthSlots(loaded, '2025-11')
    expect(chart2025.map((month) => month.monthKey)[0]).toBe('2025-01')
    expect(chart2025.map((month) => month.monthKey)[11]).toBe('2025-12')
    expect(chart2025.find((month) => month.monthKey === '2025-03')?.revenue).toBe(100)
    expect(chart2025.some((month) => month.monthKey.startsWith('2026'))).toBe(false)
    const unused: MonthTotal[] = []
    expect(calendarYearMonthSlots(unused, null)).toEqual([])
  })

  it('lists the roster on Achieve by month and does not add Former', () => {
    const payload = JSON.parse(readFileSync('public/data/sales-line-items.json', 'utf8')) as SalesPayload
    const rows = repMonthAchievements(payload.lineItems)
    expect(rows.map((row) => row.name)).toEqual(['Aaron Chang', 'Kelvin Lai', 'Kenny Ma'])
    const mixed = repMonthAchievements([
      line('2025-02-01', 'Yan'),
      line('2025-06-01', 'Davy'),
      line('2025-08-01', 'Jovy Lam'),
      line('2026-01-01', 'Online'),
      line('2026-02-01', 'Jimmy'),
      line('2026-03-01', 'Ho Wong'),
      line('2026-04-01', 'Wilson'),
      line('2026-04-02', 'Exhibition'),
      line('2026-04-03', 'Riley Cho'),
      line('2026-10-12', 'Aaron Chang'),
      line('2026-10-12', 'Kelvin Lai'),
      line('2026-09-01', 'Kenny Ma'),
    ])
    expect(mixed.map((row) => row.name)).toEqual(['Aaron Chang', 'Kelvin Lai', 'Kenny Ma'])
    expect(mixed.find((row) => row.name === 'Aaron Chang')?.months.some((month) => month.monthKey === '2025-02')).toBe(
      true,
    )
  })
})
