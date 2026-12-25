import { describe, expect, it } from 'vitest'

import { currentMonth, monthLabel, payProblem, payRange, quickPick } from './payChangeRules'

const check = (amount: number | null, reason: 'annual_raise' | 'promotion' | 'correction', titleChanged = false) =>
  payProblem({ amount, current: 940_000, currency: 'INR', reason, percent: 30, titleChanged })

describe('pay change rules', () => {
  it('lets a raise go up to 30% more, and only a correction come down, within 30%', () => {
    expect(payRange(940_000, 'annual_raise', 30)).toEqual([940_001, 1_222_000])
    expect(payRange(940_000, 'correction', 30)).toEqual([658_000, 1_222_000])
  })

  it('says what is wrong with the amount', () => {
    expect(check(null, 'annual_raise')).toBe('Enter the new yearly salary')
    expect(check(900_000, 'annual_raise')).toBe('Must be more than the current ₹9,40,000')
    expect(check(1_222_001, 'promotion')).toBe('At most 30% more: up to ₹12,22,000')
    expect(check(1_222_000, 'promotion')).toBeNull()
    expect(check(657_999, 'correction')).toBe('Must be within 30% of the current pay: ₹6,58,000 to ₹12,22,000')
    expect(check(800_000, 'correction')).toBeNull()
    expect(check(940_000, 'correction')).toBe('A correction must change the pay or the title')
    expect(check(940_000, 'correction', true)).toBeNull()
  })

  it('leaves less room once recent raises have used part of the 30%', () => {
    const raise = (amount: number, most: number) =>
      payProblem({ amount, current: 940_000, currency: 'INR', reason: 'annual_raise', percent: 30, titleChanged: false, most })
    expect(raise(1_000_000, 1_000_000)).toBeNull()
    expect(raise(1_000_001, 1_000_000)).toBe('At most ₹10,00,000: raises in the last 12 months can add up to 30%')
    expect(raise(950_000, 940_000)).toBe('No raise can start then: raises in the last 12 months can add up to 30%')
    // A correction keeps its own range.
    expect(payRange(940_000, 'correction', 30, 940_000)).toEqual([658_000, 1_222_000])
  })

  it('works out quick picks and month names', () => {
    expect(quickPick(940_000, 15)).toBe(1_081_000)
    expect(monthLabel('2026-12-01')).toBe('December 2026')
    expect(currentMonth(new Date(2026, 11, 18))).toBe('2026-12-01')
    expect(currentMonth(new Date(2027, 2, 1))).toBe('2027-03-01')
  })
})
