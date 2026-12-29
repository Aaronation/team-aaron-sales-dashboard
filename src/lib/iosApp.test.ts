import { describe, expect, it } from 'vitest'
import { iosBarSide, iosCompactMonthCustomers, iosLayoutClass } from './iosApp'

describe('iOS Duo layout classes', () => {
  it('uses the compact front layout on the outer screen and both Split View halves', () => {
    expect(iosLayoutClass('front')).toBe('shell--compact')
    expect(iosLayoutClass('split-left')).toBe('shell--compact')
    expect(iosLayoutClass('split-right')).toBe('shell--compact')
    expect(iosLayoutClass('inner-portrait')).toBe('shell--wide')
    expect(iosLayoutClass('inner-land')).toBe('shell--wide')
  })

  it('moves the side column to the left only on the left Split View half', () => {
    expect(iosBarSide('split-left')).toBe('left')
    expect(iosBarSide('split-right')).toBe('right')
    expect(iosBarSide('front')).toBe('right')
  })

  it('shortens the Month Top customers name column on the front screen and both Split View halves', () => {
    expect(iosCompactMonthCustomers('front')).toBe(true)
    expect(iosCompactMonthCustomers('split-left')).toBe(true)
    expect(iosCompactMonthCustomers('split-right')).toBe(true)
    expect(iosCompactMonthCustomers('inner-portrait')).toBe(false)
    expect(iosCompactMonthCustomers('inner-land')).toBe(false)
  })
})
