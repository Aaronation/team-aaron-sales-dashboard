import { KINGDEE_MODEL_SEED } from './kingdeeModelSeed'

type ModelLine = {
  source: string
  sku: string | null
  productModel: string | null
}

/**
 * UK and HK are region tokens in a 产品型号, including when they sit before a finish code.
 * US18UK → US18, UA18UKGD → UA18GD. A model with neither token is unchanged.
 */
export function dropRegionCode(model: string): string {
  const next = model.replace(/UK/g, '').replace(/HK/g, '')
  return next || model
}

/**
 * Normalize a Kingdee 产品型号 before it is stored or used as a lookup.
 * KH21D joins KH21, KH20BR joins KH20 (Kingdee stored KH20B), and MFAP26XLY joins MFAP26XL.
 */
export function correctProductModel(code: string, rawModel: string): string {
  if (code === 'KH21D') return 'KH21'
  if (code === 'KH20BR') return 'KH20'
  if (code === 'MFAP26XLY') return 'MFAP26XL'
  return dropRegionCode(rawModel)
}

/**
 * Chart group for a stock code.
 * Exact Code → corrected 产品型号 wins.
 * Otherwise the longest known corrected model the code starts with and is longer than.
 * No match leaves the code itself.
 */
export function resolveProductModel(sku: string, exact: ReadonlyMap<string, string>): string {
  const code = sku.trim()
  if (!code) return code
  const direct = exact.get(code)
  if (direct) return correctProductModel(code, direct)
  let best = ''
  for (const model of exact.values()) {
    const corrected = dropRegionCode(model)
    if (!corrected || corrected.length <= best.length) continue
    if (code.startsWith(corrected) && code.length > corrected.length) best = corrected
  }
  if (code === 'KH21D') return 'KH21'
  if (code === 'KH20BR') return 'KH20'
  if (code === 'MFAP26XLY') return 'MFAP26XL'
  return best || code
}

/** November seed after region and bad-row corrections, then Kingdee lines already loaded. */
export function productModelMap(lines: readonly ModelLine[]): Map<string, string> {
  const exact = new Map<string, string>()
  for (const [code, model] of Object.entries(KINGDEE_MODEL_SEED)) {
    exact.set(code, correctProductModel(code, model))
  }
  for (const row of lines) {
    if (row.source === 'coweasy' || !row.sku || !row.productModel) continue
    exact.set(row.sku, correctProductModel(row.sku, row.productModel))
  }
  return exact
}

export function applyCoweasyProductModels<T extends ModelLine>(
  lines: readonly T[],
  learnedFrom: readonly ModelLine[] = lines,
): T[] {
  const exact = productModelMap(learnedFrom)
  return lines.map((row) => {
    if (row.source !== 'coweasy' || !row.sku) return row
    const model = resolveProductModel(row.sku, exact)
    if (model === row.productModel) return row
    return { ...row, productModel: model }
  })
}
