// Dates from the API are plain YYYY-MM-DD strings. Parse them as local
// dates: new Date('2024-04-01') would be UTC midnight and can show the
// previous day in some time zones.
export function parseDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day)
}

// Each currency in its own country's style, e.g. ₹21,60,000 and $98,000.
const LOCALE_FOR_CURRENCY: Record<string, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  GBP: 'en-GB',
  EUR: 'de-DE',
  CAD: 'en-CA',
  SGD: 'en-SG',
}

// Pay is exact: whole amounts show no decimals, others show 2 (₹8,20,000;
// ₹10,92,512.50). Never rounded to a whole unit.
export function formatMoney(amount: number, currency: string): string {
  const digits = Number.isInteger(amount) ? 0 : 2
  return new Intl.NumberFormat(LOCALE_FOR_CURRENCY[currency] ?? 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount)
}

// The symbol HR types amounts with; C$ and S$ tell the dollars apart.
const SYMBOL: Record<string, string> = { INR: '₹', USD: '$', GBP: '£', EUR: '€', CAD: 'C$', SGD: 'S$' }
export const currencySymbol = (currency: string) => SYMBOL[currency] ?? `${currency} `

// A moment, always in India time: "24 Dec 2026, 00:24 IST".
const IST = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
export const formatDateTime = (at: string) => `${IST.format(new Date(at))} IST`

export function formatDate(isoDate: string): string {
  return parseDate(isoDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

// Whole years at ACME, counted to today, or to the last working day once
// it has passed: the same way the server's "Years at ACME" filter counts.
export function yearsAtAcme(joinedOn: string, exitedOn: string | null, today: Date = new Date()): number {
  const start = parseDate(joinedOn)
  const lastDay = exitedOn ? parseDate(exitedOn) : null
  const end = lastDay && lastDay < today ? lastDay : today
  let years = end.getFullYear() - start.getFullYear()
  const beforeAnniversary =
    end.getMonth() < start.getMonth() || (end.getMonth() === start.getMonth() && end.getDate() < start.getDate())
  if (beforeAnniversary) years -= 1
  return Math.max(years, 0)
}

export function formatYears(years: number): string {
  if (years < 1) return 'under 1 year'
  return years === 1 ? '1 year' : `${years} years`
}

// Short amounts for chart axes, e.g. ₹20L, $120K, €85K.
const SHORT_LOCALE: Record<string, string> = { ...LOCALE_FOR_CURRENCY, EUR: 'en-IE' }

export function formatMoneyShort(amount: number, currency: string): string {
  return new Intl.NumberFormat(SHORT_LOCALE[currency] ?? 'en-US', {
    style: 'currency',
    currency,
    notation: 'compact',
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(amount)
}

// Large amounts as people say them: ₹509 crore, ₹11.7 lakh, $347M, £94.9M.
export function formatMoneyWords(amount: number, currency: string): string {
  if (currency === 'INR' && amount >= 100_000) {
    const [unit, word] = amount >= 9_995_000 ? [10_000_000, 'crore'] : [100_000, 'lakh']
    const value = amount / unit
    return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: value >= 99.95 ? 0 : 1 })} ${word}`
  }
  const symbol = currencySymbol(currency)
  return symbol + new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 }).format(amount)
}

// "Meera Iyer" → "MI".
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
