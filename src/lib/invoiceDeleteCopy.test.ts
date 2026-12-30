import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const CONFIRMATION_FIX =
  'Delete invoice confirmation wording belongs in invoiceDeleteConfirmation. The iPhone Find invoice sheet should show confirmation.title, confirmation.body, confirmation.confirmLabel, and confirmation.cancelLabel from invoiceDeleteMatches.'

describe('one Delete invoice confirmation', () => {
  it('keeps the confirmation sentences in invoiceDeleteConfirmation only', () => {
    const sheet = readFileSync(new URL('../../ios/SalesDashboard/ContentView.swift', import.meta.url), 'utf8')
    const store = readFileSync(new URL('../../ios/SalesDashboard/DashboardStore.swift', import.meta.url), 'utf8')
    const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')
    const helper = readFileSync(new URL('./deleteInvoice.ts', import.meta.url), 'utf8')

    expect(helper.includes('This removes every line of that invoice'), CONFIRMATION_FIX).toBe(true)
    expect(app.includes('invoiceDeleteMatches'), CONFIRMATION_FIX).toBe(true)
    expect(store.includes('confirmation: InvoiceDeleteConfirmation'), CONFIRMATION_FIX).toBe(true)
    expect(sheet.includes('choice.confirmation.body'), CONFIRMATION_FIX).toBe(true)
    expect(sheet.includes('confirmation.confirmLabel'), CONFIRMATION_FIX).toBe(true)
    expect(sheet.includes('confirmation.cancelLabel'), CONFIRMATION_FIX).toBe(true)
    expect(sheet.includes('confirmation.title'), CONFIRMATION_FIX).toBe(true)

    expect(sheet.includes('This removes every line of that invoice'), CONFIRMATION_FIX).toBe(false)
    expect(sheet.includes('Delete this invoice'), CONFIRMATION_FIX).toBe(false)
    expect(sheet.includes('Delete invoice \\('), CONFIRMATION_FIX).toBe(false)
  })
})
