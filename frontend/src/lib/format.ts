// Dates from the API are plain YYYY-MM-DD strings. Parse them as local
// dates: new Date('2024-04-01') would be UTC midnight and can show the
// previous day in some time zones.
export function parseDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function formatDate(isoDate: string): string {
  return parseDate(isoDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
