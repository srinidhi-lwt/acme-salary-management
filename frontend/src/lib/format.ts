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

export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat(LOCALE_FOR_CURRENCY[currency] ?? 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatDate(isoDate: string): string {
  return parseDate(isoDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
