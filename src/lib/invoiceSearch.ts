import { formatMoney, shortName } from './aggregates'
import { invoiceChoices } from './deleteInvoice'
import type { LineItem } from './types'

export type InvoiceSearchRow = {
  invoice: string
  date: string | null
  customer: string | null
  salesperson: string | null
  lines: number
  totalAmount: number
}

/** One row per invoice among the lines the dashboard query already kept. */
export function invoiceSearchRows(lines: LineItem[]): InvoiceSearchRow[] {
  return invoiceChoices(lines).map((choice) => ({
    invoice: choice.invoice,
    date: choice.date,
    customer: choice.customer,
    salesperson: choice.salesperson,
    lines: choice.lines,
    totalAmount: choice.totalAmount,
  }))
}

export function invoiceSearchMeta(row: InvoiceSearchRow): string {
  return [row.date, row.invoice, row.salesperson ? shortName(row.salesperson) : null]
    .filter(Boolean)
    .join(' · ')
}

export function invoiceSearchAmount(row: InvoiceSearchRow): string {
  return formatMoney(row.totalAmount)
}
