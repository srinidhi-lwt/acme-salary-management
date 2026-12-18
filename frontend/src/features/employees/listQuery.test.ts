import { describe, expect, it } from 'vitest'

import { applyChange, DEFAULT_QUERY, fromSearchParams, toApiParams, toSearchParams } from './listQuery'

describe('fromSearchParams', () => {
  it('gives the defaults for an empty address: active people, by name, page 1', () => {
    expect(fromSearchParams(new URLSearchParams())).toEqual(DEFAULT_QUERY)
  })

  it('reads every filter from the address', () => {
    const query = fromSearchParams(
      new URLSearchParams('q=rao&status=left&country=in,US&department=1,2&job_title=7&type=contractor&tenure=5&sort=joined&dir=desc&page=3'),
    )

    expect(query).toEqual({
      q: 'rao', status: 'left', countries: ['IN', 'US'], departments: [1, 2], jobTitles: [7],
      type: 'contractor', tenure: '5', sort: 'joined', dir: 'desc', page: 3,
    })
  })

  it('falls back to defaults for values it does not know', () => {
    const query = fromSearchParams(new URLSearchParams('status=fired&tenure=99&sort=age&department=abc,-1&page=-4'))

    expect(query.status).toBe('active')
    expect(query.tenure).toBe('any')
    expect(query.sort).toBe('name')
    expect(query.departments).toEqual([])
    expect(query.page).toBe(1)
  })
})

describe('toSearchParams', () => {
  it('leaves defaults out, so a fresh list has a clean address', () => {
    expect(toSearchParams(DEFAULT_QUERY).toString()).toBe('')
  })

  it('round-trips through the address', () => {
    const query = { ...DEFAULT_QUERY, q: 'ananya', countries: ['IN'], tenure: '6' as const, page: 2 }

    expect(fromSearchParams(toSearchParams(query))).toEqual(query)
  })
})

describe('applyChange', () => {
  it('goes back to page 1 when a filter changes', () => {
    expect(applyChange({ ...DEFAULT_QUERY, page: 5 }, { status: 'all' }).page).toBe(1)
  })

  it('keeps the page when only the page changes', () => {
    expect(applyChange(DEFAULT_QUERY, { page: 4 }).page).toBe(4)
  })

  it('drops salary sorting unless exactly one country is chosen', () => {
    const india = { ...DEFAULT_QUERY, countries: ['IN'], sort: 'salary' as const }

    expect(applyChange(india, { countries: ['IN', 'US'] }).sort).toBe('name')
    expect(applyChange(india, { dir: 'desc' }).sort).toBe('salary')
  })
})

describe('toApiParams', () => {
  it('uses the API names and leaves out filters that are not set', () => {
    expect(toApiParams({ ...DEFAULT_QUERY, countries: ['IN', 'US'], type: 'contractor' })).toEqual({
      q: undefined, status: 'active', country: 'IN,US', department: undefined, job_title: undefined,
      employment_type: 'contractor', tenure: undefined, sort: 'name', dir: 'asc', page: 1, per_page: 50,
    })
  })
})
