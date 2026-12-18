import { describe, expect, it } from 'vitest'

import { formatDate, formatMoney, parseDate } from './format'

// Intl uses non-breaking spaces in some locales; compare with plain spaces.
const plain = (text: string) => text.replace(/\s/g, ' ')

describe('formatMoney', () => {
  it('uses Indian digit grouping for rupees', () => {
    expect(formatMoney(2_160_000, 'INR')).toBe('₹21,60,000')
  })

  it('formats each currency in its own country style, with no decimals', () => {
    expect(formatMoney(98_000, 'USD')).toBe('$98,000')
    expect(formatMoney(72_000, 'GBP')).toBe('£72,000')
    expect(plain(formatMoney(84_000, 'EUR'))).toBe('84.000 €')
  })
})

describe('parseDate', () => {
  it('reads a date-only string as a local date, so it never shifts a day', () => {
    const date = parseDate('2024-04-01')

    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2024, 3, 1])
  })
})

describe('formatDate', () => {
  it('shows day, short month and year', () => {
    expect(formatDate('2019-06-03')).toBe('3 Jun 2019')
  })
})
