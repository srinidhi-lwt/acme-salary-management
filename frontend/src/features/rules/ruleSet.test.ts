import { describe, expect, it } from 'vitest'

import type { ExceptionLine, RaiseRulesPage, ReviewCycleSummary, RuleSet } from '../../api/raiseRules'
import {
  changesIn,
  clashes,
  countryDraft,
  countryLines,
  countryRules,
  defaultCycle,
  defaultLines,
  diff,
  evaluate,
  extrasWithoutRaise,
  fromDraft,
  oneCountryEach,
  peopleByTile,
  percent,
  rangeLabel,
  replacedBy,
  sameRuleSet,
  summarize,
  takenPairs,
  tileKey,
} from './ruleSet'
import type { ExceptionDraft } from './ruleSet'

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
    { rating_level_id: 1, raise_percent: 7, promotion_extra_percent: null },
    { rating_level_id: 2, raise_percent: 10, promotion_extra_percent: 5 },
    { rating_level_id: 3, raise_percent: 14, promotion_extra_percent: 5 },
    { rating_level_id: 4, raise_percent: 18, promotion_extra_percent: 5 },
  ],
  countries: [],
  exceptions: [],
}

const ex = (over: Partial<ExceptionLine>): ExceptionLine => ({
  rating_level_ids: [3], country_ids: [], department_ids: [], raise_percent: 12, promotion_extra_percent: 5, rsu_amount: null, variable_pay_amount: null, ...over,
})

describe('evaluate', () => {
  it('gives every country, department and rating the default', () => {
    const tiles = evaluate(base, lists)
    expect(tiles.size).toBe(3 * 2 * 4)
    expect(tiles.get(tileKey(2, 2, 1))).toEqual({ raise: 7, promo: null, rsu: 0, pay: 0, from: -1, currency: 'EUR' })
  })

  it('lets the later exception win where they overlap', () => {
    const tiles = evaluate(
      { ...base, exceptions: [ex({ country_ids: [2] }), ex({ rating_level_ids: [3, 4], department_ids: [1], raise_percent: 16, promotion_extra_percent: 6 })] },
      lists,
    )
    expect(tiles.get(tileKey(2, 2, 3))).toMatchObject({ raise: 12, promo: 5, from: 0 })
    expect(tiles.get(tileKey(2, 1, 3))).toMatchObject({ raise: 16, promo: 6, from: 1 })
    expect(tiles.get(tileKey(1, 2, 3))).toMatchObject({ raise: 14, promo: 5, from: -1 })
  })

  it('takes from an override only the parts it sets; the rest stay', () => {
    const pay = ex({ rating_level_ids: [4], country_ids: [1], raise_percent: null, promotion_extra_percent: null, variable_pay_amount: 500_000 })
    const rsu = ex({ rating_level_ids: [3, 4], country_ids: [1], department_ids: [1], raise_percent: null, promotion_extra_percent: null, rsu_amount: 200_000 })
    const tiles = evaluate({ ...base, exceptions: [pay, rsu] }, lists)

    expect(tiles.get(tileKey(1, 1, 4))).toMatchObject({ raise: 18, promo: 5, rsu: 200_000, pay: 500_000, from: 1, currency: 'INR' })
    expect(tiles.get(tileKey(1, 2, 4))).toMatchObject({ raise: 18, promo: 5, rsu: 0, pay: 500_000, from: 0 })
    expect(tiles.get(tileKey(2, 2, 4))).toMatchObject({ raise: 18, promo: 5, rsu: 0, pay: 0, from: -1 })
    expect(tiles.get(tileKey(1, 1, 3))).toMatchObject({ raise: 14, promo: 5, rsu: 200_000, pay: 0 })
  })
})

describe('what a country changes', () => {
  const typed = { '1-3': { raise: 16, promo: '' }, '1-2': { raise: 10, promo: 7 }, '2-1': { raise: '', promo: '' } } as const
  const draft = Object.fromEntries(base.default.map((d) => [d.rating_level_id, { raise: d.raise_percent, promo: d.promotion_extra_percent ?? ('' as const) }]))

  it('keeps only what differs from the default', () => {
    const lines = countryLines(typed, draft, lists)
    expect(lines).toEqual([
      { country_id: 1, rating_level_id: 2, raise_percent: null, promotion_extra_percent: 7 },
      { country_id: 1, rating_level_id: 3, raise_percent: 16, promotion_extra_percent: null },
    ])
    expect(countryDraft(lines)['1-3']).toEqual({ raise: 16, promo: '' })
    expect(changesIn({ ...base, countries: lines, exceptions: [ex({ country_ids: [1] })] }, 1)).toBe(3)
    expect(sameRuleSet({ ...base, countries: lines }, base)).toBe(false)
  })

  it('wins over the default in that country, follows it for the rest, and gives way to an override', () => {
    const higher = base.default.map((d) => (d.rating_level_id === 3 ? { ...d, raise_percent: 15, promotion_extra_percent: 6 } : d))
    const tiles = evaluate({ default: higher, countries: countryLines(typed, draft, lists), exceptions: [ex({ country_ids: [1], department_ids: [2], raise_percent: 18, promotion_extra_percent: null })] }, lists)
    expect(tiles.get(tileKey(1, 1, 3))).toMatchObject({ raise: 16, promo: 6 })
    expect(tiles.get(tileKey(1, 2, 3))).toMatchObject({ raise: 18, promo: 6 })
    expect(tiles.get(tileKey(2, 1, 3))).toMatchObject({ raise: 15, promo: 6 })
  })
})

describe('extrasWithoutRaise', () => {
  it('names ratings that would get RSUs or variable pay with no raise', () => {
    const zero = { ...base, default: base.default.map((d) => (d.rating_level_id === 1 ? { ...d, raise_percent: 0 } : d)) }
    const tiles = evaluate({ ...zero, exceptions: [ex({ rating_level_ids: [1, 2], country_ids: [1], raise_percent: null, promotion_extra_percent: null, rsu_amount: 5_000 })] }, lists)
    expect(extrasWithoutRaise(tiles, lists)).toEqual([7])
    expect(extrasWithoutRaise(evaluate(zero, lists), lists)).toEqual([])
  })
})

describe('fromDraft', () => {
  const draft: ExceptionDraft = { rating_level_ids: [4], country_ids: [], department_ids: [], raise: '', promo: '', rsu: '', pay: '' }

  it('needs at least one part; an empty box is keep', () => {
    expect(fromDraft({ ...draft }, lists).missing).toBe('Type at least one part: raise, promotion, variable pay or RSUs')
    expect(fromDraft({ ...draft, raise: 12 }, lists).line).toMatchObject({
      raise_percent: 12, promotion_extra_percent: null, rsu_amount: null, variable_pay_amount: null,
    })
  })

  it('keeps variable pay and RSUs, amounts, only with exactly one country', () => {
    expect(fromDraft({ ...draft, country_ids: [1], pay: 500_000, rsu: 200_000 }, lists).line).toMatchObject({
      variable_pay_amount: 500_000, rsu_amount: 200_000,
    })
    for (const country_ids of [[1, 2], []])
      expect(fromDraft({ ...draft, country_ids, pay: 500_000, rsu: 200_000 }, lists).missing).toBe(
        'Type at least one part: raise, promotion, variable pay or RSUs',
      )
  })
})

describe('diff', () => {
  it('counts the people where anything changes', () => {
    const before = evaluate(base, lists)
    const after = evaluate({ ...base, exceptions: [ex({ country_ids: [2] })] }, lists)
    const people = peopleByTile([{ country_id: 2, department_id: 1, rating_level_id: 3, people: 40 }])

    expect(diff(before, after, people)).toEqual({ any: true, people: 40 })
    const pay = evaluate({ ...base, exceptions: [ex({ rating_level_ids: [4], country_ids: [1], raise_percent: null, promotion_extra_percent: null, variable_pay_amount: 500_000, rsu_amount: 10_000 })] }, lists)
    expect(diff(before, pay, people).any).toBe(true)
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

describe('the default and rule sets', () => {
  it('says which ratings still need a raise or a promotion', () => {
    const { lines, missing } = defaultLines(
      { 1: { raise: 7, promo: '' }, 2: { raise: 10, promo: '' }, 3: { raise: '', promo: 5 } },
      lists.rating_levels,
    )
    expect(lines).toEqual([{ rating_level_id: 1, raise_percent: 7, promotion_extra_percent: null }])
    expect(missing).toEqual([8, 9, 10])
  })

  it('compares rule sets line by line, in order', () => {
    expect(sameRuleSet(null, base)).toBe(false)
    expect(sameRuleSet({ ...base }, base)).toBe(true)
    expect(sameRuleSet({ ...base, exceptions: [ex({})] }, base)).toBe(false)
  })

  it('compares default lines by their parts: the empty amounts the server sends are no change', () => {
    const fromServer = { ...base, default: base.default.map((d) => ({ ...d, rsu_amount: null, variable_pay_amount: null })) }
    expect(sameRuleSet(fromServer, base)).toBe(true)
    expect(sameRuleSet(fromServer, { ...base, default: base.default.map((d) => ({ ...d, raise_percent: d.raise_percent + 1 })) })).toBe(false)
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

describe('summarize', () => {
  it('gives what everyone picked gets, part by part, as a range where they differ', () => {
    const set = {
      ...base,
      exceptions: [
        ex({ rating_level_ids: [4], country_ids: [1], raise_percent: null, promotion_extra_percent: null, variable_pay_amount: 500000 }),
        ex({ rating_level_ids: [2, 3, 4], department_ids: [1], raise_percent: 12, promotion_extra_percent: null }),
        ex({ rating_level_ids: [4], department_ids: [1], raise_percent: null, promotion_extra_percent: 8 }),
      ],
    }
    const tiles = evaluate(set, lists)
    // Rated 10 in India, Engineering: 12% from override 2, +8% from 3, pay from 1.
    expect(summarize(tiles, { rating_level_ids: [4], country_ids: [1], department_ids: [1] }, lists)).toEqual({
      raise: { low: 12, high: 12 }, promo: { low: 8, high: 8 }, rsu: { low: 0, high: 0 }, pay: { low: 500000, high: 500000 },
    })
    // Rated 7 to 10 in every country: promotion only where it can apply.
    const all = summarize(tiles, { rating_level_ids: [1, 2, 3, 4], country_ids: [], department_ids: [] }, lists)
    expect(all.raise).toEqual({ low: 7, high: 18 })
    expect(all.promo).toEqual({ low: 5, high: 8 })
    expect(rangeLabel(all.raise!, percent)).toBe('7–18%')
    expect(rangeLabel({ low: 12, high: 12 }, percent)).toBe('12%')
  })

  it('has no promotion when no picked rating can be promoted', () => {
    expect(summarize(evaluate(base, lists), { rating_level_ids: [1], country_ids: [], department_ids: [] }, lists).promo).toBeNull()
  })
})

describe('oneCountryEach', () => {
  it('splits an older override for several ratings and countries into one each, with the same raises', () => {
    const old = ex({ rating_level_ids: [3, 4], country_ids: [1, 2], department_ids: [1], raise_percent: 16 })
    const split = oneCountryEach([old], lists.countries)
    expect(split.map((l) => [l.rating_level_ids, l.country_ids])).toEqual([[[3], [1]], [[4], [1]], [[3], [2]], [[4], [2]]])
    const raises = (set: RuleSet) => [...evaluate(set, lists).values()].map(({ from: _from, ...rest }) => rest)
    expect(raises({ ...base, exceptions: split })).toEqual(raises({ ...base, exceptions: [old] }))
  })

  it('puts an older override for every country in each country’s tab, with the same raises', () => {
    const old = [ex({ country_ids: [], department_ids: [2], raise_percent: 15 }), ex({ country_ids: [2], raise_percent: 11 })]
    const split = oneCountryEach(old, lists.countries)
    expect(split.map((l) => [l.country_ids, l.raise_percent])).toEqual([[[1], 15], [[2], 15], [[2], 11], [[3], 15]])
    const raises = (exceptions: ExceptionLine[]) => [...evaluate({ ...base, exceptions }, lists).values()].map((t) => t.raise)
    expect(raises(split)).toEqual(raises(old))
  })
})

describe('takenPairs and clashes', () => {
  it('finds the countries and departments another override already names for the same rating', () => {
    const lines = [
      ex({ rating_level_ids: [4], country_ids: [1], department_ids: [1] }), // 10 · India · Engineering
      ex({ rating_level_ids: [4], country_ids: [], department_ids: [2] }), // 10 · every country · Sales
      ex({ rating_level_ids: [3], country_ids: [1], department_ids: [1] }), // 9 · India · Engineering
    ]
    const taken = takenPairs(lines, 4, null)
    expect([...taken]).toEqual([['1-1', 0], ['0-2', 1]])
    expect(clashes({ rating_level_ids: [4], country_ids: [1, 2], department_ids: [1] }, taken)).toEqual([{ key: '1-1', override: 0 }])
    expect(clashes({ rating_level_ids: [4], country_ids: [2], department_ids: [1] }, taken)).toEqual([])
    // The override being changed doesn't count against itself.
    expect(takenPairs(lines, 4, 0).has('1-1')).toBe(false)
    expect(takenPairs(lines, undefined, null).size).toBe(0)
  })
})

describe('countryRules', () => {
  it('gives each rating for every department in a country, then the departments that get something else', () => {
    const set = {
      ...base,
      exceptions: [
        ex({ rating_level_ids: [3], country_ids: [1], department_ids: [], raise_percent: 12, promotion_extra_percent: null }),
        ex({ rating_level_ids: [3], country_ids: [1], department_ids: [1], raise_percent: 16, promotion_extra_percent: null }),
        ex({ rating_level_ids: [4], country_ids: [2], department_ids: [1], raise_percent: 20, promotion_extra_percent: null }),
      ],
    }
    const india = countryRules(set, lists, 1)
    expect(india.map((r) => [r.levelId, r.all.raise, r.departments.map((d) => [d.departmentId, d.tile.raise])])).toEqual([
      [1, 7, []],
      [2, 10, []],
      [3, 12, [[1, 16]]],
      [4, 18, []],
    ])
    // Germany's override doesn't show in India.
    expect(countryRules(set, lists, 2).find((r) => r.levelId === 4)!.departments).toEqual([
      { departmentId: 1, tile: expect.objectContaining({ raise: 20, currency: 'EUR' }) },
    ])
  })
})
