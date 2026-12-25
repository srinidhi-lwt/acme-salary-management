import { getJson, postJson } from './client'
import type { ReviewCycle } from './raiseRules'

// In a draft cycle, full-time people with no rating from their manager
// count as rated 6, not promoted (RaiseRound::DEFAULT_SCORE on the server).
export const NOT_RATED_SCORE = 6
// People leaving within this many days after the raise date get no raise
// (RaiseRound::NOTICE_DAYS on the server).
export const NOTICE_DAYS = 60
export const NOT_RATED_TEXT = `Not rated by the manager: counted as ${NOT_RATED_SCORE}`

// Who a cycle applies to: everyone rated in it (and, in a draft, everyone
// not rated, as 6), less people on notice and people who joined less than
// 6 months before the raise.
export type Round = {
  rated: number
  in_round: number
  // In the cycle with no rating: counted as rated 6.
  not_rated: number
  // People in the round who were promoted.
  promoted: number
  left_out: { on_notice: number; too_new: number }
  // Contractors working on the raise date: not reviewed, so not in it.
  contractors: number
  // Joined after this date: too new for the round.
  joined_before: string
  notice_days: number
  by_country: { country_id: number; people: number; by_score: Record<string, number> }[]
  by_department: { department_id: number; people: number; by_score: Record<string, number> }[]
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
  // False: no rating from the manager, so counted as 6.
  rated: boolean
  promoted: boolean
  // Joined 6 to 12 months before the raise: half of everything.
  half: boolean
  percent: number
  // The title from the raise date, and the one before: they differ for a promotion.
  job_title: string
  title_before: string
  currency: string
  salary_before: number
  salary_after: number
  // One-time cash and the RSU grant's value, in the line's money; null for none.
  variable_pay: number | null
  rsu: number | null
  // The RSUs held before this cycle: every earlier grant added up (RSUs are
  // carried forward); null for none.
  rsu_held: number | null
}

// The review page: one country and one department at a time. Figures,
// totals and lines are for that pair (the biggest country and its first
// department, A to Z, unless the page names them); publishing always adds
// all_people's lines.
export type Publication = {
  // A published cycle: who published it and when; null for a draft.
  published: { by: string | null; at: string | null } | null
  problems: string[]
  // Whole months from today to the raise date; 0 when under a month away.
  months_early: number
  // In the cycle, but with no line until HR has looked at their pay.
  set_aside: { employee_id: number; full_name: string; reason: string }[]
  all_people: number
  all_promotions: number
  // The pair shown, and the choices: countries by people, most first;
  // the country's departments A to Z.
  country_id: number | null
  department_id: number | null
  countries: { id: number; name: string; people: number }[]
  departments: { id: number; name: string; people: number }[]
  people: number
  promotions: number
  // Of them, people with no rating, counted as 6.
  not_rated: number
  // In the round with a 0% raise: no line.
  unchanged: number
  by_currency: {
    currency: string
    people: number
    salary_before: number
    salary_after: number
    variable_pay: number
    rsu: number
    rsu_held: number
  }[]
  page: number
  per_page: number
  lines: PublicationLine[]
}

export type ReviewPick = { countryId: number | null; departmentId: number | null; page: number }

export function fetchPublication(cycleId: number, { countryId, departmentId, page }: ReviewPick) {
  const query = new URLSearchParams()
  if (countryId) query.set('country_id', String(countryId))
  if (departmentId) query.set('department_id', String(departmentId))
  if (page > 1) query.set('page', String(page))
  const qs = query.toString()
  return getJson<Publication>(`/api/review_cycles/${cycleId}/publication${qs ? `?${qs}` : ''}`)
}

// Adds the pay lines and publishes the round: all or nothing.
export function publishRound(cycleId: number) {
  return postJson<{ published: number; set_aside: number }>(`/api/review_cycles/${cycleId}/publish`, {})
}

// A new draft cycle for the financial year starting in April of startYear,
// with its ratings from Performance management.
export function createReviewCycle(startYear: number) {
  return postJson<{ review_cycle: ReviewCycle; ratings: { loaded: number; skipped: number } }>('/api/review_cycles', {
    start_year: startYear,
  })
}
