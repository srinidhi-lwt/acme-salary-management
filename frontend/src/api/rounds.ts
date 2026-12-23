import { getJson, postJson } from './client'
import type { ReviewCycle } from './raiseRules'

// Who a raise round applies to: everyone rated in the cycle, less people
// on notice and people who joined less than 6 months before the raise.
export type Round = {
  rated: number
  in_round: number
  // People in the round who were promoted.
  promoted: number
  left_out: { on_notice: number; too_new: number }
  // Contractors working on the raise date: not reviewed, so not in it.
  contractors: number
  // Joined after this date: too new for the round.
  joined_before: string
  notice_days: number
  by_country: { country_id: number; people: number; by_score: Record<string, number> }[]
  by_department: { department_id: number; people: number }[]
}

export type RoundPage = {
  review_cycle: ReviewCycle
  round: Round
  // The rule set in force: who applied it and when; null if none yet.
  rules: { applied_by: string; applied_at: string } | null
  rating_levels: { id: number; score: number; label: string }[]
  countries: { id: number; name: string }[]
  departments: { id: number; name: string }[]
}

export function fetchRound(cycleId: number) {
  return getJson<RoundPage>(`/api/review_cycles/${cycleId}`)
}

// What publishing a draft round would add: one pay line per person in the
// round whose raise isn't 0%, or the problems that stop it.
export type PublicationLine = {
  employee_id: number
  full_name: string
  country: string
  department: string
  score: number
  promoted: boolean
  // Joined 6 to 12 months before the raise: half of everything.
  half: boolean
  percent: number
  job_title: string
  currency: string
  salary_before: number
  salary_after: number
  bonus: number | null
}

// Figures, totals and lines are for the country and department picked;
// publishing always adds all_people's lines.
export type Publication = {
  problems: string[]
  all_people: number
  people: number
  promotions: number
  // In the round with a 0% raise: no line.
  unchanged: number
  by_currency: { currency: string; people: number; salary_before: number; salary_after: number; bonus: number }[]
  // Who is in the round, by country and department, to filter the lines by.
  countries: { id: number; name: string; people: number }[]
  departments: { id: number; name: string; people: number }[]
  // The first 200 lines shown.
  lines: PublicationLine[]
}

export type PublicationFilters = { countryId: string | null; departmentId: string | null }

export function fetchPublication(cycleId: number, { countryId, departmentId }: PublicationFilters = { countryId: null, departmentId: null }) {
  const query = new URLSearchParams()
  if (countryId) query.set('country_id', countryId)
  if (departmentId) query.set('department_id', departmentId)
  const qs = query.toString()
  return getJson<Publication>(`/api/review_cycles/${cycleId}/publication${qs ? `?${qs}` : ''}`)
}

// Adds the pay lines and publishes the round: all or nothing.
export function publishRound(cycleId: number) {
  return postJson<{ published: number }>(`/api/review_cycles/${cycleId}/publish`, {})
}
