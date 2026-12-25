import { describe, expect, it } from 'vitest'

import { formatDate, formatMoney, formatMoneyShort, formatMoneyWords, formatYears, parseDate, yearsAtAcme } from './format'

// Intl uses non-breaking spaces in some locales; compare with plain spaces.
const plain = (text: string) => text.replace(/\s/g, ' ')

describe('formatMoney', () => {
  it('uses Indian digit grouping for rupees', () => {
    expect(formatMoney(2_160_000, 'INR')).toBe('₹21,60,000')
  })

  it('shows exact amounts: 2 decimals when there are any, none for whole amounts', () => {
    expect(formatMoney(1_092_512.5, 'INR')).toBe('₹10,92,512.50')
    expect(formatMoney(132_000.25, 'USD')).toBe('$132,000.25')
  })

  it('formats each currency in its own country style, with no decimals for whole amounts', () => {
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

describe('yearsAtAcme', () => {
  const today = new Date(2026, 11, 18)

  it('counts whole years up to today', () => {
    expect(yearsAtAcme('2021-12-18', null, today)).toBe(5)
    expect(yearsAtAcme('2021-12-19', null, today)).toBe(4)
  })

  it('counts to today for someone still serving their notice', () => {
    expect(yearsAtAcme('2021-12-18', '2027-02-16', today)).toBe(5)
  })

  it('stops counting at the exit date', () => {
    expect(yearsAtAcme('2015-01-01', '2017-01-01', today)).toBe(2)
  })

  it('reads in plain words', () => {
    expect(formatYears(0)).toBe('under 1 year')
    expect(formatYears(1)).toBe('1 year')
    expect(formatYears(7)).toBe('7 years')
  })
})

describe('formatMoneyShort', () => {
  it('shortens amounts for chart axes in each currency\'s style', () => {
    expect(formatMoneyShort(2_000_000, 'INR')).toBe('₹20L')
    expect(formatMoneyShort(120_000, 'USD')).toBe('$120K')
    expect(formatMoneyShort(85_000, 'EUR')).toBe('€85K')
  })
})

describe('formatMoneyWords', () => {
  it('says large amounts the way people do', () => {
    expect(formatMoneyWords(5_090_118_262, 'INR')).toBe('₹509 crore')
    expect(formatMoneyWords(1_170_000, 'INR')).toBe('₹11.7 lakh')
    expect(formatMoneyWords(530_000, 'INR')).toBe('₹5.3 lakh')
    expect(formatMoneyWords(346_966_018, 'USD')).toBe('$347M')
    expect(formatMoneyWords(94_919_250, 'GBP')).toBe('£94.9M')
    expect(formatMoneyWords(101_111, 'CAD')).toBe('C$101K')
  })

  it('moves from lakh to crore without ever saying 100 lakh', () => {
    expect(formatMoneyWords(9_994_999, 'INR')).toBe('₹99.9 lakh')
    expect(formatMoneyWords(9_995_000, 'INR')).toBe('₹1 crore')
  })
})
