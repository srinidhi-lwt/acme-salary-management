import { formatDate, parseDate } from '../../lib/format'

// The same rules the server checks (app/models/exit_record.rb).
export const NOTICE_DAYS = 60
export const BACKDATE_DAYS = 10

export function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

// Which days can be the last working day: today up to the end of the notice
// period, plus the last 10 days when someone was let go or their contract ended.
export function exitWindow(today: Date, immediate: boolean) {
  return { first: addDays(today, immediate ? -BACKDATE_DAYS : 0), last: addDays(today, NOTICE_DAYS) }
}

// Filled in when the form opens or the tick changes: today when they leave
// right away, otherwise the end of the full notice period.
export function suggestedLastDay(today: Date, immediate: boolean): string {
  return toIsoDate(immediate ? today : addDays(today, NOTICE_DAYS))
}

// What saving will do, in one sentence for the form.
export function exitOutcome(fullName: string, lastDay: string, today: Date) {
  const name = fullName.trim().split(/\s+/)[0]
  if (parseDate(lastDay) > today) {
    return {
      onNotice: true,
      // Non-breaking spaces keep the date on one line.
      text: `${name} stays Active, tagged On notice, until the last working day, ${formatDate(lastDay).replace(/ /g, '\u00a0')}. From then on, ${name} is listed as Left. Pay changes stop now, except corrections.`,
    }
  }
  return {
    onNotice: false,
    text: `${name} is listed as Left straight away. Pay changes stop, except corrections.`,
  }
}
