import { displayCustomer, formatMoney, shortName } from './aggregates'
import type { LineItem } from './types'

export type InvoiceSearchRow = {
  invoice: string
  date: string | null
  customer: string | null
  salesperson: string | null
  lines: number
  totalAmount: number
}

function joined(values: Set<string>): string | null {
  const list = [...values]
  if (list.length === 0) return null
  if (list.length === 1) return list[0]
  return list.sort((a, b) => a.localeCompare(b)).join(', ')
}

/** One row per invoice among the lines the dashboard query already kept. */
export function invoiceSearchRows(lines: LineItem[]): InvoiceSearchRow[] {
  const map = new Map<
    string,
    InvoiceSearchRow & { dates: Set<string>; customers: Set<string>; reps: Set<string> }
  >()
  for (const row of lines) {
    const invoice = row.invoice.trim()
    if (!invoice) continue
    let cur = map.get(invoice)
    if (!cur) {
      cur = {
        invoice: row.invoice,
        date: row.date,
        customer: row.customer ? displayCustomer(row.customer) : null,
        salesperson: row.salesperson,
        lines: 0,
        totalAmount: 0,
        dates: new Set(),
        customers: new Set(),
        reps: new Set(),
      }
      map.set(invoice, cur)
    }
    cur.lines += 1
    cur.totalAmount += row.totalAmount || 0
    if (row.date) cur.dates.add(row.date)
    if (row.customer) cur.customers.add(displayCustomer(row.customer))
    if (row.salesperson) cur.reps.add(row.salesperson)
  }
  return [...map.values()]
    .map((cur) => ({
      invoice: cur.invoice,
      date: [...cur.dates].sort()[0] ?? cur.date,
      customer: joined(cur.customers),
      salesperson: joined(cur.reps),
      lines: cur.lines,
      totalAmount: cur.totalAmount,
    }))
    .sort((a, b) => {
      const dateCmp = (b.date ?? '').localeCompare(a.date ?? '')
      if (dateCmp !== 0) return dateCmp
      return a.invoice.localeCompare(b.invoice)
    })
}

export function invoiceSearchMeta(row: InvoiceSearchRow): string {
  return [row.date, row.invoice, row.salesperson ? shortName(row.salesperson) : null]
    .filter(Boolean)
    .join(' · ')
}

export function invoiceSearchAmount(row: InvoiceSearchRow): string {
  return formatMoney(row.totalAmount)
}
