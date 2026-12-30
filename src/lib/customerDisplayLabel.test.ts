import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CustomerYearField } from '../components/CustomerYearField'
import { YearReview } from '../components/YearReview'
import { displayCustomer, filterItems } from './aggregates'
import { coweasyRecordsFromMatrix } from './coweasy'
import { invoiceChoices, searchInvoiceChoices } from './deleteInvoice'
import { ingestRecords, mergeImportedItems } from './ingest'
import { canonicalizeCustomers, customerMatchKey } from './partnerAliases'
import { topCustomerChartLabel } from './topCustomerLabel'
import type { LineItem } from './types'
import { customerMatchesQuery, yearStretch } from './yearView'

const LONG = 'China Duty Free International Limited'
const SHORT_STORED = 'China Duty Free International'
const OTHER = 'China Duty Free Limited'

function line(customer: string, extra: Partial<LineItem> = {}): LineItem {
  return {
    source: extra.source ?? 'test',
    invoice: extra.invoice ?? `INV-${customer}`,
    tradingPartner: extra.tradingPartner ?? customer,
    customer,
    date: extra.date ?? '2026-10-12',
    year: '2026',
    month: null,
    week: null,
    day: null,
    department: extra.department ?? 'Galaxy',
    salesperson: extra.salesperson ?? 'Aaron Chang',
    sku: extra.sku ?? 'SKU',
    productModel: extra.productModel ?? 'MODEL',
    category: null,
    quantity: extra.quantity ?? 1,
    unitPrice: extra.unitPrice ?? 100,
    totalAmount: extra.totalAmount ?? 100,
    productName: null,
    customerCode: null,
  }
}

describe('CDF customer display label', () => {
  it('shows CDF for China Duty Free International Limited and the same name without Limited', () => {
    expect(displayCustomer(LONG)).toBe('CDF')
    expect(displayCustomer(SHORT_STORED)).toBe('CDF')
    expect(displayCustomer('china duty free international limited')).toBe('CDF')
    expect(displayCustomer('China  Duty  Free  International')).toBe('CDF')
    expect(displayCustomer('China\u3000Duty Free International Ltd')).toBe('CDF')
    expect(displayCustomer('China Duty Free International\u200B Limited')).toBe('CDF')
    expect(topCustomerChartLabel(LONG, false, 24)).toBe('CDF')
    expect(topCustomerChartLabel(SHORT_STORED, true, 24)).toBe('CDF')
  })

  it('does not shorten China Duty Free Limited or a shared prefix', () => {
    expect(displayCustomer(OTHER)).toBe('China Duty Free')
    expect(displayCustomer('China Duty Free')).toBe('China Duty Free')
    expect(displayCustomer('China Duty Free International Holdings Limited')).toBe(
      'China Duty Free International Holdings',
    )
    expect(displayCustomer(OTHER)).not.toBe('CDF')
  })

  it('keeps stored identity, grouping, and ingest unchanged', () => {
    expect(customerMatchKey(LONG)).not.toBe(customerMatchKey('CDF'))
    expect(customerMatchKey(LONG)).not.toBe(customerMatchKey(OTHER))
    expect(customerMatchKey(SHORT_STORED)).not.toBe(customerMatchKey(OTHER))

    const items = [line(LONG, { invoice: 'CDF-1' }), line(OTHER, { invoice: 'CDF-2' })]
    const named = canonicalizeCustomers(items)
    expect(named.map((row) => row.customer)).toEqual([LONG, OTHER])
    expect(named.map((row) => displayCustomer(row.customer ?? ''))).toEqual(['CDF', 'China Duty Free'])

    const loaded = ingestRecords([
      {
        date: '2026-10-12',
        totalAmount: 80,
        customer: LONG,
        invoice: 'IN-1',
        salesperson: 'Aaron Chang',
      },
      {
        date: '2026-10-12',
        totalAmount: 40,
        customer: SHORT_STORED,
        invoice: 'IN-2',
        salesperson: 'Aaron Chang',
      },
    ])
    expect(loaded.lineItems.map((row) => row.customer)).toEqual([LONG, SHORT_STORED])

    const merged = mergeImportedItems(
      [line('Harbour', { invoice: 'KEEP' })],
      [line(LONG, { invoice: 'NEW' })],
      'merge',
    )
    expect(merged.lineItems.find((row) => row.invoice === 'NEW')?.customer).toBe(LONG)
    expect(merged.lineItems.find((row) => row.invoice === 'KEEP')?.customer).toBe('Harbour')
  })

  it('stores the Coweasy Customer Name and still displays CDF', () => {
    const parsed = coweasyRecordsFromMatrix([
      [
        'Customer Code',
        'Customer Name',
        'Date',
        'Invoice',
        'Account',
        'Agent',
        'Stock Code',
        'Qty',
        'Unit Price(HKD)',
        'Total(HKD)',
      ],
      ['C1', LONG, '12/10/2026', 'GAL26-10-12-099', 'Sales', 'S009 Aaron', 'PX20', 1, 100, 100],
      ['C2', OTHER, '12/10/2026', 'GAL26-10-12-100', 'Sales', 'S009 Aaron', 'PX20', 1, 50, 50],
    ])
    expect(parsed.records.map((row) => row.customer)).toEqual([LONG, OTHER])
    expect(parsed.records.map((row) => displayCustomer(String(row.customer)))).toEqual([
      'CDF',
      'China Duty Free',
    ])
  })

  it('shows 新八佰伴 for 新八佰伴投資管理 on every app, including without 有限公司', () => {
    expect(displayCustomer('新八佰伴投資管理有限公司')).toBe('新八佰伴')
    expect(displayCustomer('新八佰伴投資管理')).toBe('新八佰伴')
    expect(displayCustomer('新八佰伴投資管理\u200B有限公司')).toBe('新八佰伴')
    expect(topCustomerChartLabel('新八佰伴投資管理有限公司', true, 24)).toBe('新八佰伴')
    expect(topCustomerChartLabel('新八佰伴投資管理有限公司', false, 24)).toBe('新八佰伴')
    expect(displayCustomer('新八百伴投資管理')).toBe('新八百伴投資管理')
    expect(displayCustomer('新八佰伴')).toBe('新八佰伴')
    expect(customerMatchKey('新八佰伴投資管理有限公司')).not.toBe(customerMatchKey('新八佰伴'))
    const stored = '新八佰伴投資管理有限公司'
    const items = [line(stored, { invoice: 'YAO-1' })]
    expect(canonicalizeCustomers(items)[0]?.customer).toBe(stored)
    expect(invoiceChoices(items)[0]).toMatchObject({ customer: '新八佰伴', storedCustomer: stored })
    expect(searchInvoiceChoices(invoiceChoices(items), '新八佰伴').map((row) => row.invoice)).toEqual(['YAO-1'])
    expect(customerMatchesQuery('新八佰伴', stored)).toBe(true)
  })

  it('finds the stored customer from CDF on invoice and year search without rewriting the name', () => {
    const items = [line(LONG, { invoice: 'CDF-INV' }), line(OTHER, { invoice: 'OTHER-INV' })]
    expect(invoiceChoices(items).find((row) => row.invoice === 'CDF-INV')).toMatchObject({
      customer: 'CDF',
      storedCustomer: LONG,
    })
    expect(searchInvoiceChoices(invoiceChoices(items), 'CDF').map((row) => row.invoice)).toEqual(['CDF-INV'])
    expect(searchInvoiceChoices(invoiceChoices(items), LONG).map((row) => row.invoice)).toEqual(['CDF-INV'])
    expect(searchInvoiceChoices(invoiceChoices(items), 'China Duty Free Limited').map((row) => row.invoice)).toEqual([
      'OTHER-INV',
    ])
    expect(customerMatchesQuery('CDF', LONG)).toBe(true)
    expect(customerMatchesQuery('CDF', OTHER)).toBe(false)
    expect(
      filterItems(items, { weekKey: '2026-W42', salesperson: 'all', department: 'all', query: 'CDF' }).map(
        (row) => row.invoice,
      ),
    ).toEqual(['CDF-INV'])
  })

  it('shows the short labels on the year scorecard and customer field', () => {
    const stretch = yearStretch('2026-10-18')
    const shared = {
      stretch,
      totals: { current: 80_000, prior: 0, delta: 80_000, deltaPct: null },
      months: [],
      customers: [],
      reps: [],
      followUp: null,
      salesperson: 'all',
      priorYearInFile: false,
      sourceNote: '',
      onSelectCustomer: () => undefined,
    }
    const cdf = renderToStaticMarkup(createElement(YearReview, { ...shared, customer: LONG }))
    expect(cdf).toContain('CDF · 2026 YTD')
    expect(cdf).toContain('CDF · year to date by month')
    expect(cdf).not.toContain(LONG)
    const yao = renderToStaticMarkup(
      createElement(YearReview, { ...shared, customer: '新八佰伴投資管理有限公司' }),
    )
    expect(yao).toContain('新八佰伴 · 2026 YTD')
    expect(yao).not.toContain('新八佰伴投資管理')
    const field = renderToStaticMarkup(
      createElement(CustomerYearField, {
        options: [{ name: LONG, current: 80_000, prior: 0 }],
        value: LONG,
        onSelect: () => undefined,
        onClear: () => undefined,
      }),
    )
    expect(field).toContain('value="CDF"')
    expect(field).not.toContain(LONG)
  })
})
