import type { FilterOptions } from '../../api/filterOptions'
import type { ListQuery, Tenure } from './listQuery'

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

export type ActiveFilter = {
  key: string
  label: string
  // What to change to remove just this filter.
  remove: Partial<ListQuery>
}

// One tag per filter that differs from the defaults, in filter-bar order.
export function activeFilters(query: ListQuery, options: FilterOptions | undefined): ActiveFilter[] {
  const countryName = (code: string) => options?.countries.find((c) => c.code === code)?.name ?? code
  const department = (id: number) => options?.departments.find((d) => d.id === id)?.name ?? `Department ${id}`
  const jobTitle = (id: number) =>
    options?.departments.flatMap((d) => d.job_titles).find((t) => t.id === id)?.title ?? `Job title ${id}`

  const filters: ActiveFilter[] = []
  const q = query.q.trim()
  if (q) filters.push({ key: 'q', label: `Search: ${q}`, remove: { q: '' } })
  if (query.status !== 'active') {
    const labels = { left: 'Employees who left', on_notice: 'On notice', all: 'Active and left' } as const
    filters.push({ key: 'status', label: labels[query.status], remove: { status: 'active' } })
  }
  for (const code of query.countries) {
    filters.push({ key: `country-${code}`, label: countryName(code), remove: { countries: query.countries.filter((c) => c !== code) } })
  }
  for (const id of query.departments) {
    const departments = query.departments.filter((d) => d !== id)
    const jobTitles = options ? keepTitlesWithin(options, departments, query.jobTitles) : query.jobTitles
    filters.push({ key: `department-${id}`, label: department(id), remove: { departments, jobTitles } })
  }
  for (const id of query.jobTitles) {
    filters.push({ key: `job-title-${id}`, label: jobTitle(id), remove: { jobTitles: query.jobTitles.filter((t) => t !== id) } })
  }
  if (query.type !== 'all') {
    filters.push({ key: 'type', label: query.type === 'contractor' ? 'Contractors' : 'Full-time', remove: { type: 'all' } })
  }
  if (query.tenure !== 'any') {
    filters.push({ key: 'tenure', label: `At ACME ${TENURE_LABELS[query.tenure].toLowerCase()}`, remove: { tenure: 'any' } })
  }
  return filters
}
