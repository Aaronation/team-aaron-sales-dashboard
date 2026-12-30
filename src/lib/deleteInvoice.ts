import { displayCustomer, shortName } from './aggregates'
import { canonicalizeCustomers, customerMatchKey, preferredCustomerName } from './partnerAliases'
import type { LineItem } from './types'

export type InvoiceChoice = {
  invoice: string
  date: string | null
  customer: string | null
  storedCustomer: string | null
  salesperson: string | null
  lines: number
  quantity: number
  totalAmount: number
}

export type InvoiceDeleteResult = {
  lineItems: LineItem[]
  removed: number
}

const SEARCH_LIMIT = 12

function invoiceNumber(row: LineItem): string | null {
  const invoice = row.invoice.trim()
  return invoice ? row.invoice : null
}

function joined(values: Set<string>): string | null {
  const list = [...values]
  if (list.length === 0) return null
  if (list.length === 1) return list[0]
  return list.sort((a, b) => a.localeCompare(b)).join(', ')
}

function shownCustomer(name: string | null): string | null {
  if (!name) return null
  return displayCustomer(name)
}

/**
 * One choice per invoice number. Identical copies stay counted as separate lines.
 * Customer labels use the same short names as the rest of the dashboard.
 */
export function invoiceChoices(items: LineItem[]): InvoiceChoice[] {
  const canonical = canonicalizeCustomers(items)
  const map = new Map<
    string,
    InvoiceChoice & {
      dates: Set<string>
      customers: Set<string>
      storedCustomers: Set<string>
      reps: Set<string>
    }
  >()
  for (const row of canonical) {
    const invoice = invoiceNumber(row)
    if (!invoice) continue
    let cur = map.get(invoice)
    if (!cur) {
      cur = {
        invoice,
        date: row.date,
        customer: shownCustomer(row.customer),
        storedCustomer: row.customer,
        salesperson: row.salesperson,
        lines: 0,
        quantity: 0,
        totalAmount: 0,
        dates: new Set(),
        customers: new Set(),
        storedCustomers: new Set(),
        reps: new Set(),
      }
      map.set(invoice, cur)
    }
    cur.lines += 1
    cur.quantity += row.quantity || 0
    cur.totalAmount += row.totalAmount || 0
    if (row.date) cur.dates.add(row.date)
    const customer = shownCustomer(row.customer)
    if (customer) cur.customers.add(customer)
    if (row.customer) cur.storedCustomers.add(row.customer)
    if (row.salesperson) cur.reps.add(row.salesperson)
  }
  return [...map.values()]
    .map((cur) => ({
      invoice: cur.invoice,
      date: [...cur.dates].sort()[0] ?? cur.date,
      customer: joined(cur.customers),
      storedCustomer: joined(cur.storedCustomers),
      salesperson: joined(cur.reps),
      lines: cur.lines,
      quantity: cur.quantity,
      totalAmount: cur.totalAmount,
    }))
    .sort((a, b) => {
      const dateCmp = (b.date ?? '').localeCompare(a.date ?? '')
      if (dateCmp !== 0) return dateCmp
      return a.invoice.localeCompare(b.invoice)
    })
}

function customerQueryKeys(query: string): string[] {
  const keys = new Set<string>()
  const direct = customerMatchKey(query)
  if (direct) keys.add(direct)
  const aliased = preferredCustomerName(query)
  if (aliased) {
    const aliasKey = customerMatchKey(aliased)
    if (aliasKey) keys.add(aliasKey)
  }
  return [...keys]
}

function matchesCustomer(query: string, customer: string | null): boolean {
  if (!customer) return false
  const nameKey = customerMatchKey(customer)
  if (!nameKey) return false
  return customerQueryKeys(query).some((key) => nameKey.includes(key))
}

function matchesInvoiceChoice(choice: InvoiceChoice, query: string): boolean {
  const text = query.trim()
  if (!text) return false
  const lower = text.toLowerCase()
  if (choice.invoice.toLowerCase().includes(lower)) return true
  if (choice.date?.includes(text)) return true
  if (choice.salesperson?.toLowerCase().includes(lower)) return true
  if (choice.customer?.toLowerCase().includes(lower)) return true
  if (choice.storedCustomer?.toLowerCase().includes(lower)) return true
  return matchesCustomer(text, choice.storedCustomer ?? choice.customer)
}

/** Empty query shows no invoices. The user types to find one, then picks it. */
export function searchInvoiceChoices(choices: InvoiceChoice[], query: string): InvoiceChoice[] {
  const text = query.trim()
  if (!text) return []
  const exact = text.toLowerCase()
  return choices
    .filter((choice) => matchesInvoiceChoice(choice, text))
    .sort((a, b) => {
      const aExact = a.invoice.toLowerCase() === exact ? 0 : 1
      const bExact = b.invoice.toLowerCase() === exact ? 0 : 1
      if (aExact !== bExact) return aExact - bExact
      const dateCmp = (b.date ?? '').localeCompare(a.date ?? '')
      if (dateCmp !== 0) return dateCmp
      return a.invoice.localeCompare(b.invoice)
    })
    .slice(0, SEARCH_LIMIT)
}

/**
 * Drop every line of one invoice number. Other invoices stay as they are,
 * including identical copies on those invoices. Remaining rows are not rewritten.
 */
export function deleteInvoiceLines(items: LineItem[], invoice: string): InvoiceDeleteResult {
  const target = invoice.trim()
  if (!target) return { lineItems: items, removed: 0 }
  const lineItems = items.filter((row) => row.invoice !== invoice && row.invoice.trim() !== target)
  return { lineItems, removed: items.length - lineItems.length }
}

/** Confirmation gate. Cancel leaves the working set unchanged. */
export function applyConfirmedInvoiceDelete(
  items: LineItem[],
  invoice: string,
  confirmed: boolean,
): InvoiceDeleteResult {
  if (!confirmed) return { lineItems: items, removed: 0 }
  return deleteInvoiceLines(items, invoice)
}

export type InvoiceDeleteConfirmation = {
  title: string
  body: string
  confirmLabel: string
  cancelLabel: string
}

export type InvoiceDeleteMatch = InvoiceChoice & {
  confirmation: InvoiceDeleteConfirmation
  salespersonLabel: string | null
}

export function invoiceDeleteConfirmation(choice: InvoiceChoice): InvoiceDeleteConfirmation {
  const lineWord = choice.lines === 1 ? 'line' : 'lines'
  return {
    title: `Delete invoice ${choice.invoice}?`,
    body: `This removes every line of that invoice from the working set (${choice.lines.toLocaleString()} ${lineWord}). Other invoices stay. Reset to seed restores the bundled file, including invoices deleted from it.`,
    confirmLabel: 'Delete this invoice',
    cancelLabel: 'Cancel',
  }
}

export type NativeInvoiceChoice = InvoiceChoice & {
  salespersonLabel: string | null
}

export function nativeDeleteInvoiceMatches(items: LineItem[], query: string): NativeInvoiceChoice[] {
  return searchInvoiceChoices(invoiceChoices(items), query).map((choice) => ({
    ...choice,
    salespersonLabel: choice.salesperson ? shortName(choice.salesperson) : null,
  }))
}

/** Native Find invoice uses these matches, including the confirmation copy. */
export function invoiceDeleteMatches(items: LineItem[], query: string): InvoiceDeleteMatch[] {
  return nativeDeleteInvoiceMatches(items, query).map((choice) => ({
    ...choice,
    confirmation: invoiceDeleteConfirmation(choice),
  }))
}

export function describeInvoiceDelete(invoice: string, removed: number, remaining: number): string {
  const lineWord = removed === 1 ? 'line' : 'lines'
  return `Deleted invoice ${invoice} (${removed.toLocaleString()} ${lineWord}). ${remaining.toLocaleString()} rows now.`
}
