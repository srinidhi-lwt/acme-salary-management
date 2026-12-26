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

// The default: what one rating gets in every country and department.
export type DefaultLine = {
  rating_level_id: number
  raise_percent: number
  // What a promotion adds on top, only for those promoted; null for
  // ratings that can't be promoted.
  promotion_extra_percent: number | null
  // Never in the default: an amount needs one country.
  rsu_amount?: null
  variable_pay_amount?: null
}

// What one country changes in the default for a rating, for every
// department. Only what it changes (null = follow the default).
export type CountryLine = {
  country_id: number
  rating_level_id: number
  raise_percent: number | null
  promotion_extra_percent: number | null
  // Who last changed this country's own numbers, and when.
  added?: Added
}

// An override of the default. An empty country or department list means
// every one. It sets only the parts it names (null = keep what comes
// before); a later override wins where they overlap. RSUs and variable pay
// are fixed amounts in one country's money: only with exactly one country.
// RSUs are a grant added to what the person holds; variable pay is paid once.
export type ExceptionLine = {
  rating_level_ids: number[]
  country_ids: number[]
  department_ids: number[]
  raise_percent: number | null
  promotion_extra_percent: number | null
  rsu_amount: number | null
  variable_pay_amount: number | null
  // Who applied it and when (rules in force only; absent until applied).
  added?: Added
}

// The Apply a rule first came in, unchanged since.
export type Added = { by: string; at: string }

export type RuleSet = { default: DefaultLine[]; countries: CountryLine[]; exceptions: ExceptionLine[] }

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
  // years_to_create: start years HR can create a cycle for (FY 2023–24 to next year).
  return getJson<{ review_cycles: ReviewCycleSummary[]; years_to_create: number[] }>('/api/review_cycles')
}

export function fetchRaiseRules(cycleId: number) {
  return getJson<RaiseRulesPage>(`/api/review_cycles/${cycleId}/raise_rules`)
}

// Saves the whole rule set as one batch, and a rule for each country,
// department and rating whose raise changes. Nothing else: no pay changes.
export function applyRuleSet(cycleId: number, ruleSet: RuleSet) {
  const unsigned = <T extends { added?: Added }>(line: T) => ({ ...line, added: undefined })
  const body = { default: ruleSet.default, countries: ruleSet.countries.map(unsigned), exceptions: ruleSet.exceptions.map(unsigned) }
  return postJson<{ batch_id: number }>(`/api/review_cycles/${cycleId}/raise_rule_batches`, body)
}
