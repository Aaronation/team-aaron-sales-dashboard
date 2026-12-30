import { describe, expect, it } from 'vitest'
import { topCustomerChartLabel, wrapTopCustomerLabel } from './topCustomerLabel'

describe('Top customers chart labels', () => {
  it('shortens only 新八佰伴投資管理 on the iOS chart', () => {
    expect(topCustomerChartLabel('新八佰伴投資管理有限公司', true, 24)).toBe('新八佰伴')
    expect(topCustomerChartLabel('新八佰伴投資管理', true, 24)).toBe('新八佰伴')
    expect(topCustomerChartLabel('New Vision Technology Ltd', true, 24)).toBe('New Vision Technology')
    expect(topCustomerChartLabel('Vision', true, 24)).toBe('Vision')
  })

  it('leaves the web and Mac chart label unchanged', () => {
    expect(topCustomerChartLabel('新八佰伴投資管理有限公司', false, 24)).toBe('新八佰伴投資管理')
    expect(topCustomerChartLabel('New Vision Technology Ltd', false, 24)).toBe('New Vision Technology')
  })

  it('wraps New Vision Technology inside a 104 pt column', () => {
    expect(wrapTopCustomerLabel('New Vision Technology', 96)).toEqual(['New Vision', 'Technology'])
    expect(wrapTopCustomerLabel('新八佰伴', 96)).toEqual(['新八佰伴'])
    expect(wrapTopCustomerLabel('Ideal Digital', 96)).toEqual(['Ideal Digital'])
  })

  it('still wraps New Vision Technology and leaves Ideal Digital whole', () => {
    expect(wrapTopCustomerLabel('New Vision Technology', 96)).toEqual(['New Vision', 'Technology'])
    expect(wrapTopCustomerLabel('Ideal Digital', 96)).toEqual(['Ideal Digital'])
    expect(wrapTopCustomerLabel('Farm/Flash', 96)).toEqual(['Farm/Flash'])
  })
})
