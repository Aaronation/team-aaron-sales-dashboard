import { displayCustomer } from './aggregates'
import { parseFlexibleDate, parseNumber } from './ingest'
import { preferredCustomerName } from './partnerAliases'
import { productModelMap, resolveProductModel } from './productModel'

/**
 * Coweasy “Sales by Customers (WA)” report.
 * Kingdee files do not carry this header set, so they stay on the existing mapper.
 */

const AARON_ROSTER_NAME = 'Aaron Chang'

export type CoweasyTable = {
  records: Record<string, unknown>[]
  warnings: string[]
}

function cellText(value: unknown): string {
  if (value == null || value instanceof Date) return ''
  return String(value).trim()
}

function rowTexts(row: unknown[] | undefined): string[] {
  return (row ?? []).map((value) => cellText(value))
}

function isBlank(cells: string[]): boolean {
  return cells.every((value) => value === '')
}

function isHeaderRow(cells: string[]): boolean {
  return cells.some((value) => value.toLowerCase() === 'customer code')
}

function isCustomerTotal(cells: string[]): boolean {
  return cells.some((value) => /^customer total:?$/i.test(value))
}

function isGrandTotal(cells: string[]): boolean {
  return cells.some((value) => /^total:?$/i.test(value))
}

function isSampleAgent(agent: string): boolean {
  return agent.replace(/\s+/g, ' ').trim().toLowerCase() === '009 sample'
}

/** Trailing bracket such as (HK). The label strip leaves these in place. */
const TRAILING_BRACKET = /\s*[(（][^)）]*[)）]\s*$/u

/** Momax house rows use Inc. Customer labels do not strip Inc. */
const TRAILING_INC = /\s*,?\s*inc\.?\s*$/i

/**
 * Label strip, then a comma it leaves behind `, Ltd`.
 * A result that is not a prefix of this name is ignored, so a legal form
 * in the middle cannot turn another account into the Momax house name.
 * A suffix glued on with no space (`TechnologyLtd`) stays. Labels require a
 * separator, and the Coweasy spelling uses one.
 */
function stripSharedLegalForm(text: string): string {
  const labeled = displayCustomer(text)
  if (labeled === text) return text
  const trimmed = labeled.replace(/,\s*$/, '').trim()
  const compactOriginal = text.replace(/\s+/g, '')
  const compactNext = trimmed.replace(/\s+/g, '')
  if (!compactNext || compactNext.length >= compactOriginal.length) return text
  if (!compactOriginal.startsWith(compactNext)) return text
  return trimmed
}

/** Momax’s own account, including the “Technolgy” typo and a trailing (HK) Ltd. */
export function isMomaxTechnologyCustomer(name: string): boolean {
  let text = name.normalize('NFKC').trim()
  let previous = ''
  while (text && text !== previous) {
    previous = text
    text = text.replace(TRAILING_BRACKET, '').replace(TRAILING_INC, '').trim()
    text = stripSharedLegalForm(text)
  }
  const key = text.replace(/\s+/g, ' ').toLowerCase()
  return key === 'momax technology' || key === 'momax technolgy'
}

function isReturnAccount(account: string): boolean {
  return /return/i.test(account)
}

function storedCustomerName(name: string): string | null {
  const text = name.trim()
  if (!text) return null
  return preferredCustomerName(text) ?? text
}

/** 銷售-各展覽會(一) and later variants such as (二), plus an English Exhibition account. */
export function isExhibitionAccount(account: string): boolean {
  return account.includes('展覽') || account.includes('展览') || /exhibition/i.test(account)
}

function headerMap(row: unknown[] | undefined): Map<string, number> {
  const map = new Map<string, number>()
  rowTexts(row).forEach((header, index) => {
    const key = header.toLowerCase()
    if (key && !map.has(key)) map.set(key, index)
  })
  return map
}

/** Title or header row of a Sales by Customers workbook. */
export function isCoweasyMatrix(rows: unknown[][]): boolean {
  const limit = Math.min(rows.length, 40)
  for (let index = 0; index < limit; index++) {
    const headers = new Set(rowTexts(rows[index]).map((value) => value.toLowerCase()))
    if (
      headers.has('stock code') &&
      headers.has('agent') &&
      headers.has('total(hkd)') &&
      headers.has('date') &&
      headers.has('invoice')
    ) {
      return true
    }
  }
  return false
}

/**
 * Staff code off the front of Agent. Aaron, Kelvin, and Kenny join the current roster.
 * Yan, Davy, and Jovy Lam stay their own names and roll into Former salesperson.
 */
export function coweasySalesperson(agent: string): string | null {
  const stripped = agent.replace(/\s+/g, ' ').trim().replace(/^[A-Za-z]?\d+\s+/, '').trim()
  if (!stripped) return null
  if (/^aaron(?:\s+chang)?$/i.test(stripped)) return AARON_ROSTER_NAME
  if (/^kelvin(?:\s+lai)?$/i.test(stripped)) return 'Kelvin Lai'
  if (/^kenny(?:\s+ma)?$/i.test(stripped)) return 'Kenny Ma'
  if (/^exhibition$/i.test(stripped)) return 'Exhibition'
  return stripped
}

/**
 * Department spelling already on the dashboard, when one label is exactly Galaxy.
 * Galaxy - KA is a different department and is not reused.
 */
export function alignCoweasyDepartment<T extends { source: string; department: string | null }>(
  items: readonly T[],
  existing: readonly (string | null | undefined)[],
): T[] {
  const label = galaxyDepartmentLabel(existing)
  return items.map((row) => (row.source === 'coweasy' ? { ...row, department: label } : row))
}

export function galaxyDepartmentLabel(labels: readonly (string | null | undefined)[]): string {
  const present = new Set<string>()
  for (const label of labels) {
    const text = label?.trim()
    if (text) present.add(text)
  }
  for (const label of present) {
    if (label === 'Galaxy') return label
  }
  for (const label of present) {
    if (label.toLowerCase() === 'galaxy') return label
  }
  return 'Galaxy'
}

export function coweasyRecordsFromMatrix(rows: unknown[][]): CoweasyTable {
  let headerIndex = -1
  const limit = Math.min(rows.length, 40)
  for (let index = 0; index < limit; index++) {
    if (isCoweasyMatrix([rows[index] ?? []])) {
      headerIndex = index
      break
    }
  }
  if (headerIndex < 0) {
    throw new Error('This workbook is not a Coweasy Sales by Customers report.')
  }
  const columns = headerMap(rows[headerIndex])
  const at = (row: unknown[], name: string): unknown => {
    const index = columns.get(name)
    return index == null ? null : row[index]
  }

  const records: Record<string, unknown>[] = []
  const knownModels = productModelMap([])
  let samples = 0
  let momaxHouse = 0
  let otherAccounts = 0
  for (let index = headerIndex + 1; index < rows.length; index++) {
    const row = rows[index] ?? []
    const cells = rowTexts(row)
    if (isBlank(cells) || isHeaderRow(cells) || isCustomerTotal(cells) || isGrandTotal(cells)) continue
    const agent = cellText(at(row, 'agent'))
    if (isSampleAgent(agent)) {
      samples += 1
      continue
    }
    if (isMomaxTechnologyCustomer(cellText(at(row, 'customer name')))) {
      momaxHouse += 1
      continue
    }
    const account = cellText(at(row, 'account'))
    const exhibition = isExhibitionAccount(account)
    if (account !== 'Sales' && !isReturnAccount(account) && !exhibition) {
      otherAccounts += 1
      continue
    }
    const sku = cellText(at(row, 'stock code'))
    records.push({
      source: 'coweasy',
      customerCode: cellText(at(row, 'customer code')) || null,
      customer: storedCustomerName(cellText(at(row, 'customer name'))),
      date: at(row, 'date'),
      invoice: cellText(at(row, 'invoice')) || null,
      department: 'Galaxy',
      salesperson: exhibition ? 'Exhibition' : coweasySalesperson(agent),
      sku: sku || null,
      productName: cellText(at(row, 'stock description')) || null,
      productModel: sku ? resolveProductModel(sku, knownModels) : null,
      quantity: parseNumber(at(row, 'qty')),
      unitPrice: parseNumber(at(row, 'unit price(hkd)')),
      totalAmount: at(row, 'total(hkd)'),
    })
  }

  const warnings: string[] = []
  if (samples > 0) {
    warnings.push(
      `Skipped ${samples} sample line${samples === 1 ? '' : 's'} (Agent 009 sample).`,
    )
  }
  if (momaxHouse > 0) {
    warnings.push(
      `Skipped ${momaxHouse} Momax Technology line${momaxHouse === 1 ? '' : 's'}.`,
    )
  }
  if (otherAccounts > 0) {
    warnings.push(
      `Skipped ${otherAccounts} row${otherAccounts === 1 ? '' : 's'} with an account other than Sales, Sales Return, or exhibition.`,
    )
  }
  if (records.length === 0) {
    throw new Error('The Coweasy report has no sales lines after skipping totals and sample rows.')
  }
  // Dates are checked here so a title that looks like a date does not become a line.
  const unreadable = records.filter((record) => parseFlexibleDate(record.date) == null).length
  if (unreadable === records.length) {
    throw new Error('Coweasy dates could not be read. Expected the Invoice Date column as DD/MM/YYYY.')
  }
  return { records, warnings }
}
