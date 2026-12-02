import { describe, expect, it } from 'vitest'
import { mergeImportedItems } from './ingest'
import { KINGDEE_MODEL_SEED } from './kingdeeModelSeed'
import { productModelMap, resolveProductModel } from './productModel'
import type { LineItem } from './types'

const seed = new Map(Object.entries(KINGDEE_MODEL_SEED))

function line(sku: string, productModel: string | null, source = 'import'): LineItem {
  return {
    source,
    invoice: `INV-${sku}`,
    tradingPartner: null,
    customer: 'Harbour',
    date: '2026-11-02',
    year: '2026',
    month: 'November',
    week: 45,
    day: 'Monday',
    department: 'Galaxy',
    salesperson: 'Aaron Chang',
    sku,
    productModel,
    category: null,
    quantity: 1,
    unitPrice: 10,
    totalAmount: 10,
    productName: null,
    customerCode: null,
  }
}

describe('Kingdee product model map', () => {
  it('matches the November pairs, including the two that are not prefixes', () => {
    expect(seed.size).toBe(436)
    expect(resolveProductModel('CM22L', seed)).toBe('CM22')
    expect(resolveProductModel('CM22E', seed)).toBe('CM22')
    expect(resolveProductModel('US18AUKB', seed)).toBe('US18A')
    expect(resolveProductModel('US18AUKE', seed)).toBe('US18A')
    expect(resolveProductModel('US18AUKW', seed)).toBe('US18A')
    expect(resolveProductModel('US18UKW', seed)).toBe('US18UK')
    expect(resolveProductModel('IP132HKW', seed)).toBe('IP132')
    expect(resolveProductModel('IP132HKD', seed)).toBe('IP132')
    expect(resolveProductModel('US6UKW', seed)).toBe('US6UK')
    expect(resolveProductModel('AP7SAUKW', seed)).toBe('AP7SAUK')
    expect(resolveProductModel('KH21D', seed)).toBe('KH20')
    expect(resolveProductModel('MFAP26XLY', seed)).toBe('MRAP26XL')
    expect(resolveProductModel('AP13LX', seed)).toBe('AP13LX')
    expect(resolveProductModel('AP6SLX', seed)).toBe('AP6SLX')
  })

  it('joins an unlisted color only onto the longest known model', () => {
    expect(resolveProductModel('US18UKE', seed)).toBe('US18UK')
    const partial = new Map<string, string>([
      ['US18AUKW', 'US18A'],
      ['OTHER', 'US18'],
    ])
    expect(resolveProductModel('US18AUKE', partial)).toBe('US18A')
    const kh = new Map<string, string>([['KH20D', 'KH20']])
    expect(resolveProductModel('KH21D', kh)).toBe('KH21D')
  })

  it('leaves a code with no exact or prefix match as itself', () => {
    expect(resolveProductModel('0001', seed)).toBe('0001')
    expect(resolveProductModel('0001', new Map())).toBe('0001')
  })

  it('lets a Kingdee line in the working set override and extend the seed', () => {
    const map = productModelMap([
      line('US18UKE', 'US18UK', 'import'),
      line('US18UKW', 'SHOULD-NOT-USE', 'coweasy'),
      line('FRESH1', 'FRESH', 'import'),
    ])
    expect(map.get('KH21D')).toBe('KH20')
    expect(map.get('US18UKE')).toBe('US18UK')
    expect(map.get('US18UKW')).toBe('US18UK')
    expect(map.get('FRESH1')).toBe('FRESH')
    expect(resolveProductModel('FRESH1W', map)).toBe('FRESH')

    const coweasy = { ...line('ZZZ9X', 'ZZZ9X', 'coweasy'), invoice: 'COW-1' }
    const kingdee = { ...line('ZZZ9X', 'ZZZ', 'import'), invoice: 'KD-1' }
    const merged = mergeImportedItems([kingdee], [coweasy], 'merge')
    expect(merged.lineItems.find((row) => row.source === 'coweasy')?.productModel).toBe('ZZZ')
  })
})
