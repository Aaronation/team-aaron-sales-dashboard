/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import {
  applyConfirmedInvoiceDelete,
  deleteInvoiceLines,
  describeInvoiceDelete,
  invoiceChoices,
  invoiceDeleteConfirmation,
  invoiceDeleteMatches,
  nativeDeleteInvoiceMatches,
  searchInvoiceChoices,
} from './deleteInvoice'
import { isoWeekKey, shortName } from './aggregates'
import type { Filters, LineItem, SalesPayload } from './types'
import {
  loadDashboard,
  resetDashboard,
  saveImport,
  type WorkingSetStore,
} from './workingSet'

function line(
  invoice: string,
  extra: Partial<LineItem> & Pick<LineItem, 'totalAmount'> = { totalAmount: 100 },
): LineItem {
  return {
    source: extra.source ?? 'seed',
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

function payload(items: LineItem[], generatedFrom = ['seed.json']): SalesPayload {
  return {
    meta: {
      generatedFrom,
      primaryPeriod: '2026-10',
      mergedRows: items.length,
      targets: {
        annualTeamTarget: 3_500_000,
        year: 2026,
        splits: { 'Aaron Chang': 0.49 },
      },
    },
    lineItems: items,
  }
}

function memoryStore(): WorkingSetStore & { snapshot: () => { payload: unknown; filters: unknown } } {
  let storedPayload: unknown = null
  let storedFilters: unknown = null
  return {
    async readPayload() {
      return storedPayload
    },
    async writePayload(value) {
      storedPayload = value
    },
    readFilters() {
      return storedFilters
    },
    writeFilters(value) {
      storedFilters = value
    },
    async clear() {
      storedPayload = null
      storedFilters = null
    },
    snapshot: () => ({ payload: storedPayload, filters: storedFilters }),
  }
}

function filters(weekKey: string): Filters {
  return { weekKey, salesperson: 'all', department: 'all', query: '' }
}

const bundled = JSON.parse(readFileSync('public/data/sales-line-items.json', 'utf8')) as SalesPayload

describe('delete invoice', () => {
  it('picks one invoice and removes every line of that invoice, including identical copies', () => {
    const keep = line('KEEP-1', { totalAmount: 50, sku: 'KEEP' })
    const copyA = line('SI26100418', {
      totalAmount: 138,
      sku: 'IP157D',
      quantity: 1,
      customer: '恆逸科技',
      salesperson: 'Kenny Ma',
    })
    const copyB = { ...copyA }
    const otherCopy = line('OTHER-2', { totalAmount: 138, sku: 'IP157D', quantity: 1 })
    const items = [keep, copyA, copyB, otherCopy, line('KEEP-1', { totalAmount: 75, sku: 'KEEP-B' })]

    const choices = invoiceChoices(items)
    const picked = searchInvoiceChoices(choices, 'SI26100418')[0]
    expect(picked?.invoice).toBe('SI26100418')
    expect(picked?.lines).toBe(2)

    const deleted = applyConfirmedInvoiceDelete(items, picked!.invoice, true)
    expect(deleted.removed).toBe(2)
    expect(deleted.lineItems.map((row) => row.invoice)).toEqual(['KEEP-1', 'OTHER-2', 'KEEP-1'])
    expect(deleted.lineItems[0]).toBe(keep)
    expect(deleted.lineItems[1]).toBe(otherCopy)
    expect(deleted.lineItems.filter((row) => row.invoice === 'SI26100418')).toHaveLength(0)
    expect(deleted.lineItems.filter((row) => row.sku === 'IP157D')).toHaveLength(1)
  })

  it('leaves the invoice in place when confirmation is canceled', () => {
    const items = [
      line('SI26100418', { totalAmount: 138, sku: 'IP157D' }),
      line('SI26100418', { totalAmount: 138, sku: 'IP157D' }),
      line('KEEP-1', { totalAmount: 50 }),
    ]
    const canceled = applyConfirmedInvoiceDelete(items, 'SI26100418', false)
    expect(canceled.removed).toBe(0)
    expect(canceled.lineItems).toBe(items)
    expect(canceled.lineItems.filter((row) => row.invoice === 'SI26100418')).toHaveLength(2)
  })

  it('finds an invoice by number or by the short customer label', () => {
    const items = [
      line('VIS-1', {
        totalAmount: 200,
        customer: '駿業電腦用品公司 Vision computer',
        tradingPartner: '駿業電腦用品公司 Vision computer',
      }),
      line('AEON-1', {
        totalAmount: 80,
        customer: 'Aeon Store (Hong Kong) Co. Limited 永旺 (香港) 百貨有限公司',
        tradingPartner: 'Aeon Store (Hong Kong) Co. Limited 永旺 (香港) 百貨有限公司',
      }),
    ]
    const choices = invoiceChoices(items)
    expect(searchInvoiceChoices(choices, 'VIS-1').map((row) => row.invoice)).toEqual(['VIS-1'])
    expect(searchInvoiceChoices(choices, 'Vision').map((row) => row.invoice)).toEqual(['VIS-1'])
    expect(searchInvoiceChoices(choices, '駿業電腦用品公司 Vision computer').map((row) => row.invoice)).toEqual([
      'VIS-1',
    ])
    expect(searchInvoiceChoices(choices, 'Aeon').map((row) => row.invoice)).toEqual(['AEON-1'])
    expect(searchInvoiceChoices(choices, '')).toEqual([])
  })

  it('does not rewrite remaining rows or regroup product models', () => {
    const kept = line('KEEP-1', { totalAmount: 40, productModel: 'KH20BR', sku: 'KH20BR' })
    const items = [line('DROP-1', { totalAmount: 10, productModel: 'PX20' }), kept]
    const deleted = deleteInvoiceLines(items, 'DROP-1')
    expect(deleted.lineItems).toEqual([kept])
    expect(deleted.lineItems[0]).toBe(kept)
    expect(deleted.lineItems[0]?.productModel).toBe('KH20BR')
  })

  it('deletes the bundled seed invoice SI26100418 and leaves the rest of that week', () => {
    const before = bundled.lineItems
    const target = before.filter((row) => row.invoice === 'SI26100418')
    expect(target).toHaveLength(32)
    expect(target.filter((row) => row.sku === 'IP157D' && row.totalAmount === 138)).toHaveLength(2)

    const picked = searchInvoiceChoices(invoiceChoices(before), 'SI26100418')[0]
    expect(picked).toMatchObject({ invoice: 'SI26100418', lines: 32, customer: '恆逸科技' })

    const deleted = applyConfirmedInvoiceDelete(before, 'SI26100418', true)
    expect(deleted.removed).toBe(32)
    expect(deleted.lineItems).toHaveLength(before.length - 32)
    expect(deleted.lineItems.some((row) => row.invoice === 'SI26100418')).toBe(false)
    expect(deleted.lineItems.some((row) => row.invoice === 'SI26100416')).toBe(true)
    expect(deleted.lineItems.filter((row) => row.invoice === 'SI26100416')).toEqual(
      before.filter((row) => row.invoice === 'SI26100416'),
    )
  })

  it('keeps a confirmed deletion after reload, and Reset to seed brings the invoice back', async () => {
    const store = memoryStore()
    const seed = bundled
    const week = isoWeekKey('2026-10-12')
    const deleted = applyConfirmedInvoiceDelete(seed.lineItems, 'SI26100418', true)
    const next = payload(deleted.lineItems, [...seed.meta.generatedFrom, 'delete:SI26100418'])
    const note = describeInvoiceDelete('SI26100418', deleted.removed, deleted.lineItems.length)
    await saveImport(store, next, filters(week), note)

    const loadSeed = vi.fn(async () => seed)
    const loaded = await loadDashboard(store, loadSeed)
    expect(loadSeed).not.toHaveBeenCalled()
    expect(loaded.source).toBe('saved')
    expect(loaded.note).toBe(note)
    expect(loaded.payload.lineItems.some((row) => row.invoice === 'SI26100418')).toBe(false)
    expect(loaded.payload.lineItems.some((row) => row.invoice === 'SI26100416')).toBe(true)
    expect(loaded.payload.lineItems).toHaveLength(seed.lineItems.length - 32)

    const restored = await resetDashboard(store, async () => seed)
    expect(restored.source).toBe('seed')
    expect(restored.payload.lineItems.some((row) => row.invoice === 'SI26100418')).toBe(true)
    expect(restored.payload.lineItems.filter((row) => row.invoice === 'SI26100418')).toHaveLength(32)
    expect(store.snapshot()).toEqual({ payload: null, filters: null })

    const again = await loadDashboard(store, async () => seed)
    expect(again.source).toBe('seed')
    expect(again.payload.lineItems.some((row) => row.invoice === 'SI26100418')).toBe(true)
  })

  it('asks before deleting and names Reset to seed as the way back', () => {
    const choice = invoiceChoices([
      line('SI26100418', { totalAmount: 138, sku: 'IP157D' }),
      line('SI26100418', { totalAmount: 138, sku: 'IP157D' }),
    ])[0]
    expect(invoiceDeleteConfirmation(choice!)).toEqual({
      title: 'Delete invoice SI26100418?',
      body: 'This removes every line of that invoice from the working set (2 lines). Other invoices stay. Reset to seed restores the bundled file, including invoices deleted from it.',
      confirmLabel: 'Delete this invoice',
      cancelLabel: 'Cancel',
    })
  })

  it('sends that confirmation with each native Find invoice match', () => {
    const items = [
      line('SI26100418', { totalAmount: 138, sku: 'IP157D' }),
      line('SI26100418', { totalAmount: 138, sku: 'IP157D' }),
    ]
    const matches = invoiceDeleteMatches(items, 'SI26100418')
    expect(matches).toHaveLength(1)
    expect(matches[0]?.confirmation).toEqual(invoiceDeleteConfirmation(matches[0]!))
    expect(matches[0]?.salespersonLabel).toBe(shortName('Aaron Chang'))
  })

  it('labels native Find invoice matches with the dashboard salesperson short name', () => {
    const items = [
      line('SI26100418', { totalAmount: 138, salesperson: 'Kenny Ma' }),
      line('JOIN-1', { totalAmount: 40, salesperson: 'Aaron Chang' }),
      line('JOIN-1', { totalAmount: 60, salesperson: 'Kenny Ma' }),
    ]
    const kenny = nativeDeleteInvoiceMatches(items, 'SI26100418')[0]
    expect(kenny?.salespersonLabel).toBe(shortName('Kenny Ma'))
    const joined = nativeDeleteInvoiceMatches(items, 'JOIN-1')[0]
    expect(joined?.salesperson).toBe('Aaron Chang, Kenny Ma')
    expect(joined?.salespersonLabel).toBe(shortName('Aaron Chang, Kenny Ma'))
    expect(invoiceDeleteMatches(items, 'SI26100418')[0]?.salespersonLabel).toBe(shortName('Kenny Ma'))
  })
})
