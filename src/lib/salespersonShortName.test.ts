import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { shortName } from './aggregates'

const SHORT_NAME_FIX =
  'Salesperson short names belong in shortName. The iPhone sheet should show salespersonLabels and salespersonLabel from the dashboard, and ContentView.swift should not define its own shortName.'

describe('one salesperson short name', () => {
  it('keeps the first-token salesperson label in shortName', () => {
    expect(shortName('Aaron Chang')).toBe('Aaron')
    expect(shortName('Kelvin Lai')).toBe('Kelvin')
    expect(shortName('Kenny Ma')).toBe('Kenny')
    expect(shortName('Aaron Chang, Kenny Ma')).toBe('Aaron')
  })

  it('does not keep a second shortName in the iPhone sheet', () => {
    const sheet = readFileSync(new URL('../../ios/SalesDashboard/ContentView.swift', import.meta.url), 'utf8')
    const store = readFileSync(new URL('../../ios/SalesDashboard/DashboardStore.swift', import.meta.url), 'utf8')
    const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')
    const helper = readFileSync(new URL('./deleteInvoice.ts', import.meta.url), 'utf8')

    expect(app.includes('salespersonLabels'), SHORT_NAME_FIX).toBe(true)
    expect(app.includes('shortName(name)'), SHORT_NAME_FIX).toBe(true)
    expect(helper.includes('shortName(choice.salesperson)'), SHORT_NAME_FIX).toBe(true)
    expect(store.includes('salespersonLabels'), SHORT_NAME_FIX).toBe(true)
    expect(store.includes('salespersonLabel'), SHORT_NAME_FIX).toBe(true)
    expect(sheet.includes('store.salespersonLabel(name)'), SHORT_NAME_FIX).toBe(true)
    expect(sheet.includes('choice.salespersonLabel'), SHORT_NAME_FIX).toBe(true)
    expect(sheet.includes('func shortName'), SHORT_NAME_FIX).toBe(false)
  })
})
