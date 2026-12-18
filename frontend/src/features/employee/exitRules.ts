import { formatDate, parseDate } from '../../lib/format'

// The same rules the server checks (app/models/exit_record.rb).
export const NOTICE_DAYS = 60
export const LET_GO_DAYS = 7

export function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

// Which days can be the last working day: today up to the end of the notice
// period, or only 1 week either side of today when someone was let go or
// their contract ended.
export function exitWindow(today: Date, immediate: boolean) {
  return immediate
    ? { first: addDays(today, -LET_GO_DAYS), last: addDays(today, LET_GO_DAYS) }
    : { first: today, last: addDays(today, NOTICE_DAYS) }
}

// Filled in when the form opens or the tick changes: today when they leave
// right away, otherwise the end of the full notice period.
export function suggestedLastDay(today: Date, immediate: boolean): string {
  return toIsoDate(immediate ? today : addDays(today, NOTICE_DAYS))
}

// What saving will do, in one sentence for the form.
export function exitOutcome(fullName: string, lastDay: string, today: Date) {
  const name = fullName.trim().split(/\s+/)[0]
  // On notice up to and including the last working day; Left from the next day.
  if (parseDate(lastDay) >= today) {
    return {
      onNotice: true,
      // Non-breaking spaces keep the date on one line.
      text: `${name} stays Active, tagged On notice, through the last working day, ${formatDate(lastDay).replace(/ /g, '\u00a0')}. From the next day, ${name} is listed as Left. Pay changes stop now, except corrections.`,
    }
  }
  return {
    onNotice: false,
    text: `${name} is listed as Left straight away. Pay changes stop, except corrections.`,
  }
}
