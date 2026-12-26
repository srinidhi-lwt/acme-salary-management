import { describe, expect, it } from 'vitest'

import type { FilterOptions } from '../../api/filterOptions'
import { DEFAULT_QUERY } from './listQuery'
import { activeFilters, jobTitleGroups, keepTitlesWithin } from './filterChoices'

const options: FilterOptions = {
  countries: [{ code: 'IN', name: 'India', currency: 'INR' }],
  departments: [
    { id: 1, name: 'Engineering', job_titles: [{ id: 10, title: 'Software Engineer', level: 1 }, { id: 11, title: 'Lead Engineer', level: 3 }] },
    { id: 2, name: 'Sales', job_titles: [{ id: 20, title: 'Sales Executive', level: 1 }] },
  ],
}

describe('jobTitleGroups', () => {
  it('offers every title, grouped by department, when no department is chosen', () => {
    expect(jobTitleGroups(options, []).map((g) => g.group)).toEqual(['Engineering', 'Sales'])
  })

  it('offers only the titles of the chosen departments', () => {
    expect(jobTitleGroups(options, [2])).toEqual([
      { group: 'Sales', items: [{ value: '20', label: 'Sales Executive' }] },
    ])
  })
})

describe('keepTitlesWithin', () => {
  it('drops chosen titles outside the chosen departments', () => {
    expect(keepTitlesWithin(options, [1], [11, 20])).toEqual([11])
  })

  it('keeps every title when no department is chosen', () => {
    expect(keepTitlesWithin(options, [], [11, 20])).toEqual([11, 20])
  })
})

describe('activeFilters', () => {
  it('has no tags for the default list', () => {
    expect(activeFilters(DEFAULT_QUERY, options)).toEqual([])
  })

  it('names each filter in plain words', () => {
    const query = { ...DEFAULT_QUERY, q: ' rao ', status: 'left' as const, countries: ['IN'], departments: [1], jobTitles: [11], type: 'contractor' as const, tenure: '5' as const }

    expect(activeFilters(query, options).map((f) => f.label)).toEqual([
      'Search: rao', 'Employees who left', 'India', 'Engineering', 'Lead Engineer', 'Contractors', 'At ACME 5+ years',
    ])
  })

  it('removing a department also removes its job titles', () => {
    const query = { ...DEFAULT_QUERY, departments: [1, 2], jobTitles: [11, 20] }
    const engineering = activeFilters(query, options).find((f) => f.label === 'Engineering')

    expect(engineering?.remove).toEqual({ departments: [2], jobTitles: [20] })
  })
})
