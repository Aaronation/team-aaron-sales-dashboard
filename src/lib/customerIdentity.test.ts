import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  asp,
  displayCustomer,
  filterItems,
  groupBy,
  monthlyTotals,
  sumRevenue,
  uniqueCustomers,
} from './aggregates'
import { customerWorkingDayMom, followUpAccounts } from './chartSeries'
import { yearStretch, yearTopCustomers } from './yearView'
import { ingestRecords, mergeImportedItems } from './ingest'
import {
  WGAL_PARTNER_ALIASES,
  canonicalCustomerLabel,
  canonicalizeCustomers,
  customerMatchKey,
  isExcludedCustomer,
} from './partnerAliases'
import type { LineItem, SalesPayload } from './types'

function line(
  date: string,
  totalAmount: number,
  customer: string,
  extra: Partial<LineItem> = {},
): LineItem {
  return {
    source: 'test',
    invoice: extra.invoice ?? `INV-${date}-${customer}-${totalAmount}`,
    tradingPartner: extra.tradingPartner ?? null,
    customer,
    date,
    year: '2026',
    month: null,
    week: null,
    day: null,
    department: extra.department ?? 'Galaxy',
    salesperson: extra.salesperson ?? 'Aaron Chang',
    sku: extra.sku ?? 'SKU',
    productModel: extra.productModel === undefined ? 'MODEL' : extra.productModel,
    category: null,
    quantity: extra.quantity ?? 1,
    unitPrice: totalAmount,
    totalAmount,
    productName: null,
    customerCode: null,
  }
}

describe('customer whitespace and case identity', () => {
  it('ignores spaces, full-width spaces, and letter case without merging different companies', () => {
    expect(customerMatchKey('YOHO友和')).toBe(customerMatchKey('YOHO 友和'))
    expect(customerMatchKey('YOHO\u3000友和')).toBe(customerMatchKey('yoho 友和'))
    expect(customerMatchKey("YAN'S COMPUTER")).toBe(customerMatchKey("Yan's Computer"))
    expect(customerMatchKey('  節拍')).toBe(customerMatchKey('節拍'))
    expect(customerMatchKey('Something')).not.toBe(customerMatchKey('Something Limited'))
    expect(customerMatchKey('Vision')).not.toBe(customerMatchKey('Vision computer'))
    expect(customerMatchKey('Vision')).toBe(
      customerMatchKey('駿業電腦用品公司 Vision computer'),
    )
    expect(customerMatchKey('Aeon')).toBe(
      customerMatchKey('Aeon Store (Hong Kong) Co. Limited 永旺 (香港) 百貨有限公司'),
    )
  })

  it('prefers the readable spaced label when both forms exist', () => {
    expect(canonicalCustomerLabel(['YOHO友和', 'YOHO友和', 'YOHO 友和'])).toBe('YOHO 友和')
    expect(canonicalCustomerLabel(["YAN'S COMPUTER", "Yan's Computer"])).toBe("Yan's Computer")
    expect(canonicalCustomerLabel(['  節拍', '節拍'])).toBe('節拍')
    expect(canonicalCustomerLabel(['Something Limited'])).toBe('Something Limited')
  })

  it('combines the YOHO pair on the chart and keeps it off follow-up when this period has sales', () => {
    const items = [
      line('2026-10-06', 100, 'YOHO友和', { invoice: 'glued', quantity: 2 }),
      line('2026-10-08', 40, 'YOHO 友和', { invoice: 'spaced', quantity: 1 }),
      line('2026-09-02', 25, 'YOHO友和', { invoice: 'prior-glued', quantity: 1 }),
      line('2026-09-03', 15, 'yoho\u3000友和', { invoice: 'prior-wide', quantity: 1 }),
      line('2026-10-06', 500, 'CTM', { invoice: 'ctm' }),
      line('2026-10-06', 80, 'Something Limited', { invoice: 'some-ltd' }),
      line('2026-09-02', 9, 'Harbour', { invoice: 'harbour-prior' }),
    ]
    const mom = customerWorkingDayMom(items, '2026-10', '2026-10-18')
    expect(mom.bars.map((bar) => bar.name)).toEqual(['CTM', 'YOHO 友和', 'Something Limited'])
    expect(mom.bars.find((bar) => bar.name === 'YOHO 友和')).toMatchObject({
      current: 140,
      prior: 40,
      asp: 140 / 3,
      priorAsp: 20,
    })
    expect(uniqueCustomers(items.filter((row) => row.date?.startsWith('2026-10')))).toBe(3)
    expect(groupBy(canonicalizeCustomers(items), (row) => row.customer).map((row) => row.name)).toEqual([
      'CTM',
      'YOHO 友和',
      'Something Limited',
      'Harbour',
    ])

    const chase = followUpAccounts(items, '2026-10', '2026-10-18', 'Aaron Chang')
    expect(chase?.map((account) => account.name)).toEqual(['Harbour'])
    expect(chase?.some((account) => customerMatchKey(account.name) === customerMatchKey('YOHO友和'))).toBe(false)
  })

  it('sums a prior-only whitespace pair into one follow-up row', () => {
    const items = [
      line('2026-09-02', 30, 'YOHO友和', { invoice: 'a' }),
      line('2026-09-04', 12, 'YOHO 友和', { invoice: 'b' }),
    ]
    expect(followUpAccounts(items, '2026-10', '2026-10-18', 'Aaron Chang')).toEqual([
      { name: 'YOHO 友和', priorMonth: 42, priorWindow: 42 },
    ])
  })

  it('collapses Aaron’s CTM labels and leaves a different Limited name distinct', () => {
    const items = [
      line('2026-10-06', 100, 'CTM', { invoice: 'ctm', quantity: 2 }),
      line('2026-10-08', 40, 'CTM Limited', { invoice: 'ctm-ltd', quantity: 1 }),
      line('2026-10-09', 10, '澳門電訊股份有限公司', { invoice: 'ctm-zh', quantity: 1 }),
      line('2026-09-02', 25, 'CTM Limited', { invoice: 'ctm-prior', quantity: 1 }),
      line('2026-09-03', 15, '澳門電訊股份有限公司', { invoice: 'ctm-zh-prior', quantity: 5 }),
      line('2026-10-06', 70, 'Something', { invoice: 'some', quantity: 1 }),
      line('2026-10-07', 30, 'Something Limited', { invoice: 'some-ltd', quantity: 1 }),
      line('2026-09-02', 8, 'Something Limited', { invoice: 'some-prior', quantity: 1 }),
    ]
    expect(customerMatchKey('CTM')).toBe(customerMatchKey('CTM Limited'))
    expect(customerMatchKey('CTM')).toBe(customerMatchKey('澳門電訊股份有限公司'))
    expect(customerMatchKey('ctm  limited')).toBe(customerMatchKey('CTM'))
    expect(customerMatchKey('Something')).not.toBe(customerMatchKey('Something Limited'))
    expect(canonicalCustomerLabel(['CTM Limited', '澳門電訊股份有限公司'])).toBe('CTM')
    expect(canonicalCustomerLabel(['Something Limited'])).toBe('Something Limited')

    const mom = customerWorkingDayMom(items, '2026-10', '2026-10-18')
    expect(mom.bars.map((bar) => bar.name)).toEqual(['CTM', 'Something', 'Something Limited'])
    expect(mom.bars.find((bar) => bar.name === 'CTM')).toMatchObject({
      current: 150,
      prior: 40,
      asp: 150 / 4,
      priorAsp: 40 / 6,
    })
    expect(uniqueCustomers(items)).toBe(3)
    expect(followUpAccounts(items, '2026-10', '2026-10-18', 'Aaron Chang')).toEqual([])

    const priorOnly = [
      line('2026-09-02', 50, 'CTM Limited', { invoice: 'only-ltd' }),
      line('2026-09-04', 20, '澳門電訊股份有限公司', { invoice: 'only-zh' }),
      line('2026-09-04', 7, 'Something Limited', { invoice: 'only-some' }),
    ]
    expect(followUpAccounts(priorOnly, '2026-10', '2026-10-18', 'Aaron Chang')).toEqual([
      { name: 'CTM', priorMonth: 70, priorWindow: 70 },
      { name: 'Something Limited', priorMonth: 7, priorWindow: 7 },
    ])
    expect(WGAL_PARTNER_ALIASES['澳門電訊股份有限公司']).toBe('CTM')
  })

  it('groups the full Coweasy Vision and Aeon names with the short dashboard labels', () => {
    const vision = '駿業電腦用品公司 Vision computer'
    const aeon = 'Aeon Store (Hong Kong) Co. Limited 永旺 (香港) 百貨有限公司'
    const items = [
      line('2026-10-06', 40, 'Vision', { invoice: 'v1' }),
      line('2026-10-08', 60, vision, { invoice: 'v2' }),
      line('2026-10-09', 15, 'Aeon', { invoice: 'a1' }),
      line('2026-10-10', 25, aeon, { invoice: 'a2' }),
      line('2026-01-15', 7, vision, { invoice: 'v0' }),
    ]
    const named = canonicalizeCustomers(items)
    expect(named.filter((row) => row.customer === 'Vision').map((row) => row.invoice).sort()).toEqual([
      'v0',
      'v1',
      'v2',
    ])
    expect(named.filter((row) => row.customer === 'Aeon')).toHaveLength(2)
    const mom = customerWorkingDayMom(items, '2026-10', '2026-10-18')
    const visionBar = mom.bars.find((bar) => bar.name === 'Vision')
    const aeonBar = mom.bars.find((bar) => bar.name === 'Aeon')
    expect(visionBar?.current).toBe(100)
    expect(aeonBar?.current).toBe(40)
    expect(mom.bars.filter((bar) => bar.name === vision || bar.name === aeon)).toEqual([])
    const year = yearTopCustomers(items, yearStretch('2026-11-30'))
    expect(year.find((row) => row.name === 'Vision')).toEqual({ name: 'Vision', current: 107, prior: 0 })
    expect(year.find((row) => row.name === 'Aeon')).toEqual({ name: 'Aeon', current: 40, prior: 0 })
    expect(year.some((row) => row.name === vision || row.name === aeon)).toBe(false)
  })

  it('finds either YOHO spelling from search and leaves the wGAL map in place', () => {
    const items = [
      line('2026-10-12', 10, 'YOHO友和', { invoice: 'g' }),
      line('2026-10-12', 20, 'YOHO 友和', { invoice: 's' }),
      line('2026-10-12', 5, 'Vision', { invoice: 'v' }),
    ]
    const filters = { weekKey: '2026-W42', salesperson: 'all', department: 'all', query: 'YOHO友和' }
    expect(filterItems(items, filters).map((row) => row.invoice).sort()).toEqual(['g', 's'])
    expect(filterItems(items, { ...filters, query: 'YOHO 友和' }).map((row) => row.invoice).sort()).toEqual([
      'g',
      's',
    ])
    expect(filterItems(items, { ...filters, query: 'CTM' })).toEqual([])
    expect(WGAL_PARTNER_ALIASES['駿業電腦用品公司 Vision computer']).toBe('Vision')
    expect(WGAL_PARTNER_ALIASES['YOHO友和']).toBe('YOHO友和')
  })

  it('combines seeded YOHO on 2026-W42 into one customer with both windows', () => {
    const payload = JSON.parse(readFileSync('public/data/sales-line-items.json', 'utf8')) as SalesPayload
    const through = '2026-10-18'
    const priorEnd = '2026-09-15'
    const aaronItems = payload.lineItems.filter((row) => row.salesperson === 'Aaron Chang')
    const mom = customerWorkingDayMom(aaronItems, '2026-10', through, 50)
    const yohoBars = mom.bars.filter((bar) => customerMatchKey(bar.name) === customerMatchKey('YOHO友和'))
    expect(yohoBars).toHaveLength(1)
    expect(yohoBars[0]?.name).toBe('YOHO 友和')
    const team = customerWorkingDayMom(payload.lineItems, '2026-10', through, 500)
    expect(team.bars.filter((bar) => customerMatchKey(bar.name) === customerMatchKey('YOHO友和'))).toHaveLength(1)

    const windowTotal = (start: string, end: string) =>
      payload.lineItems
        .filter(
          (row) =>
            row.customer != null &&
            customerMatchKey(row.customer) === customerMatchKey('YOHO友和') &&
            row.date != null &&
            row.date >= start &&
            row.date <= end,
        )
        .reduce((sum, row) => sum + row.totalAmount, 0)

    expect(yohoBars[0]?.current).toBeCloseTo(windowTotal('2026-10-01', through), 6)
    expect(yohoBars[0]?.prior).toBeCloseTo(windowTotal('2026-09-01', priorEnd), 6)
    expect(yohoBars[0]?.current).toBeCloseTo(9077.92, 6)
    expect(yohoBars[0]?.prior).toBeCloseTo(78162.3, 6)

    const aaron = followUpAccounts(payload.lineItems, '2026-10', through, 'Aaron Chang')
    expect(aaron?.some((account) => customerMatchKey(account.name) === customerMatchKey('YOHO友和'))).toBe(false)

    const kelvinItems = payload.lineItems.filter((row) => row.salesperson === 'Kelvin Lai')
    const kelvinMom = customerWorkingDayMom(kelvinItems, '2026-10', through, 50)
    const ctmBars = kelvinMom.bars.filter((bar) => customerMatchKey(bar.name) === customerMatchKey('CTM'))
    expect(ctmBars).toHaveLength(1)
    expect(ctmBars[0]?.name).toBe('CTM')
    expect(ctmBars[0]?.current).toBeCloseTo(90450, 6)
    expect(ctmBars[0]?.prior).toBeCloseTo(332790, 6)
    expect(team.bars.filter((bar) => customerMatchKey(bar.name) === customerMatchKey('CTM'))).toHaveLength(1)
    expect(team.bars.some((bar) => bar.name === 'CTM Limited' || bar.name === '澳門電訊股份有限公司')).toBe(false)
    const kelvinChase = followUpAccounts(payload.lineItems, '2026-10', through, 'Kelvin Lai')
    expect(kelvinChase?.some((account) => customerMatchKey(account.name) === customerMatchKey('CTM'))).toBe(false)
  })

  it('drops 星馳通訊器材 and 星馳通訊 from totals, top customers, and follow up', () => {
    const items = [
      line('2026-10-06', 100, '星馳通訊器材', { invoice: 'bad', quantity: 2, salesperson: 'Aaron Chang' }),
      line('2026-09-20', 80, '星馳 通訊器材', { invoice: 'bad-space', salesperson: 'Aaron Chang' }),
      line('2026-09-22', 70, '星馳\u200B通訊器材有限公司', { invoice: 'bad-suffix', salesperson: 'Aaron Chang' }),
      line('2026-09-18', 60, '星馳通訊', { invoice: 'short', salesperson: 'Aaron Chang' }),
      line('2026-10-06', 50, '星馳數碼', { invoice: 'similar', quantity: 1, salesperson: 'Aaron Chang' }),
      line('2026-10-06', 40, 'Harbour', { invoice: 'keep', quantity: 4, salesperson: 'Aaron Chang' }),
      line('2026-09-02', 30, 'Harbour', { invoice: 'keep-prior', quantity: 3, salesperson: 'Aaron Chang' }),
    ]
    expect(isExcludedCustomer('星馳通訊器材')).toBe(true)
    expect(isExcludedCustomer('星馳\u3000通訊器材')).toBe(true)
    expect(isExcludedCustomer('星馳\u200B通訊器材有限公司')).toBe(true)
    expect(isExcludedCustomer('星馳通訊器材股份有限公司')).toBe(true)
    expect(isExcludedCustomer('星馳通訊')).toBe(true)
    expect(isExcludedCustomer('星馳 通訊')).toBe(true)
    expect(isExcludedCustomer('星馳通訊有限公司')).toBe(true)
    expect(isExcludedCustomer('星馳數碼')).toBe(false)
    expect(isExcludedCustomer('Harbour')).toBe(false)

    const kept = canonicalizeCustomers(items)
    expect(kept.map((row) => row.invoice)).toEqual(['similar', 'keep', 'keep-prior'])
    expect(sumRevenue(kept)).toBe(120)
    expect(monthlyTotals(kept).find((month) => month.monthKey === '2026-10')?.revenue).toBe(90)
    expect(asp(kept.filter((row) => row.date?.startsWith('2026-10')))).toBe(90 / 5)
    expect(groupBy(kept, (row) => row.customer).map((row) => row.name)).toEqual(['Harbour', '星馳數碼'])

    const mom = customerWorkingDayMom(items, '2026-10', '2026-10-18')
    expect(mom.bars.map((bar) => bar.name)).toEqual(['星馳數碼', 'Harbour'])
    expect(mom.bars.find((bar) => bar.name === 'Harbour')).toMatchObject({ current: 40, prior: 30 })
    const chase = followUpAccounts(items, '2026-10', '2026-10-18', 'Aaron Chang')
    expect(chase?.some((account) => isExcludedCustomer(account.name))).toBe(false)
    expect(chase?.some((account) => account.name.includes('星馳通訊'))).toBe(false)
    expect(chase).toEqual([])

    const loaded = ingestRecords([
      {
        date: '2026-10-06',
        totalAmount: 10,
        customer: '星馳通訊器材有限公司',
        invoice: 'X',
        salesperson: 'Aaron Chang',
      },
      {
        date: '2026-10-06',
        totalAmount: 12,
        customer: '星馳通訊',
        invoice: 'S',
        salesperson: 'Aaron Chang',
      },
      {
        date: '2026-10-06',
        totalAmount: 20,
        customer: 'Harbour',
        invoice: 'H',
        salesperson: 'Aaron Chang',
      },
    ])
    expect(loaded.lineItems.map((row) => row.invoice)).toEqual(['H'])

    const merged = mergeImportedItems(
      [
        line('2026-10-01', 5, '星馳通訊器材', { invoice: 'OLD' }),
        line('2026-10-02', 15, 'Harbour', { invoice: 'KEEP' }),
      ],
      [line('2026-10-03', 8, '星馳 通訊器材', { invoice: 'NEW' })],
      'merge',
    )
    expect(merged.lineItems.map((row) => row.invoice)).toEqual(['KEEP'])
    const replaced = mergeImportedItems(
      [line('2026-10-02', 15, 'Harbour', { invoice: 'KEEP' })],
      [
        line('2026-10-04', 9, '星馳通訊器材', { invoice: 'DROP' }),
        line('2026-10-04', 11, 'Harbour', { invoice: 'STAY' }),
      ],
      'replace',
    )
    expect(replaced.lineItems.map((row) => row.invoice)).toEqual(['STAY'])
  })

  it('keeps 星馳通訊器材有限公司 off Follow up when the label reads 星馳通訊器材', () => {
    const stored = '星馳通訊器材有限公司'
    expect(displayCustomer(stored)).toBe('星馳通訊器材')
    const chase = followUpAccounts(
      [
        line('2026-09-04', 80, stored, { invoice: 'legal', salesperson: 'Aaron Chang' }),
        line('2026-09-04', 30, 'Harbour', { invoice: 'keep', salesperson: 'Aaron Chang' }),
      ],
      '2026-10',
      '2026-10-18',
      'Aaron Chang',
    )
    expect(chase?.map((account) => displayCustomer(account.name))).toEqual(['Harbour'])
  })
})
