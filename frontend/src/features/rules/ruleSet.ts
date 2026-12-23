import type {
  DefaultLine,
  ExceptionLine,
  RaiseRulesPage,
  RatingLevel,
  ReviewCycleSummary,
  RsuAmounts,
  RuleSet,
} from '../../api/raiseRules'
import { formatMoney } from '../../lib/format'

type Lists = Pick<RaiseRulesPage, 'rating_levels' | 'countries' | 'departments'>

// A raise, what a promotion adds (null where a rating can't be promoted),
// the year-end bonus (% of salary) and the RSU grant (an amount in the
// tile's currency); 0 = none.
export type Raise = { raise: number; promo: number | null; bonus: number; rsu: number; currency?: string }
// What one country, department and rating gets, and the line that set it:
// -1 for the default, else the exception's index.
export type Tile = Raise & { from: number }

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

// Does this exception set the raise for this country, department and rating?
export function covers(line: ExceptionLine, countryId: number, departmentId: number, levelId: number): boolean {
  return (
    line.rating_level_ids.includes(levelId) &&
    (line.country_ids.length === 0 || line.country_ids.includes(countryId)) &&
    (line.department_ids.length === 0 || line.department_ids.includes(departmentId))
  )
}

// Every country, department and rating, from the default and then each
// exception in order: the last line that covers a tile wins. Tiles whose
// default isn't filled in yet are left out.
export function evaluate(set: RuleSet, lists: Lists): Map<string, Tile> {
  const out = new Map<string, Tile>()
  const byLevel = new Map(set.default.map((d) => [d.rating_level_id, d]))
  for (const country of lists.countries) {
    for (const department of lists.departments) {
      for (const level of lists.rating_levels) {
        let line: DefaultLine | ExceptionLine | undefined = byLevel.get(level.id)
        let from = -1
        set.exceptions.forEach((ex, index) => {
          if (covers(ex, country.id, department.id, level.id)) {
            line = ex
            from = index
          }
        })
        if (!line) continue
        out.set(tileKey(country.id, department.id, level.id), {
          raise: line.raise_percent,
          promo: level.promotion_allowed ? (line.promotion_extra_percent ?? 0) : null,
          bonus: line.bonus_percent ?? 0,
          rsu: line.rsu_amounts?.[String(country.id)] ?? 0,
          currency: country.currency,
          from,
        })
      }
    }
  }
  return out
}

const same = (a: Raise | undefined, b: Raise | undefined) =>
  a?.raise === b?.raise && a?.promo === b?.promo && a?.bonus === b?.bonus && a?.rsu === b?.rsu

export const raiseLabel = ({ raise, promo, bonus, rsu, currency }: Raise) =>
  [
    promo === null ? percent(raise) : `${percent(raise)} +${percent(promo)}`,
    bonus ? `bonus ${percent(bonus)}` : '',
    rsu ? `RSU ${currency ? formatMoney(rsu, currency) : rsu}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

// What changes between two evaluations: whether anything does, the
// people rated where it does, and each change, most common first
// ("12% +5% → 13% +5%"). Tile counts stay internal: never shown.
export function diff(before: Map<string, Tile>, after: Map<string, Tile>, people: Map<string, number>) {
  const groups = new Map<string, number>()
  let tiles = 0
  let rated = 0
  for (const [key, now] of after) {
    const was = before.get(key)
    if (same(was, now)) continue
    tiles += 1
    rated += people.get(key) ?? 0
    const label = `${was ? raiseLabel(was) : 'not set'} → ${raiseLabel(now)}`
    groups.set(label, (groups.get(label) ?? 0) + 1)
  }
  return {
    any: tiles > 0,
    people: rated,
    changes: [...groups].sort((a, b) => b[1] - a[1]).map(([label]) => label),
  }
}

export function peopleByTile(rated: RaiseRulesPage['rated']): Map<string, number> {
  return new Map(rated.map((r) => [tileKey(r.country_id, r.department_id, r.rating_level_id), r.people]))
}

export function peopleLabel(people: number): string {
  return people === 1 ? '1 person' : `${people.toLocaleString('en-IN')} people`
}

// The people rated where an exception applies.
export function peopleCovered(line: ExceptionLine, lists: Lists, people: Map<string, number>): number {
  let rated = 0
  for (const c of lists.countries)
    for (const d of lists.departments)
      for (const l of lists.rating_levels)
        if (covers(line, c.id, d.id, l.id)) rated += people.get(tileKey(c.id, d.id, l.id)) ?? 0
  return rated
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

// RSU boxes as typed: country id => amount; an empty box means none.
export type RsuDraft = Record<number, number | ''>

// The default as typed: raise, promotion and bonus boxes per rating, and
// an RSU box per country. An empty bonus or RSU box means none.
export type DefaultDraft = Record<number, { raise: number | ''; promo: number | ''; bonus: number | ''; rsu: RsuDraft }>

// An empty box is none (0); 0 shows as an empty box.
const orZero = (value: number | '') => (value === '' ? 0 : value)
const orEmpty = (value: number | undefined) => (value ? value : '')

const rsuDraft = (amounts: RsuAmounts | undefined): RsuDraft =>
  Object.fromEntries(Object.entries(amounts ?? {}).map(([id, amount]) => [Number(id), orEmpty(amount)]))

// Only the amounts given, for the countries kept (every one when none named).
export function rsuAmounts(draft: RsuDraft, countryIds: number[] = []): RsuAmounts {
  return Object.fromEntries(
    Object.entries(draft)
      .filter(([id, amount]) => amount !== '' && amount > 0 && (countryIds.length === 0 || countryIds.includes(Number(id))))
      .map(([id, amount]) => [id, amount as number]),
  )
}

const anyRsu = (draft: RsuDraft) => Object.values(draft).some((amount) => orZero(amount) > 0)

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
          bonus: orEmpty(line?.bonus_percent),
          rsu: rsuDraft(line?.rsu_amounts),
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
    const { raise, promo, bonus, rsu } = draft[level.id] ?? { raise: '', promo: '', bonus: '', rsu: {} }
    if (raise === '' || (level.promotion_allowed && promo === '')) {
      missing.push(level.score)
      continue
    }
    lines.push({
      rating_level_id: level.id,
      raise_percent: raise,
      promotion_extra_percent: level.promotion_allowed ? (promo as number) : null,
      bonus_percent: orZero(bonus),
      rsu_amounts: rsuAmounts(rsu),
    })
  }
  return { lines, missing }
}

// An exception as it is being written.
export type ExceptionDraft = {
  rating_level_ids: number[]
  country_ids: number[]
  department_ids: number[]
  raise: number | ''
  promo: number | ''
  bonus: number | ''
  rsu: RsuDraft
}

export const emptyException: ExceptionDraft = {
  rating_level_ids: [],
  country_ids: [],
  department_ids: [],
  raise: '',
  promo: '',
  bonus: '',
  rsu: {},
}

export function toDraft(line: ExceptionLine): ExceptionDraft {
  return {
    rating_level_ids: line.rating_level_ids,
    country_ids: line.country_ids,
    department_ids: line.department_ids,
    raise: line.raise_percent,
    promo: line.promotion_extra_percent ?? '',
    bonus: orEmpty(line.bonus_percent),
    rsu: rsuDraft(line.rsu_amounts),
  }
}

// The exception, once it is complete; what is still missing otherwise.
export function fromDraft(draft: ExceptionDraft, lists: Lists): { line?: ExceptionLine; missing?: string } {
  if (draft.rating_level_ids.length === 0) return { missing: 'Pick a rating' }
  if (draft.raise === '') return { missing: 'Type the raise' }
  const promo = promotable(lists, draft.rating_level_ids)
  if (promo && draft.promo === '') return { missing: 'Type what a promotion adds' }
  if (draft.raise === 0 && (orZero(draft.bonus) > 0 || anyRsu(rsuAmounts(draft.rsu, draft.country_ids))))
    return { missing: 'A bonus or RSU needs a raise: there is none without one' }
  const order = (ids: number[], list: { id: number }[]) => list.map((x) => x.id).filter((id) => ids.includes(id))
  return {
    line: {
      rating_level_ids: order(draft.rating_level_ids, lists.rating_levels),
      country_ids: order(draft.country_ids, lists.countries),
      department_ids: order(draft.department_ids, lists.departments),
      raise_percent: draft.raise,
      promotion_extra_percent: promo ? (draft.promo as number) : null,
      bonus_percent: orZero(draft.bonus),
      rsu_amounts: rsuAmounts(draft.rsu, draft.country_ids),
    },
  }
}

export const needsPromotion = (draft: ExceptionDraft, lists: Lists) => promotable(lists, draft.rating_level_ids)

// The rule itself, without who added it.
export const plain = (line: ExceptionLine): ExceptionLine => ({ ...line, added: undefined })

export const sameLine = (a: ExceptionLine, b: ExceptionLine) => JSON.stringify(plain(a)) === JSON.stringify(plain(b))

export const sameDefault = (a: RuleSet['default'] | undefined, b: RuleSet['default']) => JSON.stringify(a) === JSON.stringify(b)

// The same lines, in the same order?
export function sameRuleSet(a: RuleSet | null, b: RuleSet): boolean {
  if (!a) return false
  return (
    sameDefault(a.default, b.default) &&
    a.exceptions.length === b.exceptions.length &&
    a.exceptions.every((line, i) => sameLine(line, b.exceptions[i]))
  )
}

// ---- Typing an exception ----

const ALIASES: Record<string, string> = { uk: 'GB', usa: 'US', us: 'US', america: 'US', britain: 'GB' }

// Reads "rating 10 in India gets 18% +5 bonus 15 rsu 1 crore" into an
// exception: the ratings (also "8 to 10", "8 and above"), countries (by
// name or code), departments, the raise (the number with %), what a
// promotion adds (the number after +), the bonus % (the number after, or
// before, "bonus") and the RSU amount (after "rsu": 60,00,000, 60 lakh,
// 1 crore, 75k), for the one country named; with several, type each in its
// box.
const NUMBER = String.raw`(\d+(?:\.\d+)?)\s*%?`
function takeNamed(text: string, name: string): [number | '', string] {
  const after = new RegExp(String.raw`\b${name}s?\s*(?:of\s*)?${NUMBER}`)
  const before = new RegExp(String.raw`${NUMBER}\s*(?:in\s*)?\b${name}s?\b`)
  const match = after.exec(text) ?? before.exec(text)
  return match ? [Number(match[1]), text.replace(match[0], ' ')] : ['', text]
}

const UNITS: Record<string, number> = { k: 1e3, l: 1e5, lac: 1e5, lacs: 1e5, lakh: 1e5, lakhs: 1e5, cr: 1e7, crore: 1e7, crores: 1e7, m: 1e6, mn: 1e6, million: 1e6 }
const AMOUNT = String.raw`(\d[\d,]*(?:\.\d+)?)\s*(k|lakhs?|lacs?|l|crores?|cr|million|mn|m)?\b`
function takeAmount(text: string, name: string): [number | '', string] {
  const match = new RegExp(String.raw`\b${name}s?\s*(?:of\s*)?[₹$£€]?\s*${AMOUNT}`).exec(text)
  if (!match) return ['', text]
  const amount = Number(match[1].replace(/,/g, '')) * (match[2] ? UNITS[match[2]] : 1)
  return [Math.round(amount * 100) / 100, text.replace(match[0], ' ')]
}

export function parseException(text: string, lists: Lists): ExceptionDraft {
  const [bonus, noBonus] = takeNamed(` ${text.toLowerCase()} `, 'bonus')
  const [rsu, lower] = takeAmount(noBonus, 'rsu')
  const promoMatch = /\+\s*(\d+(?:\.\d+)?)\s*%?/.exec(lower)
  const withoutPromo = lower.replace(/\+\s*\d+(?:\.\d+)?\s*%?/g, ' ')
  const raiseMatch = /(\d+(?:\.\d+)?)\s*%/.exec(withoutPromo)
  const rest = withoutPromo.replace(/\d+(?:\.\d+)?\s*%/g, ' ')
  const word = (w: string) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(rest)

  const scores = lists.rating_levels.map((l) => l.score)
  let picked: number[] = []
  const range = /\b(\d{1,2})\s*(?:to|-|–)\s*(\d{1,2})\b/.exec(rest)
  const above = /\b(\d{1,2})\s*(?:and above|or more|and up)\b/.exec(rest)
  if (range) picked = scores.filter((s) => s >= Number(range[1]) && s <= Number(range[2]))
  else if (above) picked = scores.filter((s) => s >= Number(above[1]))
  else picked = scores.filter((s) => new RegExp(`(^|[^0-9.])${s}($|[^0-9.%])`).test(rest))

  const codes = new Set(
    Object.entries(ALIASES)
      .filter(([alias]) => word(alias))
      .map(([, code]) => code),
  )
  const countries = lists.countries.filter((c) => word(c.name.toLowerCase()) || codes.has(c.code))
  const departments = lists.departments.filter((d) => word(d.name.toLowerCase()))

  return {
    rating_level_ids: lists.rating_levels.filter((l) => picked.includes(l.score)).map((l) => l.id),
    country_ids: countries.map((c) => c.id),
    department_ids: departments.map((d) => d.id),
    raise: raiseMatch ? Number(raiseMatch[1]) : '',
    promo: promoMatch ? Number(promoMatch[1]) : '',
    bonus,
    rsu: rsu !== '' && countries.length === 1 ? { [countries[0].id]: rsu } : {},
  }
}

// Each RSU amount given, with its country: [₹60,00,000] in India.
export function rsuGrants(amounts: RsuAmounts, lists: Pick<Lists, 'countries'>) {
  return lists.countries
    .filter((c) => (amounts[String(c.id)] ?? 0) > 0)
    .map((c) => ({ country: c, amount: formatMoney(amounts[String(c.id)], c.currency) }))
}

// "9 and 10", "8, 9 and 10"
export function andList(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}
