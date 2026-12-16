import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { mergeImportedItems } from './ingest'
import { KINGDEE_MODEL_SEED } from './kingdeeModelSeed'
import { correctProductModel, productModelMap, resolveProductModel } from './productModel'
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
    expect(resolveProductModel('US18UKW', seed)).toBe('US18')
    expect(resolveProductModel('IP132HKW', seed)).toBe('IP132')
    expect(resolveProductModel('IP132HKD', seed)).toBe('IP132')
    expect(resolveProductModel('BS6HKB', seed)).toBe('BS6')
    expect(resolveProductModel('US6UKW', seed)).toBe('US6')
    expect(resolveProductModel('US6UKE', seed)).toBe('US6')
    expect(resolveProductModel('AP7SAUKW', seed)).toBe('AP7SA')
    expect(resolveProductModel('US20UKW', seed)).toBe('US20')
    expect(resolveProductModel('US20UKSW', seed)).toBe('US20')
    expect(resolveProductModel('US25UKW', seed)).toBe('US25')
    expect(resolveProductModel('US25UKSW', seed)).toBe('US25')
    expect(resolveProductModel('UA18UKGDG', seed)).toBe('UA18GD')
    expect(resolveProductModel('UA18UKGDR', seed)).toBe('UA18GD')
    expect(resolveProductModel('UA21UKGDG', seed)).toBe('UA21GD')
    expect(resolveProductModel('UA21UKW', seed)).toBe('UA21')
    expect(resolveProductModel('KH21D', seed)).toBe('KH21')
    expect(resolveProductModel('KH20D', seed)).toBe('KH20')
    expect(resolveProductModel('KH20L', seed)).toBe('KH20')
    expect(resolveProductModel('KH20M', seed)).toBe('KH20')
    expect(resolveProductModel('KH20BR', seed)).toBe('KH20')
    expect(resolveProductModel('MFAP26XLY', seed)).toBe('MFAP26XL')
    expect(resolveProductModel('MFAP26XLD', seed)).toBe('MFAP26XL')
    expect(resolveProductModel('MFAP26XLR', seed)).toBe('MFAP26XL')
    expect(resolveProductModel('AP13LX', seed)).toBe('AP13LX')
    expect(resolveProductModel('AP6SLX', seed)).toBe('AP6SLX')
  })

  it('joins an unlisted color only onto the longest corrected model', () => {
    expect(resolveProductModel('US18UKE', seed)).toBe('US18')
    const partial = new Map<string, string>([
      ['US18AUKW', 'US18A'],
      ['OTHER', 'US18'],
      ['US18UKW', 'US18UK'],
    ])
    expect(resolveProductModel('US18AUKE', partial)).toBe('US18A')
    expect(resolveProductModel('US18UKE', partial)).toBe('US18')
    const kh = new Map<string, string>([['KH20D', 'KH20']])
    expect(resolveProductModel('KH21D', kh)).toBe('KH21')
    expect(resolveProductModel('KH20D', kh)).toBe('KH20')
    expect(correctProductModel('KH21D', 'KH20')).toBe('KH21')
    expect(correctProductModel('KH20BR', 'KH20B')).toBe('KH20')
    expect(correctProductModel('KH20D', 'KH20')).toBe('KH20')
    expect(correctProductModel('OTHER', 'KH20B')).toBe('KH20B')
    const kh20b = new Map<string, string>([['KH20BR', 'KH20B'], ['KH20D', 'KH20']])
    expect(resolveProductModel('KH20BR', kh20b)).toBe('KH20')
    expect(resolveProductModel('KH20D', kh20b)).toBe('KH20')
    expect(correctProductModel('MFAP26XLY', 'MRAP26XL')).toBe('MFAP26XL')
    expect(correctProductModel('US18UKW', 'US18UK')).toBe('US18')
    expect(correctProductModel('UA18UKGDG', 'UA18UKGD')).toBe('UA18GD')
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
    expect(map.get('KH21D')).toBe('KH21')
    expect(map.get('US18UKE')).toBe('US18')
    expect(map.get('US18UKW')).toBe('US18')
    expect(map.get('FRESH1')).toBe('FRESH')
    expect(resolveProductModel('FRESH1W', map)).toBe('FRESH')

    const coweasy = { ...line('ZZZ9X', 'ZZZ9X', 'coweasy'), invoice: 'COW-1' }
    const kingdee = { ...line('ZZZ9X', 'ZZZ', 'import'), invoice: 'KD-1' }
    const merged = mergeImportedItems([kingdee], [coweasy], 'merge')
    expect(merged.lineItems.find((row) => row.source === 'coweasy')?.productModel).toBe('ZZZ')
  })

  it('applies the same named correction with or without a seed row', () => {
    expect(resolveProductModel('KH21D', new Map())).toBe(correctProductModel('KH21D', 'KH20'))
    expect(resolveProductModel('KH20BR', new Map())).toBe(correctProductModel('KH20BR', 'KH20B'))
    expect(resolveProductModel('MFAP26XLY', new Map())).toBe(correctProductModel('MFAP26XLY', 'MRAP26XL'))
    expect(resolveProductModel('KH21D', new Map())).toBe('KH21')
    expect(resolveProductModel('KH20BR', new Map())).toBe('KH20')
    expect(resolveProductModel('MFAP26XLY', new Map())).toBe('MFAP26XL')
    expect(resolveProductModel('US18UK', new Map())).toBe('US18UK')
    expect(resolveProductModel('0001', new Map())).toBe('0001')
  })

  it('keeps KH21D, KH20BR, and MFAP26XLY in one correction map', () => {
    const source = readFileSync(new URL('./productModel.ts', import.meta.url), 'utf8')
    const correctionIfs = (code: string) => (source.match(new RegExp(`code === '${code}'`, 'g')) ?? []).length
    const once = (entry: string) => (source.match(new RegExp(entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length
    expect(
      correctionIfs('KH21D') + correctionIfs('KH20BR') + correctionIfs('MFAP26XLY'),
      'KH21D, KH20BR, and MFAP26XLY belong in NAMED_MODEL_CORRECTIONS. correctProductModel and resolveProductModel should read that map.',
    ).toBe(0)
    expect(once("KH21D: 'KH21'")).toBe(1)
    expect(once("KH20BR: 'KH20'")).toBe(1)
    expect(once("MFAP26XLY: 'MFAP26XL'")).toBe(1)
  })
})
