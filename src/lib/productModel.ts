import { KINGDEE_MODEL_SEED } from './kingdeeModelSeed'

type ModelLine = {
  source: string
  sku: string | null
  productModel: string | null
}

/**
 * Chart group for a stock code.
 * Exact Code → 产品型号 wins, including the two pairs that are not prefixes.
 * Otherwise the longest known 产品型号 that the code starts with.
 * No match leaves the code itself. This does not strip a color letter on its own.
 */
export function resolveProductModel(sku: string, exact: ReadonlyMap<string, string>): string {
  const code = sku.trim()
  if (!code) return code
  const direct = exact.get(code)
  if (direct) return direct
  let best = ''
  for (const model of new Set(exact.values())) {
    if (!model || model.length <= best.length) continue
    if (code.startsWith(model) && code.length > model.length) best = model
  }
  return best || code
}

/** November seed, then Kingdee lines already in the working set. Coweasy rows are not a source. */
export function productModelMap(lines: readonly ModelLine[]): Map<string, string> {
  const exact = new Map<string, string>(Object.entries(KINGDEE_MODEL_SEED))
  for (const row of lines) {
    if (row.source === 'coweasy' || !row.sku || !row.productModel) continue
    exact.set(row.sku, row.productModel)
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
