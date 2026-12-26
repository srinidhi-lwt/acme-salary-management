import type {
  CountryLine,
  DefaultLine,
  ExceptionLine,
  RaiseRulesPage,
  RatingLevel,
  ReviewCycleSummary,
  RuleSet,
} from '../../api/raiseRules'

type Lists = Pick<RaiseRulesPage, 'rating_levels' | 'countries' | 'departments'>

// A raise, what a promotion adds (null where a rating can't be promoted),
// RSUs and variable pay (amounts in the country's money; 0 = none).
export type Raise = { raise: number; promo: number | null; rsu: number; pay: number }
// What one country, department and rating gets, in which money, and the
// last override that covers it: -1 for none, else the override's index.
export type Tile = Raise & { from: number; currency: string }

export const tileKey = (countryId: number, departmentId: number, levelId: number) =>
  `${countryId}-${departmentId}-${levelId}`

export function percent(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(2).replace(/0$/, '')}%`
}

// Opens on the draft cycle if there is one, else the newest.
export function defaultCycle(cycles: ReviewCycleSummary[] | undefined): ReviewCycleSummary | undefined {
  return cycles?.find((c) => c.status === 'draft') ?? cycles?.[0]
}

const promotable = (lists: Lists, levelIds: number[]) =>
  lists.rating_levels.some((l) => l.promotion_allowed && levelIds.includes(l.id))

// Who an override is for: ratings, and countries and departments (none = every).
export type Who = Pick<ExceptionLine, 'rating_level_ids' | 'country_ids' | 'department_ids'>

// Does this exception set the raise for this country, department and rating?
export function covers(line: Who, countryId: number, departmentId: number, levelId: number): boolean {
  return (
    line.rating_level_ids.includes(levelId) &&
    (line.country_ids.length === 0 || line.country_ids.includes(countryId)) &&
    (line.department_ids.length === 0 || line.department_ids.includes(departmentId))
  )
}

// Every country, department and rating, from the default, then what the
// country changes in it, then each override in order: each part comes from the last line that covers the
// tile and sets that part. Tiles whose default isn't filled in yet are
// left out.
export function evaluate(set: RuleSet, lists: Lists): Map<string, Tile> {
  const out = new Map<string, Tile>()
  const byLevel = new Map(set.default.map((d) => [d.rating_level_id, d]))
  const byCountry = new Map(set.countries.map((l) => [`${l.country_id}-${l.rating_level_id}`, l]))
  for (const country of lists.countries) {
    for (const department of lists.departments) {
      for (const level of lists.rating_levels) {
        const base = byLevel.get(level.id)
        if (!base) continue
        const own = byCountry.get(`${country.id}-${level.id}`)
        const tile: Tile = {
          raise: own?.raise_percent ?? base.raise_percent,
          promo: level.promotion_allowed ? (own?.promotion_extra_percent ?? base.promotion_extra_percent ?? 0) : null,
          rsu: 0,
          pay: 0,
          from: -1,
          currency: country.currency,
        }
        set.exceptions.forEach((ex, index) => {
          if (!covers(ex, country.id, department.id, level.id)) return
          tile.from = index
          if (ex.raise_percent !== null) tile.raise = ex.raise_percent
          if (level.promotion_allowed && ex.promotion_extra_percent !== null) tile.promo = ex.promotion_extra_percent
          if (ex.rsu_amount !== null) tile.rsu = ex.rsu_amount
          if (ex.variable_pay_amount !== null) tile.pay = ex.variable_pay_amount
        })
        out.set(tileKey(country.id, department.id, level.id), tile)
      }
    }
  }
  return out
}

const same = (a: Raise | undefined, b: Raise | undefined) =>
  a?.raise === b?.raise && a?.promo === b?.promo && a?.rsu === b?.rsu && a?.pay === b?.pay

// Lowest and highest value of one part over a group of tiles; null when
// no tile has it (promotion where no picked rating can be promoted).
export type Range = { low: number; high: number } | null
export type Summary = { raise: Range; promo: Range; rsu: Range; pay: Range }

const widen = (r: Range, v: number | null): Range =>
  v === null ? r : r ? { low: Math.min(r.low, v), high: Math.max(r.high, v) } : { low: v, high: v }

// What everyone a draft override picks gets, part by part, from these tiles.
export function summarize(tiles: Map<string, Tile>, who: Who, lists: Lists): Summary {
  const out: Summary = { raise: null, promo: null, rsu: null, pay: null }
  for (const c of lists.countries)
    for (const d of lists.departments)
      for (const l of lists.rating_levels) {
        if (!covers(who, c.id, d.id, l.id)) continue
        const t = tiles.get(tileKey(c.id, d.id, l.id))
        if (!t) continue
        out.raise = widen(out.raise, t.raise)
        out.promo = widen(out.promo, t.promo)
        out.rsu = widen(out.rsu, t.rsu)
        out.pay = widen(out.pay, t.pay)
      }
  return out
}

export const sameRange = (a: Range, b: Range) => a?.low === b?.low && a?.high === b?.high

// "12%", "5–8%"
export function rangeLabel(r: NonNullable<Range>, format: (v: number) => string): string {
  return r.low === r.high ? format(r.low) : `${format(r.low).replace(/%$/, '')}–${format(r.high)}`
}

// For the review before saving: what each rating gets in one country for
// every department, from the default and the overrides that name no
// department; then each department that gets something else, from all
// the overrides.
export type CountryRow = { levelId: number; all: Tile; departments: { departmentId: number; tile: Tile }[] }

export function countryRules(set: RuleSet, lists: Lists, countryId: number): CountryRow[] {
  const everywhere = evaluate({ ...set, exceptions: set.exceptions.filter((e) => e.department_ids.length === 0) }, lists)
  const full = evaluate(set, lists)
  const anyDepartment = lists.departments[0]?.id
  return lists.rating_levels.flatMap((level) => {
    const all = everywhere.get(tileKey(countryId, anyDepartment, level.id))
    if (!all) return []
    const departments = lists.departments.flatMap((d) => {
      const tile = full.get(tileKey(countryId, d.id, level.id))
      return tile && !same(tile, all) ? [{ departmentId: d.id, tile }] : []
    })
    return [{ levelId: level.id, all, departments }]
  })
}

// The ratings that would get RSUs or variable pay with no raise: refused,
// as a 0% raise adds no pay line for them to sit on.
export function extrasWithoutRaise(tiles: Map<string, Tile>, lists: Lists): number[] {
  const scores = new Set<number>()
  for (const level of lists.rating_levels)
    for (const c of lists.countries)
      for (const d of lists.departments) {
        const t = tiles.get(tileKey(c.id, d.id, level.id))
        if (t && t.raise === 0 && (t.rsu > 0 || t.pay > 0)) scores.add(level.score)
      }
  return [...scores].sort((a, b) => a - b)
}

// What changes between two evaluations: whether anything does, and the
// people rated where it does. Tile counts stay internal: never shown.
export function diff(before: Map<string, Tile>, after: Map<string, Tile>, people: Map<string, number>) {
  let tiles = 0
  let rated = 0
  for (const [key, now] of after) {
    if (same(before.get(key), now)) continue
    tiles += 1
    rated += people.get(key) ?? 0
  }
  return { any: tiles > 0, people: rated }
}

export function peopleByTile(rated: RaiseRulesPage['rated']): Map<string, number> {
  return new Map(rated.map((r) => [tileKey(r.country_id, r.department_id, r.rating_level_id), r.people]))
}

export function employeesLabel(count: number): string {
  return count === 1 ? '1 employee' : `${count.toLocaleString('en-IN')} employees`
}

// For each exception, how many of its tiles later exceptions replace,
// and by which ones.
export function replacedBy(exceptions: ExceptionLine[], lists: Lists) {
  return exceptions.map((line, index) => {
    let total = 0
    let replaced = 0
    const by = new Set<number>()
    for (const c of lists.countries)
      for (const d of lists.departments)
        for (const l of lists.rating_levels) {
          if (!covers(line, c.id, d.id, l.id)) continue
          total += 1
          let last = -1
          exceptions.forEach((later, j) => {
            if (j > index && covers(later, c.id, d.id, l.id)) last = j
          })
          if (last >= 0) {
            replaced += 1
            by.add(last)
          }
        }
    return { total, replaced, by: [...by].sort((a, b) => a - b) }
  })
}

// ---- Editing ----

// The default as typed: raise and promotion boxes per rating.
export type DefaultDraft = Record<number, { raise: number | ''; promo: number | '' }>


export function defaultDraft(set: RuleSet | null, levels: RatingLevel[]): DefaultDraft {
  const byLevel = new Map(set?.default.map((d) => [d.rating_level_id, d]))
  return Object.fromEntries(
    levels.map((l) => {
      const line = byLevel.get(l.id)
      return [
        l.id,
        {
          raise: line?.raise_percent ?? '',
          promo: line?.promotion_extra_percent ?? '',
        },
      ]
    }),
  )
}

// The default lines that are filled in; the ones still missing.
export function defaultLines(draft: DefaultDraft, levels: RatingLevel[]) {
  const lines: DefaultLine[] = []
  const missing: number[] = []
  for (const level of levels) {
    const { raise, promo } = draft[level.id] ?? { raise: '', promo: '' }
    if (raise === '' || (level.promotion_allowed && promo === '')) {
      missing.push(level.score)
      continue
    }
    lines.push({
      rating_level_id: level.id,
      raise_percent: raise,
      promotion_extra_percent: level.promotion_allowed ? (promo as number) : null,
    })
  }
  return { lines, missing }
}

// What countries change in the default, as typed: "country-rating" keys.
// An empty box follows the default.
export type CountryDraft = Record<string, { raise: number | ''; promo: number | '' }>

export const countryKey = (countryId: number, levelId: number) => `${countryId}-${levelId}`

export const countryDraft = (lines: CountryLine[]): CountryDraft =>
  Object.fromEntries(
    lines.map((l) => [
      countryKey(l.country_id, l.rating_level_id),
      { raise: l.raise_percent ?? '', promo: l.promotion_extra_percent ?? '' },
    ]),
  )

// The country lines typed: only the parts that differ from the default.
export function countryLines(draft: CountryDraft, defaults: DefaultDraft, lists: Lists): CountryLine[] {
  const differs = (own: number | '', base: number | '') => (own === '' || own === base ? null : own)
  return lists.countries.flatMap((c) =>
    lists.rating_levels.flatMap((l) => {
      const own = draft[countryKey(c.id, l.id)]
      if (!own) return []
      const raise = differs(own.raise, defaults[l.id].raise)
      const promo = l.promotion_allowed ? differs(own.promo, defaults[l.id].promo) : null
      if (raise === null && promo === null) return []
      return [{ country_id: c.id, rating_level_id: l.id, raise_percent: raise, promotion_extra_percent: promo }]
    }),
  )
}

// One country's part of a rule set: its own numbers and its overrides.
export const forCountry = (set: RuleSet, countryId: number): RuleSet => ({
  ...set,
  countries: set.countries.filter((l) => l.country_id === countryId),
  exceptions: set.exceptions.filter((l) => l.country_ids.includes(countryId)),
})

// The place of a country's override on the page; its number counts within the country.
export const overrideId = (countryId: number, index: number) => `rule-override-${countryId}-${index + 1}`

// How many numbers a country changes, and overrides it has.
export function changesIn(set: RuleSet, countryId: number): number {
  const own = forCountry(set, countryId)
  const numbers = own.countries.flatMap((l) => [l.raise_percent, l.promotion_extra_percent]).filter((v) => v !== null)
  return numbers.length + own.exceptions.length
}

// An override as it is being written. An empty box means keep.
export type ExceptionDraft = {
  rating_level_ids: number[]
  country_ids: number[]
  department_ids: number[]
  raise: number | ''
  promo: number | ''
  rsu: number | ''
  pay: number | ''
}

export const emptyException: ExceptionDraft = {
  rating_level_ids: [],
  country_ids: [],
  department_ids: [],
  raise: '',
  promo: '',
  rsu: '',
  pay: '',
}

const orKeep = (value: number | null) => (value === null ? '' : value)
const orNull = (value: number | '') => (value === '' ? null : value)

export function toDraft(line: ExceptionLine): ExceptionDraft {
  return {
    rating_level_ids: line.rating_level_ids,
    country_ids: line.country_ids,
    department_ids: line.department_ids,
    raise: orKeep(line.raise_percent),
    promo: orKeep(line.promotion_extra_percent),
    rsu: orKeep(line.rsu_amount),
    pay: orKeep(line.variable_pay_amount),
  }
}

// The one country an override names, whose money its RSUs and variable pay are in.
export function oneCountry(draft: Pick<ExceptionDraft, 'country_ids'>, lists: Lists) {
  return draft.country_ids.length === 1 ? lists.countries.find((c) => c.id === draft.country_ids[0]) : undefined
}

// The override, once it is complete; what is still missing otherwise.
export function fromDraft(draft: ExceptionDraft, lists: Lists): { line?: ExceptionLine; missing?: string } {
  if (draft.rating_level_ids.length === 0) return { missing: 'Pick a rating' }
  const promo = promotable(lists, draft.rating_level_ids)
  const country = oneCountry(draft, lists)
  const pay = country ? draft.pay : ''
  const rsu = country ? draft.rsu : ''
  if ([draft.raise, promo ? draft.promo : '', rsu, pay].every((v) => v === ''))
    return { missing: 'Type at least one part: raise, promotion, variable pay or RSUs' }
  const order = (ids: number[], list: { id: number }[]) => list.map((x) => x.id).filter((id) => ids.includes(id))
  return {
    line: {
      rating_level_ids: order(draft.rating_level_ids, lists.rating_levels),
      country_ids: order(draft.country_ids, lists.countries),
      department_ids: order(draft.department_ids, lists.departments),
      raise_percent: orNull(draft.raise),
      promotion_extra_percent: promo ? orNull(draft.promo) : null,
      rsu_amount: orNull(rsu),
      variable_pay_amount: orNull(pay),
    },
  }
}

export const needsPromotion = (draft: ExceptionDraft, lists: Lists) => promotable(lists, draft.rating_level_ids)

// The rule itself, without who added it.
export const plain = (line: ExceptionLine): ExceptionLine => ({ ...line, added: undefined })

export const sameLine = (a: ExceptionLine, b: ExceptionLine) => JSON.stringify(plain(a)) === JSON.stringify(plain(b))

// Only the parts a default line sets: the server also sends an empty
// variable_pay_amount, which a typed default never has.
const plainDefault = (lines: RuleSet['default']) =>
  lines.map((l) => [l.rating_level_id, l.raise_percent, l.promotion_extra_percent ?? null])

export const sameDefault = (a: RuleSet['default'] | undefined, b: RuleSet['default']) =>
  !!a && JSON.stringify(plainDefault(a)) === JSON.stringify(plainDefault(b))

const sameCountries = (a: CountryLine[], b: CountryLine[]) => {
  const parts = (lines: CountryLine[]) =>
    lines.map((l) => [l.country_id, l.rating_level_id, l.raise_percent, l.promotion_extra_percent])
  return JSON.stringify(parts(a)) === JSON.stringify(parts(b))
}

// The same lines, in the same order?
export function sameRuleSet(a: RuleSet | null, b: RuleSet): boolean {
  if (!a) return false
  return (
    sameDefault(a.default, b.default) &&
    sameCountries(a.countries, b.countries) &&
    a.exceptions.length === b.exceptions.length &&
    a.exceptions.every((line, i) => sameLine(line, b.exceptions[i]))
  )
}

// Each country and department an override names, as "country-department"
// keys; 0 stands for every country or every department.
const pairs = (who: Who) =>
  (who.country_ids.length ? who.country_ids : [0]).flatMap((c) =>
    (who.department_ids.length ? who.department_ids : [0]).map((d) => `${c}-${d}`),
  )

// The country and department pairs other overrides for this rating already
// name, and which override names each. \`skip\` is the override being changed.
export function takenPairs(exceptions: ExceptionLine[], ratingId: number | undefined, skip: number | null) {
  const taken = new Map<string, number>()
  if (ratingId === undefined) return taken
  exceptions.forEach((line, index) => {
    if (index === skip || !line.rating_level_ids.includes(ratingId)) return
    for (const key of pairs(line)) if (!taken.has(key)) taken.set(key, index)
  })
  return taken
}

// Which pairs of this draft another override for its rating already names.
export const clashes = (who: Who, taken: Map<string, number>) =>
  pairs(who).flatMap((key) => (taken.has(key) ? [{ key, override: taken.get(key)! }] : []))

// Overrides in the order of the tabs. Only the order within a country
// matters to what its employees get.
export const inTabOrder = (lines: ExceptionLine[], countries: { id: number }[]): ExceptionLine[] =>
  countries.flatMap((c) => lines.filter((line) => line.country_ids.includes(c.id)))

// Older overrides could name several ratings or countries, or every
// country; now each is for one rating, in one country's tab. The same
// override once per rating and country gives the same raises.
export const oneCountryEach = (lines: ExceptionLine[], countries: { id: number }[]): ExceptionLine[] => {
  const each = lines.flatMap((line) =>
    line.rating_level_ids.flatMap((id) =>
      (line.country_ids.length ? line.country_ids : countries.map((c) => c.id)).map((id) => [id]).map((country_ids) => ({
        ...line,
        rating_level_ids: [id],
        country_ids,
      })),
    ),
  )
  return inTabOrder(each, countries)
}

// "9 and 10", "8, 9 and 10"
export function andList(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}
