import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { monthlyTotals, repMonthAchievements } from './aggregates'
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

  it('plots one bar per month with sales, so a calendar year is 12', () => {
    const year = Array.from({ length: 12 }, (_, index) =>
      line(`2025-${String(index + 1).padStart(2, '0')}-15`, 'Aaron Chang'),
    )
    expect(monthlyTotals(year).map((month) => month.monthKey)).toEqual([
      '2025-01',
      '2025-02',
      '2025-03',
      '2025-04',
      '2025-05',
      '2025-06',
      '2025-07',
      '2025-08',
      '2025-09',
      '2025-10',
      '2025-11',
      '2025-12',
    ])
  })

  it('lists the roster on Achieve by month and does not add Former', () => {
    const payload = JSON.parse(readFileSync('public/data/sales-line-items.json', 'utf8')) as SalesPayload
    const rows = repMonthAchievements(payload.lineItems)
    expect(rows.filter((row) => row.hasSplit).map((row) => row.name)).toEqual([
      'Aaron Chang',
      'Kelvin Lai',
      'Kenny Ma',
    ])
    expect(rows.some((row) => row.name === 'Former salesperson' || row.name === 'Yan')).toBe(false)
  })
})
