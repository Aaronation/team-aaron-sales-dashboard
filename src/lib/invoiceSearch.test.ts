import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { filterItems } from './aggregates'
import { invoiceSearchRows } from './invoiceSearch'
import type { SalesPayload } from './types'

describe('iOS invoice search rows', () => {
  it('lists every Aeon invoice in review week 2026-W42, one row per invoice', () => {
    const payload = JSON.parse(readFileSync('public/data/sales-line-items.json', 'utf8')) as SalesPayload
    const lines = filterItems(payload.lineItems, {
      weekKey: '2026-W42',
      salesperson: 'all',
      department: 'all',
      query: 'aeon',
    })
    const rows = invoiceSearchRows(lines)
    expect(rows.map((row) => row.invoice).sort()).toEqual([
      'GAL26-10-12-002',
      'GAL26-10-12-003',
      'GAL26-10-12-004',
      'GAL26-10-12-005',
      'GAL26-10-12-006',
      'GAL26-10-12-007',
    ])
    expect(rows).toHaveLength(6)
  })
})
