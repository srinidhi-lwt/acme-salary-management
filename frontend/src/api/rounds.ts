import { getJson } from './client'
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
