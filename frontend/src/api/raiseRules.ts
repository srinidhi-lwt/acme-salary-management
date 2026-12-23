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
  // People rated in the cycle, in its raise round, and rule sets applied.
  reviews: number
  in_round: number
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

// An RSU grant per country: country id => amount in that country's
// currency (e.g. { "1": 6000000 } is ₹60,00,000 in India). A country left
// out gets none.
export type RsuAmounts = Record<string, number>

// The default: the raise for one rating in every country and department.
export type DefaultLine = {
  rating_level_id: number
  raise_percent: number
  // What a promotion adds on top; null for ratings that can't be promoted.
  promotion_extra_percent: number | null
  // The year-end bonus, as % of the yearly salary before the raise, and
  // the RSU grant per country; 0 / none = none. Only with a raise.
  bonus_percent: number
  rsu_amounts: RsuAmounts
}

// An exception to the default. An empty country or department list means
// every one. Later exceptions win where they overlap.
export type ExceptionLine = {
  rating_level_ids: number[]
  country_ids: number[]
  department_ids: number[]
  raise_percent: number
  promotion_extra_percent: number | null
  bonus_percent: number
  // Only for the countries it covers.
  rsu_amounts: RsuAmounts
  // Who applied it and when (rules in force only; absent until applied).
  added?: Added
}

// The Apply a rule first came in, unchanged since.
export type Added = { by: string; at: string }

export type RuleSet = { default: DefaultLine[]; exceptions: ExceptionLine[] }

// One Apply: the whole rule set as it stood then.
export type RuleBatch = RuleSet & {
  id: number
  created_by: string
  created_at: string
}

export type Country = { id: number; name: string; code: string; currency: string }
export type Department = { id: number; name: string }

export type RaiseRulesPage = {
  review_cycle: ReviewCycle
  rating_levels: RatingLevel[]
  countries: Country[]
  departments: Department[]
  // In force: the latest batch's lines; null until the first Apply.
  rule_set: (RuleSet & { batch_id: number; default_added: Added }) | null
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
  const body = { default: ruleSet.default, exceptions: ruleSet.exceptions.map((line) => ({ ...line, added: undefined })) }
  return postJson<{ batch_id: number }>(`/api/review_cycles/${cycleId}/raise_rule_batches`, body)
}
