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
 * Sheet corrections for a wrong 产品型号.
 * KH21D is KH21, and KH20 stays its own model.
 * KH20BR is KH20. Kingdee stored that color as KH20B.
 * MFAP26XLY is MFAP26XL.
 */
const NAMED_MODEL_CORRECTIONS: Readonly<Record<string, string>> = {
  KH21D: 'KH21',
  KH20BR: 'KH20',
  MFAP26XLY: 'MFAP26XL',
}

/** Normalize a Kingdee 产品型号 before it is stored or used as a lookup. */
export function correctProductModel(code: string, rawModel: string): string {
  return NAMED_MODEL_CORRECTIONS[code] ?? dropRegionCode(rawModel)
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
  const named = NAMED_MODEL_CORRECTIONS[code]
  const direct = exact.get(code)
  if (direct) return named ?? dropRegionCode(direct)
  let best = ''
  for (const model of exact.values()) {
    const corrected = dropRegionCode(model)
    if (!corrected || corrected.length <= best.length) continue
    if (code.startsWith(corrected) && code.length > corrected.length) best = corrected
  }
  return named ?? (best || code)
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
