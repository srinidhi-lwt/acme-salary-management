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
  // People rated in the cycle, and rule sets applied.
  reviews: number
  batches: number
}

export type RatingLevel = {
  id: number
  score: number
  out_of: number
  label: string
  // A promotion can go with this rating (8 and above).
  promotion_allowed: boolean
}

// The default: the raise for one rating in every country and department.
export type DefaultLine = {
  rating_level_id: number
  raise_percent: number
  // What a promotion adds on top; null for ratings that can't be promoted.
  promotion_extra_percent: number | null
}

// An exception to the default. An empty country or department list means
// every one. Later exceptions win where they overlap.
export type ExceptionLine = {
  rating_level_ids: number[]
  country_ids: number[]
  department_ids: number[]
  raise_percent: number
  promotion_extra_percent: number | null
}

export type RuleSet = { default: DefaultLine[]; exceptions: ExceptionLine[] }

// One Apply: the whole rule set as it stood then.
export type RuleBatch = RuleSet & {
  id: number
  created_by: string
  created_at: string
  // Country, department and rating rules whose raise this Apply changed.
  rules_changed: number
}

export type Country = { id: number; name: string; code: string; currency: string }
export type Department = { id: number; name: string }

export type RaiseRulesPage = {
  review_cycle: ReviewCycle
  rating_levels: RatingLevel[]
  countries: Country[]
  departments: Department[]
  // In force: the latest batch's lines; null until the first Apply.
  rule_set: (RuleSet & { batch_id: number }) | null
  // Every Apply in this cycle, newest first.
  batches: RuleBatch[]
  // The cycle before's rule set, to start from.
  previous: (RuleSet & { batch_id: number; review_cycle: string }) | null
  // How many people were rated in each country, department and rating.
  rated: { country_id: number; department_id: number; rating_level_id: number; people: number }[]
}

export function fetchReviewCycles() {
  return getJson<{ review_cycles: ReviewCycleSummary[] }>('/api/review_cycles')
}

export function fetchRaiseRules(cycleId: number) {
  return getJson<RaiseRulesPage>(`/api/review_cycles/${cycleId}/raise_rules`)
}

// Saves the whole rule set as one batch, and a rule for each country,
// department and rating whose raise changes. Nothing else: no pay changes.
export function applyRuleSet(cycleId: number, ruleSet: RuleSet) {
  return postJson<{ batch_id: number; rules_changed: number }>(`/api/review_cycles/${cycleId}/raise_rule_batches`, ruleSet)
}
