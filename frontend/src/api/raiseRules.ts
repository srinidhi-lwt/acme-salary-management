import { getJson, postJson } from './client'

export type CycleStatus = 'draft' | 'raised'

// One yearly review and raise round, April to March.
export type ReviewCycle = {
  id: number
  name: string
  starts_on: string
  ends_on: string
  raise_effective_on: string
  // Draft until raised: only a draft cycle's rules can change.
  status: CycleStatus
}

export type ReviewCycleSummary = ReviewCycle & {
  // People rated in the cycle, and rules in force.
  reviews: number
  rules: number
}

export type RatingLevel = {
  id: number
  score: number
  out_of: number
  label: string
  // A promotion can go with this rating (8 and above).
  promotion_allowed: boolean
}

export type RaiseRule = {
  id: number
  country_id: number
  department_id: number
  rating_level_id: number
  raise_percent: number
  // What a promotion adds on top; null for ratings that can't be promoted.
  promotion_extra_percent: number | null
  created_by: string
  created_at: string
  // In force: the latest rule for its country, department and rating.
  current: boolean
}

export type RaiseRulesPage = {
  review_cycle: ReviewCycle
  rating_levels: RatingLevel[]
  countries: { id: number; name: string; code: string; currency: string }[]
  departments: { id: number; name: string }[]
  // In force, one per country, department and rating.
  rules: RaiseRule[]
  // Every rule ever applied in this cycle, newest first.
  changes: RaiseRule[]
  // How many people were rated in each country, department and rating.
  rated: { country_id: number; department_id: number; rating_level_id: number; people: number }[]
}

export type NewRaiseRule = {
  country_id: number
  department_id: number
  rating_level_id: number
  raise_percent: number
  promotion_extra_percent: number | null
}

export function fetchReviewCycles() {
  return getJson<{ review_cycles: ReviewCycleSummary[] }>('/api/review_cycles')
}

export function fetchRaiseRules(cycleId: number) {
  return getJson<RaiseRulesPage>(`/api/review_cycles/${cycleId}/raise_rules`)
}

// Adds one rule row; it replaces any rule for the same country, department
// and rating. Nothing else happens: no pay changes.
export function applyRaiseRule(cycleId: number, rule: NewRaiseRule) {
  return postJson<{ rule: RaiseRule; replaced: RaiseRule | null }>(`/api/review_cycles/${cycleId}/raise_rules`, rule)
}
