import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const LEGAL_FORM_FIX =
  'Legal-form suffixes belong in displayCustomer. isMomaxTechnologyCustomer should call that, and keep only the trailing-bracket and Inc peels.'

describe('one legal-form strip for Coweasy', () => {
  it('does not keep a second legal-form suffix list in coweasy.ts', () => {
    const source = readFileSync(new URL('./coweasy.ts', import.meta.url), 'utf8')
    const englishSuffix = 'company' + '\\s+limited'
    const chineseSuffix = '股份' + '有限公司'
    expect(source.includes(englishSuffix), LEGAL_FORM_FIX).toBe(false)
    expect(source.includes(chineseSuffix), LEGAL_FORM_FIX).toBe(false)
  })
})
