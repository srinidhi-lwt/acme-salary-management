import type { FilterOptions } from '../../api/filterOptions'
import type { Tenure } from './listQuery'

export const TENURE_LABELS: Record<Tenure, string> = {
  any: 'Any time',
  under_1: 'Under 1 year',
  '1': '1+ years',
  '3': '3+ years',
  '5': '5+ years',
  '6': '6+ years',
  '10': '10+ years',
}

// Job titles for the picker, grouped by department. Once departments
// are chosen, only their titles are offered.
export function jobTitleGroups(options: FilterOptions, departments: number[]) {
  return options.departments
    .filter((d) => departments.length === 0 || departments.includes(d.id))
    .map((d) => ({
      group: d.name,
      items: d.job_titles.map((t) => ({ value: String(t.id), label: t.title })),
    }))
}

// Chosen job titles that still belong to the chosen departments.
export function keepTitlesWithin(options: FilterOptions, departments: number[], jobTitles: number[]): number[] {
  if (departments.length === 0) return jobTitles
  const allowed = new Set(
    options.departments.filter((d) => departments.includes(d.id)).flatMap((d) => d.job_titles.map((t) => t.id)),
  )
  return jobTitles.filter((id) => allowed.has(id))
}
