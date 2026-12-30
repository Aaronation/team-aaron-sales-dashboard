import {
  DEFAULT_SPLITS,
  addMonthsClamped,
  displayCustomer,
  formatCompactMoney,
  formatMonthShort,
  canonicalRosterName,
  isCurrentSalesperson,
  pctDelta,
  sameSalesperson,
  shortName,
} from './aggregates'
import { canonicalizeCustomers, customerMatchKey } from './partnerAliases'
import type { LineItem } from './types'

export type ReviewGrain = 'week' | 'month' | 'year'

export const REVIEW_GRAINS = ['week', 'month', 'year'] as const

/** Session default. The grain is not part of the saved review filters. */
export function initialReviewGrain(): ReviewGrain {
  return 'week'
}

export function reviewGrainLabel(grain: ReviewGrain): string {
  switch (grain) {
    case 'week':
      return 'Week'
    case 'month':
      return 'Month'
    case 'year':
      return 'Year'
    default: {
      const neverGrain: never = grain
      return neverGrain
    }
  }
}

export type YearStretch = {
  throughDate: string
  thisYear: number
  priorYear: number
  thisStart: string
  thisEnd: string
  priorStart: string
  priorEnd: string
}

/** This year-to-date through `throughDate`, and the same month-day stretch last year. */
export function yearStretch(throughDate: string): YearStretch {
  const priorEnd = addMonthsClamped(throughDate, -12)
  return {
    throughDate,
    thisYear: Number(throughDate.slice(0, 4)),
    priorYear: Number(priorEnd.slice(0, 4)),
    thisStart: `${throughDate.slice(0, 4)}-01-01`,
    thisEnd: throughDate,
    priorStart: `${priorEnd.slice(0, 4)}-01-01`,
    priorEnd,
  }
}

export type YearTotals = {
  current: number
  prior: number
  delta: number
  deltaPct: number | null
}

export type YearMonthPoint = {
  monthKey: string
  label: string
  current: number
  prior: number
}

export type YearCustomerRow = {
  name: string
  current: number
  prior: number
}

export type YearCustomerOption = YearCustomerRow

export type YearRepRow = {
  id: string
  name: string
  current: number
  prior: number
  former: boolean
}

export type YearFollowUpAccount = {
  name: string
  /** This year-to-date through the cutoff. */
  current: number
  /** Last year’s same year-to-date window. */
  windowAmount: number
  /** Last year’s same window minus this year. The list is ranked by this. */
  gap: number
}

export const YEAR_FOLLOW_UP_LIMIT = 10

/** Distinct invoices in this year’s year-to-date window. Last year’s stretch is not included. */
export function yearToDateInvoiceCount(items: LineItem[], stretch: YearStretch): number {
  const invoices = new Set<string>()
  for (const row of items) {
    if (!row.invoice || !row.date) continue
    if (row.date < stretch.thisStart || row.date > stretch.thisEnd) continue
    invoices.add(row.invoice)
  }
  return invoices.size
}

function inRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end
}

type YearSide = 'current' | 'prior'

function sideFor(date: string, stretch: YearStretch): YearSide | null {
  if (inRange(date, stretch.thisStart, stretch.thisEnd)) return 'current'
  if (inRange(date, stretch.priorStart, stretch.priorEnd)) return 'prior'
  return null
}

export function yearTotals(items: LineItem[], stretch: YearStretch): YearTotals {
  const named = canonicalizeCustomers(items)
  let current = 0
  let prior = 0
  for (const row of named) {
    if (!row.date) continue
    const side = sideFor(row.date, stretch)
    if (side === 'current') current += row.totalAmount || 0
    else if (side === 'prior') prior += row.totalAmount || 0
  }
  return {
    current,
    prior,
    delta: current - prior,
    deltaPct: pctDelta(current, prior),
  }
}

/** January through the cutoff month. Earlier months are whole. The last month stops on the cutoff. */
export function yearMonthSeries(items: LineItem[], stretch: YearStretch): YearMonthPoint[] {
  const named = canonicalizeCustomers(items)
  const lastMonth = Number(stretch.thisEnd.slice(5, 7))
  const current = Array.from({ length: lastMonth }, () => 0)
  const prior = Array.from({ length: lastMonth }, () => 0)
  for (const row of named) {
    if (!row.date) continue
    const month = Number(row.date.slice(5, 7))
    if (month < 1 || month > lastMonth) continue
    const side = sideFor(row.date, stretch)
    const amount = row.totalAmount || 0
    if (side === 'current' && row.date.slice(0, 4) === String(stretch.thisYear)) current[month - 1] += amount
    else if (side === 'prior' && row.date.slice(0, 4) === String(stretch.priorYear)) prior[month - 1] += amount
  }
  return current.map((amount, index) => {
    const monthKey = `${stretch.thisYear}-${String(index + 1).padStart(2, '0')}`
    return {
      monthKey,
      label: formatMonthShort(monthKey),
      current: amount,
      prior: prior[index] ?? 0,
    }
  })
}

/** Customers with sell-out in this stretch or the same stretch last year, highest this year first. */
export function yearCustomerOptions(items: LineItem[], stretch: YearStretch): YearCustomerOption[] {
  const named = canonicalizeCustomers(items)
  const current = new Map<string, number>()
  const prior = new Map<string, number>()
  for (const row of named) {
    if (!row.date || !row.customer) continue
    const side = sideFor(row.date, stretch)
    if (side === 'current') current.set(row.customer, (current.get(row.customer) ?? 0) + (row.totalAmount || 0))
    else if (side === 'prior') prior.set(row.customer, (prior.get(row.customer) ?? 0) + (row.totalAmount || 0))
  }
  return [...new Set([...current.keys(), ...prior.keys()])]
    .map((name) => ({ name, current: current.get(name) ?? 0, prior: prior.get(name) ?? 0 }))
    .filter((row) => row.current > 0 || row.prior > 0)
    .sort((a, b) => b.current - a.current || a.name.localeCompare(b.name))
}

/** True when the query matches the customer’s identity key or its display name. */
export function customerMatchesQuery(query: string, name: string): boolean {
  const text = query.trim()
  if (!text) return true
  const queryKey = customerMatchKey(text)
  const nameKey = customerMatchKey(name)
  if (queryKey && nameKey.includes(queryKey)) return true
  if (name.toLowerCase().includes(text.toLowerCase())) return true
  const shown = displayCustomer(name).toLowerCase()
  return shown !== name.toLowerCase() && shown.includes(text.toLowerCase())
}

/** Lines for one customer, including wGAL and named aliases that share its key. */
export function yearCustomerLines(items: LineItem[], customer: string): LineItem[] {
  const key = customerMatchKey(customer)
  if (!key) return []
  return items.filter((row) => row.customer != null && customerMatchKey(row.customer) === key)
}

/**
 * This year’s year-to-date customers, highest first.
 * A customer with nothing in this window is left off, even if last year was large.
 */
export function yearTopCustomers(items: LineItem[], stretch: YearStretch, limit = 10): YearCustomerRow[] {
  const named = canonicalizeCustomers(items)
  const current = new Map<string, number>()
  const prior = new Map<string, number>()
  for (const row of named) {
    if (!row.date || !row.customer) continue
    const side = sideFor(row.date, stretch)
    if (side === 'current') current.set(row.customer, (current.get(row.customer) ?? 0) + (row.totalAmount || 0))
    else if (side === 'prior') prior.set(row.customer, (prior.get(row.customer) ?? 0) + (row.totalAmount || 0))
  }
  return [...current.entries()]
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name, amount]) => ({ name, current: amount, prior: prior.get(name) ?? 0 }))
}

/**
 * Year-to-date by salesperson.
 * On All, roster reps stay in roster order and everyone else is one Former salesperson row.
 * A selected rep is that rep only.
 */
export function yearSalespersonRows(items: LineItem[], stretch: YearStretch, salesperson: string): YearRepRow[] {
  const named = canonicalizeCustomers(items)
  const totals = new Map<string, { current: number; prior: number }>()
  for (const row of named) {
    if (!row.date) continue
    const side = sideFor(row.date, stretch)
    if (!side) continue
    const name = canonicalRosterName(row.salesperson) || 'Unassigned'
    if (!sameSalesperson(name, salesperson)) continue
    const cell = totals.get(name) ?? { current: 0, prior: 0 }
    cell[side] += row.totalAmount || 0
    totals.set(name, cell)
  }

  if (salesperson !== 'all') {
    const cell = totals.get(salesperson) ?? { current: 0, prior: 0 }
    return [
      {
        id: salesperson,
        name: shortName(salesperson),
        current: cell.current,
        prior: cell.prior,
        former: false,
      },
    ]
  }

  const rows: YearRepRow[] = []
  for (const name of Object.keys(DEFAULT_SPLITS)) {
    const cell = totals.get(name)
    if (!cell || (cell.current === 0 && cell.prior === 0)) continue
    rows.push({
      id: name,
      name: shortName(name),
      current: cell.current,
      prior: cell.prior,
      former: false,
    })
  }
  let formerCurrent = 0
  let formerPrior = 0
  for (const [name, cell] of totals) {
    if (isCurrentSalesperson(name)) continue
    formerCurrent += cell.current
    formerPrior += cell.prior
  }
  if (formerCurrent !== 0 || formerPrior !== 0) {
    rows.push({
      id: 'former',
      name: 'Former salesperson',
      current: formerCurrent,
      prior: formerPrior,
      former: true,
    })
  }
  return rows
}

function rankYearFollowUp(
  current: Map<string, number>,
  priorWindow: Map<string, number>,
): YearFollowUpAccount[] {
  const names = new Set([...current.keys(), ...priorWindow.keys()])
  return [...names]
    .map((name) => {
      const thisYear = current.get(name) ?? 0
      const lastYear = priorWindow.get(name) ?? 0
      return { name, current: thisYear, windowAmount: lastYear, gap: lastYear - thisYear }
    })
    .filter((row) => row.gap > 0)
    .sort((a, b) => b.gap - a.gap || a.name.localeCompare(b.name))
    .slice(0, YEAR_FOLLOW_UP_LIMIT)
}

/**
 * Top 10 customers still behind last year’s same year-to-date, for one salesperson.
 * A customer with some sales this year stays on the list while this year is lower.
 * Ranked by the gap, largest first. `salesperson === 'all'` returns null.
 */
export function yearFollowUpAccounts(
  items: LineItem[],
  stretch: YearStretch,
  salesperson: string,
): YearFollowUpAccount[] | null {
  if (salesperson === 'all') return null
  const named = canonicalizeCustomers(items)
  const current = new Map<string, number>()
  const windowTotals = new Map<string, number>()
  for (const row of named) {
    if (!row.date || !row.customer || !sameSalesperson(row.salesperson, salesperson)) continue
    const amount = row.totalAmount || 0
    if (inRange(row.date, stretch.thisStart, stretch.thisEnd)) {
      current.set(row.customer, (current.get(row.customer) ?? 0) + amount)
    }
    if (inRange(row.date, stretch.priorStart, stretch.priorEnd)) {
      windowTotals.set(row.customer, (windowTotals.get(row.customer) ?? 0) + amount)
    }
  }
  return rankYearFollowUp(current, windowTotals)
}

export type YearSummary = {
  totals: YearTotals
  months: YearMonthPoint[]
  customers: YearCustomerRow[]
  reps: YearRepRow[]
  followUp: YearFollowUpAccount[] | null
}

/**
 * Year scorecard in one walk. Totals and months use every line passed in.
 * Top customers, the rep row, and Follow up use the selected salesperson.
 * Aaron, Kelvin, and Kenny match the short Coweasy names.
 */
export function yearSummaryFor(items: LineItem[], stretch: YearStretch, salesperson: string): YearSummary {
  const named = canonicalizeCustomers(items)
  const lastMonth = Number(stretch.thisEnd.slice(5, 7))
  const thisYear = String(stretch.thisYear)
  const priorYear = String(stretch.priorYear)
  let current = 0
  let prior = 0
  const currentMonths = Array.from({ length: lastMonth }, () => 0)
  const priorMonths = Array.from({ length: lastMonth }, () => 0)
  const customerCurrent = new Map<string, number>()
  const customerPrior = new Map<string, number>()
  const repTotals = new Map<string, { current: number; prior: number }>()
  const followCurrent = salesperson === 'all' ? null : new Map<string, number>()
  const followWindow = salesperson === 'all' ? null : new Map<string, number>()

  for (const row of named) {
    if (!row.date) continue
    const amount = row.totalAmount || 0
    const side = sideFor(row.date, stretch)
    if (side === 'current') current += amount
    else if (side === 'prior') prior += amount
    if (side) {
      const month = Number(row.date.slice(5, 7))
      if (month >= 1 && month <= lastMonth) {
        const year = row.date.slice(0, 4)
        if (side === 'current' && year === thisYear) currentMonths[month - 1] += amount
        else if (side === 'prior' && year === priorYear) priorMonths[month - 1] += amount
      }
      const name = canonicalRosterName(row.salesperson) || 'Unassigned'
      if (sameSalesperson(name, salesperson)) {
        const cell = repTotals.get(name) ?? { current: 0, prior: 0 }
        cell[side] += amount
        repTotals.set(name, cell)
      }
    }
    const inRep = sameSalesperson(row.salesperson, salesperson)
    if (row.customer && inRep) {
      if (side === 'current') {
        customerCurrent.set(row.customer, (customerCurrent.get(row.customer) ?? 0) + amount)
      } else if (side === 'prior') {
        customerPrior.set(row.customer, (customerPrior.get(row.customer) ?? 0) + amount)
      }
    }
    if (followCurrent && row.customer && inRep) {
      if (inRange(row.date, stretch.thisStart, stretch.thisEnd)) {
        followCurrent.set(row.customer, (followCurrent.get(row.customer) ?? 0) + amount)
      }
      if (inRange(row.date, stretch.priorStart, stretch.priorEnd)) {
        followWindow?.set(row.customer, (followWindow.get(row.customer) ?? 0) + amount)
      }
    }
  }

  const months = currentMonths.map((amount, index) => {
    const monthKey = `${stretch.thisYear}-${String(index + 1).padStart(2, '0')}`
    return {
      monthKey,
      label: formatMonthShort(monthKey),
      current: amount,
      prior: priorMonths[index] ?? 0,
    }
  })
  const customers = [...customerCurrent.entries()]
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([name, amount]) => ({ name, current: amount, prior: customerPrior.get(name) ?? 0 }))

  let reps: YearRepRow[]
  if (salesperson !== 'all') {
    const cell = repTotals.get(salesperson) ?? { current: 0, prior: 0 }
    reps = [
      {
        id: salesperson,
        name: shortName(salesperson),
        current: cell.current,
        prior: cell.prior,
        former: false,
      },
    ]
  } else {
    reps = []
    for (const name of Object.keys(DEFAULT_SPLITS)) {
      const cell = repTotals.get(name)
      if (!cell || (cell.current === 0 && cell.prior === 0)) continue
      reps.push({
        id: name,
        name: shortName(name),
        current: cell.current,
        prior: cell.prior,
        former: false,
      })
    }
    let formerCurrent = 0
    let formerPrior = 0
    for (const [name, cell] of repTotals) {
      if (isCurrentSalesperson(name)) continue
      formerCurrent += cell.current
      formerPrior += cell.prior
    }
    if (formerCurrent !== 0 || formerPrior !== 0) {
      reps.push({
        id: 'former',
        name: 'Former salesperson',
        current: formerCurrent,
        prior: formerPrior,
        former: true,
      })
    }
  }

  const followUp =
    followCurrent == null || followWindow == null ? null : rankYearFollowUp(followCurrent, followWindow)

  return {
    totals: { current, prior, delta: current - prior, deltaPct: pctDelta(current, prior) },
    months,
    customers,
    reps,
    followUp,
  }
}

/**
 * Even ticks for the year chart, from zero through a little above `max`.
 * The labels still go through `formatCompactMoney`, so they stay in thousands.
 */
export function yearAxisTicks(max: number): number[] {
  if (!Number.isFinite(max) || max <= 0) return [0]
  const step = max >= 6_000_000 ? 3_000_000 : max >= 1_500_000 ? 1_500_000 : max >= 400_000 ? 500_000 : 100_000
  const top = Math.ceil((max * 1.08) / step) * step
  const ticks: number[] = []
  for (let value = 0; value <= top; value += step) ticks.push(value)
  return ticks
}

/** True when the working set has a line in that calendar year. Excluded customers do not count. */
export function yearIsInFile(items: LineItem[], year: number): boolean {
  const prefix = `${year}-`
  return canonicalizeCustomers(items).some((row) => row.date != null && row.date.startsWith(prefix))
}

/** January through April of `year`. The Coweasy note treats this stretch separately from the rest of the year. */
export function earlyYearInFile(items: LineItem[], year: number): boolean {
  const start = `${year}-01-01`
  const end = `${year}-04-30`
  return canonicalizeCustomers(items).some((row) => row.date != null && row.date >= start && row.date <= end)
}

export const COWEASY_NOTE_MISSING = '2025 and January–April 2026 figures are not in the app yet.'
export const COWEASY_NOTE_EARLY_ONLY =
  '2025 figures are not in the app yet. January–April 2026 figures are from Coweasy.'
export const COWEASY_NOTE_PRIOR_ONLY =
  'January–April 2026 figures are not in the app yet. 2025 figures are from Coweasy.'
export const COWEASY_NOTE_READY = '2025 and January–April 2026 figures are from Coweasy.'

type CoweasyPresence = 'neither' | 'early-only' | 'prior-only' | 'both'

function coweasyPresence(priorYear: boolean, earlyYear: boolean): CoweasyPresence {
  if (priorYear && earlyYear) return 'both'
  if (priorYear) return 'prior-only'
  if (earlyYear) return 'early-only'
  return 'neither'
}

function coweasyNoteFor(presence: CoweasyPresence): string {
  switch (presence) {
    case 'neither':
      return COWEASY_NOTE_MISSING
    case 'early-only':
      return COWEASY_NOTE_EARLY_ONLY
    case 'prior-only':
      return COWEASY_NOTE_PRIOR_ONLY
    case 'both':
      return COWEASY_NOTE_READY
    default: {
      const neverPresence: never = presence
      return neverPresence
    }
  }
}

/** Each Coweasy stretch is named on its own when only one of them is in the file. */
export function coweasySourceNote(items: LineItem[]): string {
  return coweasyNoteFor(coweasyPresence(yearIsInFile(items, 2025), earlyYearInFile(items, 2026)))
}

/**
 * Last year’s column. An em dash means that year is not in the file.
 * A real zero, after the year is loaded, stays `$0k`.
 */
export function formatPriorYearMoney(amount: number, priorYearInFile: boolean): string {
  if (!priorYearInFile) return '—'
  return formatCompactMoney(amount)
}

/** Signed compact delta for the year-on-year hint. The thousands match Achieve by month. */
export function formatYearDelta(amount: number): string {
  if (!Number.isFinite(amount)) return '—'
  if (amount > 0) return `+${formatCompactMoney(amount)}`
  return formatCompactMoney(amount)
}
