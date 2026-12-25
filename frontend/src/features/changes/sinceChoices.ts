const iso = (year: number, month: number, day: number) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

// The periods to pick from: this year, the last 12 months and the last 3
// years, each as the day it starts.
export function sinceChoices(today: Date) {
  const [year, month, day] = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
  // 29 Feb starts on 28 Feb in a year without one.
  const yearsAgo = (years: number) => iso(year - years, month, month === 2 && day === 29 ? 28 : day)
  return [
    { value: iso(year, 1, 1), label: `Since Jan ${year}` },
    { value: yearsAgo(1), label: 'Last 12 months' },
    { value: yearsAgo(3), label: 'Last 3 years' },
  ]
}
