import { describe, expect, it } from 'vitest'

import type { FilterOptions } from '../../api/filterOptions'
import { jobTitleGroups, keepTitlesWithin } from './filterChoices'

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
