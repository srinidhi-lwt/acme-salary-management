import { describe, expect, it } from 'vitest'

import type { ExceptionLine, RaiseRulesPage, ReviewCycleSummary, RuleSet } from '../../api/raiseRules'
import {
  defaultCycle,
  defaultLines,
  diff,
  evaluate,
  parseException,
  peopleByTile,
  percent,
  replacedBy,
  sameRuleSet,
  tileKey,
} from './ruleSet'

const lists: Pick<RaiseRulesPage, 'rating_levels' | 'countries' | 'departments'> = {
  rating_levels: [
    { id: 1, score: 7, out_of: 10, label: 'Met some expectations', promotion_allowed: false },
    { id: 2, score: 8, out_of: 10, label: 'Met all expectations', promotion_allowed: true },
    { id: 3, score: 9, out_of: 10, label: 'Beyond expectations', promotion_allowed: true },
    { id: 4, score: 10, out_of: 10, label: 'Needle mover', promotion_allowed: true },
  ],
  countries: [
    { id: 1, name: 'India', code: 'IN', currency: 'INR' },
    { id: 2, name: 'Germany', code: 'DE', currency: 'EUR' },
    { id: 3, name: 'United Kingdom', code: 'GB', currency: 'GBP' },
  ],
  departments: [
    { id: 1, name: 'Engineering' },
    { id: 2, name: 'Sales' },
  ],
}

const base: RuleSet = {
  default: [
    { rating_level_id: 1, raise_percent: 7, promotion_extra_percent: null, bonus_percent: 0, rsu_amounts: {} },
    { rating_level_id: 2, raise_percent: 10, promotion_extra_percent: 5, bonus_percent: 0, rsu_amounts: {} },
    { rating_level_id: 3, raise_percent: 14, promotion_extra_percent: 5, bonus_percent: 0, rsu_amounts: {} },
    { rating_level_id: 4, raise_percent: 18, promotion_extra_percent: 5, bonus_percent: 0, rsu_amounts: {} },
  ],
  exceptions: [],
}

const ex = (over: Partial<ExceptionLine>): ExceptionLine => ({
  rating_level_ids: [3], country_ids: [], department_ids: [], raise_percent: 12, promotion_extra_percent: 5, bonus_percent: 0, rsu_amounts: {}, ...over,
})

describe('evaluate', () => {
  it('gives every country, department and rating the default', () => {
    const tiles = evaluate(base, lists)
    expect(tiles.size).toBe(3 * 2 * 4)
    expect(tiles.get(tileKey(2, 2, 1))).toEqual({ raise: 7, promo: null, bonus: 0, rsu: 0, currency: 'EUR', from: -1 })
  })

  it('lets the later exception win where they overlap', () => {
    const tiles = evaluate(
      { ...base, exceptions: [ex({ country_ids: [2] }), ex({ rating_level_ids: [3, 4], department_ids: [1], raise_percent: 16, promotion_extra_percent: 6, bonus_percent: 0, rsu_amounts: {} })] },
      lists,
    )
    expect(tiles.get(tileKey(2, 2, 3))).toMatchObject({ raise: 12, promo: 5, from: 0 })
    expect(tiles.get(tileKey(2, 1, 3))).toMatchObject({ raise: 16, promo: 6, from: 1 })
    expect(tiles.get(tileKey(1, 2, 3))).toMatchObject({ raise: 14, promo: 5, from: -1 })
  })
})

describe('diff', () => {
  it('counts the tiles and people that change, grouped', () => {
    const before = evaluate(base, lists)
    const after = evaluate({ ...base, exceptions: [ex({ country_ids: [2] })] }, lists)
    const people = peopleByTile([{ country_id: 2, department_id: 1, rating_level_id: 3, people: 40 }])

    expect(diff(before, after, people)).toEqual({ any: true, people: 40, changes: ['14% +5% → 12% +5%'] })
    expect(diff(after, after, people).any).toBe(false)
  })
})

describe('replacedBy', () => {
  it('says which later exceptions replace an earlier one, fully or partly', () => {
    const exceptions = [ex({ country_ids: [2] }), ex({ country_ids: [2], department_ids: [1] }), ex({ country_ids: [2, 1] })]
    expect(replacedBy(exceptions, lists)).toEqual([
      { total: 2, replaced: 2, by: [2] },
      { total: 1, replaced: 1, by: [2] },
      { total: 4, replaced: 0, by: [] },
    ])
  })
})

describe('parseException', () => {
  it('reads ratings, countries, departments, the raise and the promotion', () => {
    expect(parseException('rating 9 in Germany and Sales gets 12% +5', lists)).toMatchObject({
      rating_level_ids: [3], country_ids: [2], department_ids: [2], raise: 12, promo: 5,
    })
  })

  it('reads a range of ratings, several countries and an alias', () => {
    expect(parseException('8 to 10 in India and UK, engineering: 16.5% + 6%', lists)).toMatchObject({
      rating_level_ids: [2, 3, 4], country_ids: [1, 3], department_ids: [1], raise: 16.5, promo: 6,
    })
    expect(parseException('9 and above get 13%', lists).rating_level_ids).toEqual([3, 4])
  })

  it('leaves out what it cannot find', () => {
    expect(parseException('rating 7', lists)).toEqual({
      rating_level_ids: [1], country_ids: [], department_ids: [], raise: '', promo: '', bonus: '', rsu: {},
    })
  })

  it('reads the bonus %, and the RSU as an amount for the one country named', () => {
    expect(parseException('rating 10 in India gets 18% +5 bonus 15 rsu 1 crore', lists)).toMatchObject({
      rating_level_ids: [4], country_ids: [1], raise: 18, promo: 5, bonus: 15, rsu: { 1: 10_000_000 },
    })
    expect(parseException('rating 9 in india gets 14% +5, 12% bonus and rsu 60,00,000', lists)).toMatchObject({
      rating_level_ids: [3], raise: 14, bonus: 12, rsu: { 1: 6_000_000 },
    })
    expect(parseException('rating 9 in germany gets 14% rsu 60 lakh', lists).rsu).toEqual({ 2: 6_000_000 })
    expect(parseException('rating 9 in UK gets 14% rsu £55k', lists).rsu).toEqual({ 3: 55_000 })
    expect(parseException('rating 9 in UK gets 14% rsu 1,500.50', lists).rsu).toEqual({ 3: 1500.5 })
    // Several countries, or none: each currency needs its own box.
    expect(parseException('rating 9 in India and Germany gets 14% rsu 60000', lists)).toMatchObject({ rating_level_ids: [3], rsu: {} })
  })
})

describe('the default and rule sets', () => {
  it('says which ratings still need a raise or a promotion', () => {
    const empty = { bonus: '', rsu: {} } as const
    const { lines, missing } = defaultLines(
      { 1: { raise: 7, promo: '', bonus: 3, rsu: { 1: 6_000_000, 2: '', 3: 0 } }, 2: { raise: 10, promo: '', ...empty }, 3: { raise: '', promo: 5, ...empty } },
      lists.rating_levels,
    )
    expect(lines).toEqual([{ rating_level_id: 1, raise_percent: 7, promotion_extra_percent: null, bonus_percent: 3, rsu_amounts: { 1: 6_000_000 } }])
    expect(missing).toEqual([8, 9, 10])
  })

  it('compares rule sets line by line, in order', () => {
    expect(sameRuleSet(null, base)).toBe(false)
    expect(sameRuleSet({ ...base }, base)).toBe(true)
    expect(sameRuleSet({ ...base, exceptions: [ex({})] }, base)).toBe(false)
  })

  it('compares rules without who added them', () => {
    const added = { ...ex({}), added: { by: 'Meera Iyer', at: '2026-12-23T10:00:00Z' } }
    expect(sameRuleSet({ ...base, exceptions: [added] }, { ...base, exceptions: [ex({})] })).toBe(true)
  })
})

describe('formatting and picking', () => {
  it('shows percentages without needless decimals', () => {
    expect([percent(14), percent(12.5), percent(12.25)]).toEqual(['14%', '12.5%', '12.25%'])
  })

  it('opens on the draft cycle', () => {
    const cycles = [{ id: 2, status: 'raised' }, { id: 3, status: 'draft' }] as ReviewCycleSummary[]
    expect(defaultCycle(cycles)?.id).toBe(3)
    expect(defaultCycle([])).toBeUndefined()
  })
})
