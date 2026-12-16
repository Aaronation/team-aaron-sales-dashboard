/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  alignCoweasyDepartment,
  coweasyRecordsFromMatrix,
  coweasySalesperson,
  galaxyDepartmentLabel,
  isCoweasyMatrix,
  isExhibitionAccount,
  isMomaxTechnologyCustomer,
} from './coweasy'
import { ingestRecords, mergeImportedItems } from './ingest'
import { canonicalizeCustomers } from './partnerAliases'
import { matricesFromXls, readImportFile } from './readImportFile'
import type { LineItem } from './types'

const HEADERS = [
  'Customer Code',
  'Customer Name',
  'Date',
  'Invoice',
  ' Stock-Out Date',
  'Expiry Date',
  'Account',
  'Stock Code',
  'Stock Description',
  'Specification',
  'Lot No.',
  'Qty',
  'Unit',
  'Unit Price(HKD)',
  'CBM',
  'Total CBM',
  'Total(HKD)',
  'WA Cost(HKD)',
  'Total Cost(HKD)',
  'Gross Profit(HKD)',
  'Gross Profit%',
  'Brand',
  'Agent',
  'Project / Shop',
]

function line(values: Partial<Record<string, unknown>>): unknown[] {
  const row = HEADERS.map(() => '')
  const set = (header: string, value: unknown) => {
    const index = HEADERS.findIndex((name) => name.trim().toLowerCase() === header)
    row[index] = value as string
  }
  set('customer code', values.code ?? 'A00001')
  set('customer name', values.customer ?? 'WALK IN')
  set('date', values.date ?? '06/01/2026')
  set('invoice', values.invoice ?? 'GAL26-01-06-024')
  set('stock-out date', values.stockOut ?? '07/01/2026')
  set('account', values.account ?? 'Sales')
  set('stock code', values.sku ?? '0001')
  set('stock description', values.product ?? 'Cable')
  set('specification', values.spec ?? '')
  set('qty', values.qty ?? 2)
  set('unit price(hkd)', values.price ?? 100)
  set('total(hkd)', values.total ?? 200)
  set('agent', values.agent ?? 'S009 Aaron')
  return row
}

function report(body: unknown[][]): unknown[][] {
  return [
    ['Galaxy Communications Ltd'],
    [''],
    ['Sales by Customers (WA)'],
    [''],
    ['Period:01/01/2026 - 30/04/2026'],
    ['Group: All'],
    ['Customer:Adv - All'],
    HEADERS,
    ...body,
  ]
}

function ingest(rows: unknown[][]): LineItem[] {
  const table = coweasyRecordsFromMatrix(rows)
  return ingestRecords(table.records, { source: 'coweasy' }).lineItems
}

describe('Coweasy Sales by Customers', () => {
  const rows = report([
    line({}),
    line({}),
    line({
      customer: '.澳門電訊 (CTM)',
      code: 'CTM01',
      invoice: 'GAL26-02-02-001',
      date: '02/02/2026',
      agent: 'S014 Jovy Lam',
      sku: 'PX20',
      qty: 1,
      price: 50,
      total: 50,
      spec: 'PX',
    }),
    line({
      customer: 'Sample(Customer)',
      code: 'SAMP',
      invoice: 'GAL26-01-08-001',
      date: '08/01/2026',
      agent: '009 sample',
      qty: 4,
      price: 0,
      total: 0,
    }),
    ['', '', '', '', '', '', '', '', '', 'Customer Total:', '', 4, '', '', '', '', 250],
    HEADERS,
    line({
      customer: '錦興Kam.O.L',
      code: 'K001',
      invoice: 'GAL26-04-23-003',
      date: '23/04/2026',
      stockOut: '',
      account: 'Sales Return and discount and allowances',
      agent: 'S001 Yan',
      sku: 'N/A',
      product: 'Return',
      qty: '',
      price: '',
      total: -423.6,
    }),
    line({
      customer: 'Harbour',
      invoice: 'GAL26-04-30-009',
      date: '30/04/2026',
      agent: 'S002 Davy',
      qty: 3,
      price: 10,
      total: 30,
    }),
    ['', '', '', '', '', '', '', '', '', 'Total:', '', 99, '', '', '', '', 999999],
    [],
  ])

  it('detects the report and ignores a Kingdee header', () => {
    expect(isCoweasyMatrix(rows)).toBe(true)
    expect(isCoweasyMatrix([['日期', '价税合计', '销售员', '单据编号']])).toBe(false)
  })

  it('skips the title, repeated headers, totals, and sample lines, and keeps the return', () => {
    const table = coweasyRecordsFromMatrix(rows)
    expect(table.warnings.join(' ')).toContain('Skipped 1 sample line')
    const items = ingestRecords(table.records, { source: 'coweasy' }).lineItems
    expect(items).toHaveLength(5)
    expect(items.filter((row) => row.invoice === 'GAL26-01-06-024')).toHaveLength(2)
    const returned = items.find((row) => row.invoice === 'GAL26-04-23-003')
    expect(returned).toMatchObject({
      date: '2026-04-23',
      customer: '錦興Kam.O.L',
      salesperson: 'Yan',
      sku: 'N/A',
      quantity: 0,
      unitPrice: 0,
      totalAmount: -423.6,
      department: 'Galaxy',
      source: 'coweasy',
    })
    expect(items.some((row) => row.customer === 'Sample(Customer)')).toBe(false)
    expect(items.some((row) => row.totalAmount === 999999 || row.totalAmount === 250)).toBe(false)
  })

  it('reads the invoice date as day/month/year and uses Total(HKD) as sell-out', () => {
    const items = ingest(rows)
    const first = items.find((row) => row.invoice === 'GAL26-01-06-024')
    expect(first).toMatchObject({
      date: '2026-01-06',
      quantity: 2,
      unitPrice: 100,
      totalAmount: 200,
      salesperson: 'Aaron Chang',
      department: 'Galaxy',
      sku: '0001',
      productName: 'Cable',
    })
    expect(items.find((row) => row.invoice === 'GAL26-04-30-009')?.date).toBe('2026-04-30')
    expect(items.find((row) => row.invoice === 'GAL26-02-02-001')).toMatchObject({
      salesperson: 'Jovy Lam',
      productName: 'Cable',
      productModel: 'PX20',
      totalAmount: 50,
    })
  })

  it('drops Momax Technology, including the Technolgy typo, and keeps other Technology customers', () => {
    expect(isMomaxTechnologyCustomer('Momax Technolgy (HK) Ltd')).toBe(true)
    expect(isMomaxTechnologyCustomer('Momax Technology Limited')).toBe(true)
    expect(isMomaxTechnologyCustomer('Momax Technology, Ltd')).toBe(true)
    expect(isMomaxTechnologyCustomer('Momax Technology Inc')).toBe(true)
    expect(isMomaxTechnologyCustomer('Momax Technology Ltd (HK)')).toBe(true)
    expect(isMomaxTechnologyCustomer('MOMAX TECHNOLOGY')).toBe(true)
    expect(isMomaxTechnologyCustomer('恒逸科技 Hang Yat Technology')).toBe(false)
    expect(isMomaxTechnologyCustomer('Domain Computer Technology')).toBe(false)
    expect(isMomaxTechnologyCustomer('Momax TechnologyLtd')).toBe(false)
    expect(isMomaxTechnologyCustomer('Momax有限公司 Technology')).toBe(false)
    const table = coweasyRecordsFromMatrix(
      report([
        line({
          customer: 'Momax Technolgy (HK) Ltd',
          code: 'A00470',
          invoice: 'GAL26-11-04-005',
          date: '04/11/2026',
          agent: 'S008 admin',
          qty: 2,
          price: 100,
          total: 200,
        }),
        line({
          customer: '恒逸科技 Hang Yat Technology',
          code: 'HY01',
          invoice: 'GAL26-11-06-001',
          date: '06/11/2026',
          agent: 'S009 Aaron',
          total: 80,
        }),
        line({
          customer: 'Domain Computer Technology',
          code: 'DC01',
          invoice: 'GAL26-11-06-002',
          date: '06/11/2026',
          agent: 'S001 Yan',
          total: 40,
        }),
      ]),
    )
    expect(table.warnings.join(' ')).toContain('Skipped 1 Momax Technology line')
    const items = ingestRecords(table.records, { source: 'coweasy' }).lineItems
    expect(items.map((row) => row.customer)).toEqual(['恒逸科技 Hang Yat Technology', 'Domain Computer Technology'])
    expect(items.some((row) => row.invoice === 'GAL26-11-04-005')).toBe(false)
  })

  it('imports exhibition sales as Exhibition and still skips postage', () => {
    expect(isExhibitionAccount('銷售-各展覽會(一)')).toBe(true)
    expect(isExhibitionAccount('銷售-各展覽會(二)')).toBe(true)
    expect(isExhibitionAccount('销售-各展览会(一)')).toBe(true)
    expect(isExhibitionAccount('Exhibition sales')).toBe(true)
    expect(isExhibitionAccount('Postage & Courier')).toBe(false)
    const table = coweasyRecordsFromMatrix(
      report([
        line({
          customer: 'ACG',
          invoice: 'GAL25-04-01-001',
          date: '01/04/2025',
          account: '銷售-各展覽會(一)',
          agent: 'S009 Aaron',
          total: 500,
        }),
        line({
          customer: 'In-Home',
          invoice: 'GAL25-08-02-001',
          date: '02/08/2025',
          account: 'Sales',
          agent: 'S013 Exhibition',
          total: 80,
        }),
        line({
          customer: 'Harbour',
          invoice: 'GAL25-11-03-001',
          date: '03/11/2025',
          account: 'Postage & Courier',
          agent: 'S009 Aaron',
          total: 30,
        }),
        line({
          customer: '錦興Kam.O.L',
          invoice: 'GAL26-04-23-003',
          date: '23/04/2026',
          account: 'Sales Return and discount and allowances',
          agent: 'S001 Yan',
          qty: '',
          price: '',
          total: -423.6,
        }),
      ]),
    )
    expect(table.warnings.join(' ')).toContain('account other than Sales, Sales Return, or exhibition')
    const items = ingestRecords(table.records, { source: 'coweasy' }).lineItems
    expect(items.map((row) => row.invoice)).toEqual([
      'GAL25-04-01-001',
      'GAL25-08-02-001',
      'GAL26-04-23-003',
    ])
    expect(items.find((row) => row.invoice === 'GAL25-04-01-001')?.salesperson).toBe('Exhibition')
    expect(items.find((row) => row.invoice === 'GAL25-08-02-001')?.salesperson).toBe('Exhibition')
    expect(items.find((row) => row.invoice === 'GAL26-04-23-003')?.salesperson).toBe('Yan')
    expect(items.some((row) => row.customer === 'Harbour' && row.invoice === 'GAL25-11-03-001')).toBe(false)
  })

  it('maps Aaron, Kelvin, and Kenny onto the roster and leaves the other agents as former names', () => {
    expect(coweasySalesperson('S009 Aaron')).toBe('Aaron Chang')
    expect(coweasySalesperson('S003 Kelvin')).toBe('Kelvin Lai')
    expect(coweasySalesperson('S004 Kenny')).toBe('Kenny Ma')
    expect(coweasySalesperson('S001 Yan')).toBe('Yan')
    expect(coweasySalesperson('S002 Davy')).toBe('Davy')
    expect(coweasySalesperson('S014 Jovy Lam')).toBe('Jovy Lam')
    expect(coweasySalesperson('S013 Exhibition')).toBe('Exhibition')
    const named = coweasyRecordsFromMatrix(
      report([
        line({ customer: '駿業電腦用品公司 Vision computer', invoice: 'GAL26-01-07-001' }),
        line({
          customer: 'Aeon Store (Hong Kong) Co. Limited 永旺 (香港) 百貨有限公司',
          invoice: 'GAL26-01-07-002',
        }),
      ]),
    )
    expect(named.records.map((row) => row.customer)).toEqual(['Vision', 'Aeon'])
    expect(coweasySalesperson('009 sample')).toBe('sample')
  })

  it('uses the dashboard spelling of Galaxy and keeps Galaxy - KA distinct', () => {
    expect(galaxyDepartmentLabel(['Galaxy - KA', 'KA'])).toBe('Galaxy')
    expect(galaxyDepartmentLabel(['GALAXY', 'Galaxy - KA'])).toBe('GALAXY')
    expect(galaxyDepartmentLabel(['Galaxy', 'Galaxy - KA'])).toBe('Galaxy')
    const items = alignCoweasyDepartment(ingest(rows), ['GALAXY'])
    expect(items.every((row) => row.department === 'GALAXY')).toBe(true)
    expect(alignCoweasyDepartment([{ source: 'import', department: 'KA' }], ['GALAXY'])).toEqual([
      { source: 'import', department: 'KA' },
    ])
  })

  it('groups the Coweasy CTM label with the named alias and keeps both copies of one invoice', () => {
    const items = ingest(rows)
    const named = canonicalizeCustomers(items)
    expect(named.filter((row) => row.customer === 'CTM')).toHaveLength(1)
    const merged = mergeImportedItems([], items, 'merge')
    expect(merged.lineItems.filter((row) => row.invoice === 'GAL26-01-06-024')).toHaveLength(2)
    const again = mergeImportedItems(merged.lineItems, items, 'merge')
    expect(again.lineItems.filter((row) => row.invoice === 'GAL26-01-06-024')).toHaveLength(2)
  })

  it('reads the same rows from a classic .xls fixture', async () => {
    const bytes = readFileSync('src/lib/fixtures/coweasy-sales-by-customer.xls')
    const loaded = await readImportFile(new File([bytes], 'coweasy-sales-by-customer.xls'))
    expect(matricesFromXls(bytes)[0]?.sheet).toBe('SalesByCustomerReport')
    expect(loaded.lineItems).toHaveLength(5)
    expect(loaded.lineItems.reduce((sum, row) => sum + row.totalAmount, 0)).toBeCloseTo(200 + 200 + 50 - 423.6 + 30, 6)
    expect(loaded.warnings.some((warning) => warning.includes('sample'))).toBe(true)
    expect(loaded.lineItems.every((row) => row.department === 'Galaxy')).toBe(true)
  })
})
