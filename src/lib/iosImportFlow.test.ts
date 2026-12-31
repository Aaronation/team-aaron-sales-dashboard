import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { iosImportShowsClose, iosImportShowsDone } from './iosImportFlow'

describe('Duo Import raw data window', () => {
  it('keeps Close on steps without Done, and Done on the finished steps', () => {
    expect(iosImportShowsClose('choose')).toBe(true)
    expect(iosImportShowsClose('file')).toBe(true)
    expect(iosImportShowsClose('confirm-replace')).toBe(true)
    expect(iosImportShowsClose('failed')).toBe(true)
    expect(iosImportShowsClose('merged')).toBe(false)
    expect(iosImportShowsClose('replaced')).toBe(false)
    expect(iosImportShowsDone('merged')).toBe(true)
    expect(iosImportShowsDone('replaced')).toBe(true)
    expect(iosImportShowsDone('choose')).toBe(false)
  })

  it('leaves Mac and web import actions on the shared Import panel', () => {
    const panel = readFileSync(new URL('../components/ImportPanel.tsx', import.meta.url), 'utf8')
    expect(panel.includes('Load sample export')).toBe(true)
    expect(panel.includes('Reset to seed')).toBe(true)
    expect(panel.includes('DeleteInvoicePanel')).toBe(true)
    expect(panel.includes('Upload CSV, Excel, or JSON')).toBe(true)
    expect(panel.includes('Apply as')).toBe(true)
  })

  it('removes the native top Close and the native week list from the iPhone shell', () => {
    const sheet = readFileSync(new URL('../../ios/SalesDashboard/ContentView.swift', import.meta.url), 'utf8')
    expect(sheet.includes('weekPickerOpen')).toBe(false)
    expect(sheet.includes('Button("Close") { store.closeImport() }')).toBe(false)
    expect(sheet.includes('Reset to seed')).toBe(true)
    expect(sheet.includes('Delete invoice')).toBe(true)
  })
})
