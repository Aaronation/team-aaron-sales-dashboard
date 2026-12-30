import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { filterItems } from './aggregates'
import { invoiceChoices } from './deleteInvoice'
import { invoiceSearchRows } from './invoiceSearch'
import type { LineItem, SalesPayload } from './types'

const GROUPING_FIX =
  'Invoice search rows belong in invoiceChoices. invoiceSearchRows should map that list, and invoiceSearch.ts should not regroup invoices.'

function line(
  invoice: string,
  extra: Partial<LineItem> & Pick<LineItem, 'totalAmount'> = { totalAmount: 100 },
): LineItem {
  return {
    source: extra.source ?? 'test',
    invoice,
    tradingPartner: extra.tradingPartner ?? null,
    customer: extra.customer ?? 'ADDL',
    date: extra.date ?? '2026-10-12',
    year: extra.year ?? '2026',
    month: extra.month ?? 'October',
    week: extra.week ?? 42,
    day: extra.day ?? 'Monday',
    department: extra.department ?? 'Galaxy',
    salesperson: extra.salesperson ?? 'Aaron Chang',
    sku: extra.sku ?? 'SKU',
    productModel: extra.productModel ?? 'PX20',
    category: extra.category ?? null,
    quantity: extra.quantity ?? 1,
    unitPrice: extra.unitPrice ?? extra.totalAmount,
    totalAmount: extra.totalAmount,
    productName: extra.productName ?? null,
    customerCode: extra.customerCode ?? null,
  }
}

function searchFields(rows: ReturnType<typeof invoiceSearchRows>) {
  return rows.map((row) => ({
    invoice: row.invoice,
    date: row.date,
    customer: row.customer,
    salesperson: row.salesperson,
    lines: row.lines,
    totalAmount: row.totalAmount,
  }))
}

function choiceFields(rows: ReturnType<typeof invoiceChoices>) {
  return rows.map((row) => ({
    invoice: row.invoice,
    date: row.date,
    customer: row.customer,
    salesperson: row.salesperson,
    lines: row.lines,
    totalAmount: row.totalAmount,
  }))
}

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

  it('uses the same invoice grouping as Delete invoice, including short customer labels', () => {
    const items = [
      line('VIS-1', {
        totalAmount: 200,
        customer: '駿業電腦用品公司 Vision computer',
        date: '2026-10-13',
        salesperson: 'Aaron Chang',
      }),
      line('AEON-1', {
        totalAmount: 80,
        customer: 'Aeon Store (Hong Kong) Co. Limited 永旺 (香港) 百貨有限公司',
        date: '2026-10-14',
        salesperson: 'Kelvin Lai',
      }),
      line('YOHO-1', {
        totalAmount: 50,
        customer: 'YOHO友和',
        date: '2026-10-11',
        salesperson: 'Kenny Ma',
      }),
      line('YOHO-1', {
        totalAmount: 50,
        customer: 'YOHO 友和',
        date: '2026-10-11',
        salesperson: 'Kenny Ma',
      }),
      line('VIS-1', {
        totalAmount: 40,
        customer: '駿業電腦用品公司 Vision computer',
        date: '2026-10-12',
        salesperson: 'Kenny Ma',
      }),
    ]
    expect(searchFields(invoiceSearchRows(items))).toEqual(choiceFields(invoiceChoices(items)))
    expect(invoiceSearchRows(items).map((row) => row.customer)).toEqual(['Aeon', 'Vision', 'YOHO 友和'])
  })

  it('keeps invoice grouping in invoiceChoices only', () => {
    const searchSource = readFileSync(new URL('./invoiceSearch.ts', import.meta.url), 'utf8')
    const deleteSource = readFileSync(new URL('./deleteInvoice.ts', import.meta.url), 'utf8')
    expect(searchSource.includes('invoiceChoices'), GROUPING_FIX).toBe(true)
    expect(searchSource.includes('dates: new Set'), GROUPING_FIX).toBe(false)
    expect(searchSource.includes('customers: new Set'), GROUPING_FIX).toBe(false)
    expect(deleteSource.includes('dates: new Set'), GROUPING_FIX).toBe(true)
  })
})
