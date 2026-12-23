import type { RaiseRule, RaiseRulesPage, ReviewCycleSummary } from '../../api/raiseRules'

export type Cell = { country_id: number; department_id: number; rating_level_id: number }

export const cellKey = ({ country_id, department_id, rating_level_id }: Cell) =>
  `${country_id}-${department_id}-${rating_level_id}`

// The rule in force for each country, department and rating.
export function rulesByCell(rules: RaiseRule[]): Map<string, RaiseRule> {
  return new Map(rules.map((rule) => [cellKey(rule), rule]))
}

// How many people were rated in each country, department and rating:
// the people a rule there covers.
export function peopleByCell(rated: RaiseRulesPage['rated']): Map<string, number> {
  return new Map(rated.map((group) => [cellKey(group), group.people]))
}

export function peopleLabel(count: number): string {
  return count === 1 ? '1 person' : `${count.toLocaleString()} people`
}

// The cycle to open on: the draft one (the round being prepared), else the newest.
export function defaultCycle(cycles: ReviewCycleSummary[] | undefined): ReviewCycleSummary | undefined {
  return cycles?.find((cycle) => cycle.status === 'draft') ?? cycles?.[0]
}

// The country to open on: the one with the most people rated.
export function defaultCountry(page: RaiseRulesPage): number | undefined {
  const people = new Map<number, number>()
  for (const group of page.rated) people.set(group.country_id, (people.get(group.country_id) ?? 0) + group.people)
  const busiest = [...people.entries()].sort((a, b) => b[1] - a[1])[0]
  return busiest?.[0] ?? page.countries[0]?.id
}

// 14 → "14%", 12.5 → "12.5%".
export function percent(value: number): string {
  return `${Number(value.toFixed(2))}%`
}
