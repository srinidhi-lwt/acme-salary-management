import type { ChangeReason } from '../../api/employeeDetails'
import { formatMoney, parseDate } from '../../lib/format'

// The same rules the server checks, so the form can say what is wrong as
// HR types. The server still decides.

export const QUICK_PICKS = [15, 20, 30]

export const REASON_TEXT: Record<ChangeReason, { label: string; hint: string }> = {
  annual_raise: { label: 'Annual raise', hint: 'Same title · up to +30%' },
  promotion: { label: 'Promotion', hint: 'Higher title, same department · up to +30%' },
  correction: { label: 'Correction', hint: 'Fix a mistake · ±30% · note needed' },
}

// [lowest, highest] the new pay can be. Only a correction can go down.
// most: the server's limit for the month, once recent raises have used part of it.
export function payRange(current: number, reason: ChangeReason, percent: number, most?: number): [number, number] {
  const full = Math.floor((current * (100 + percent)) / 100)
  const highest = reason === 'correction' ? full : Math.min(full, most ?? full)
  const lowest = reason === 'correction' ? Math.ceil((current * (100 - percent)) / 100) : current + 1
  return [lowest, highest]
}

export function quickPick(current: number, percent: number) {
  return Math.floor((current * (100 + percent)) / 100)
}

type PayCheck = {
  amount: number | null
  current: number
  currency: string
  reason: ChangeReason
  percent: number
  titleChanged: boolean
  most?: number
}

export const RECENT_RAISES = 'raises in the last 12 months can add up to'

export function payProblem({ amount, current, currency, reason, percent, titleChanged, most }: PayCheck): string | null {
  if (!amount) return 'Enter the new yearly salary'
  const [lowest, highest] = payRange(current, reason, percent, most)
  const money = (value: number) => formatMoney(value, currency)

  if (reason === 'correction') {
    if (amount < lowest || amount > highest) {
      return `Must be within ${percent}% of the current pay: ${money(lowest)} to ${money(highest)}`
    }
    if (amount === current && !titleChanged) return 'A correction must change the pay or the title'
    return null
  }
  if (amount <= current) return `Must be more than the current ${money(current)}`
  if (highest <= current) return `No raise can start then: ${RECENT_RAISES} ${percent}%`
  if (amount > highest) {
    return highest < quickPick(current, percent)
      ? `At most ${money(highest)}: ${RECENT_RAISES} ${percent}%`
      : `At most ${percent}% more: up to ${money(highest)}`
  }
  return null
}

// "December 2026" for 2026-12-01.
export function monthLabel(isoDate: string) {
  return parseDate(isoDate).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

// The window the server offers months from.
export const MONTHS_BACK = 2
export const MONTHS_AHEAD = 3

// This month's 1st as YYYY-MM-01, to tell months ahead (upcoming) apart.
export function currentMonth(today: Date = new Date()) {
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`
}

export function changePercent(from: number, to: number) {
  return ((to - from) / from) * 100
}
