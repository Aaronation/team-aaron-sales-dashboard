import { describe, expect, it } from 'vitest'
import { iosBarSide, iosLayoutClass } from './iosApp'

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
})
