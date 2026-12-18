import { getJson } from './client'

export type FilterOptions = {
  countries: { code: string; name: string; currency: string }[]
  departments: {
    id: number
    name: string
    // In promotion order, most junior first.
    job_titles: { id: number; title: string; level: number }[]
  }[]
}

export function fetchFilterOptions() {
  return getJson<FilterOptions>('/api/filter_options')
}
