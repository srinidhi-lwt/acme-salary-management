import { describe, expect, it } from 'vitest'

import type { RaiseRulesPage, ReviewCycleSummary } from '../../api/raiseRules'
import { cellKey, defaultCountry, defaultCycle, percent, rulesByCell } from './ruleGrid'

const cycle = (id: number, status: 'draft' | 'raised'): ReviewCycleSummary => ({
  id, name: `FY ${id}`, starts_on: '', ends_on: '', raise_effective_on: '', status, reviews: 0, rules: 0,
})

describe('rule grid helpers', () => {
  it('opens on the draft cycle, else the newest', () => {
    expect(defaultCycle([cycle(15, 'draft'), cycle(14, 'raised')])?.id).toBe(15)
    expect(defaultCycle([cycle(14, 'raised'), cycle(13, 'raised')])?.id).toBe(14)
    expect(defaultCycle(undefined)).toBeUndefined()
  })

  it('opens on the country with the most people rated', () => {
    const page = {
      countries: [{ id: 1, name: 'Canada', code: 'CA', currency: 'CAD' }, { id: 2, name: 'India', code: 'IN', currency: 'INR' }],
      rated: [
        { country_id: 1, department_id: 1, rating_level_id: 1, people: 30 },
        { country_id: 2, department_id: 1, rating_level_id: 1, people: 20 },
        { country_id: 2, department_id: 2, rating_level_id: 1, people: 20 },
      ],
    } as RaiseRulesPage
    expect(defaultCountry(page)).toBe(2)
    expect(defaultCountry({ ...page, rated: [] })).toBe(1)
  })

  it('finds a rule by its country, department and rating', () => {
    const rule = { id: 1, country_id: 2, department_id: 3, rating_level_id: 4 } as RaiseRulesPage['rules'][number]
    expect(rulesByCell([rule]).get(cellKey({ country_id: 2, department_id: 3, rating_level_id: 4 }))).toBe(rule)
  })

  it('shows percentages without needless decimals', () => {
    expect(percent(14)).toBe('14%')
    expect(percent(12.5)).toBe('12.5%')
    expect(percent(7.25)).toBe('7.25%')
  })
})
