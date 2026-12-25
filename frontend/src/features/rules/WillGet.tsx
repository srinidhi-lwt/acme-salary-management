import { Box, Text } from '@mantine/core'
import { Fragment } from 'react'

import type { RaiseRulesPage } from '../../api/raiseRules'
import { formatMoney } from '../../lib/format'
import type { Range, Summary, Who } from './ruleSet'
import { andList, percent, rangeLabel, sameRange } from './ruleSet'
import { Dot } from './DefaultRow'

type Lists = Pick<RaiseRulesPage, 'rating_levels' | 'countries' | 'departments'>

type Part = { key: string; was: Range; now: Range; value: (r: NonNullable<Range>) => string; words: (value: string, r: NonNullable<Range>) => string }

// "Rated 10 in India · Engineering will get ~~12%~~ 15% raise · +8% more if
// promoted · ₹5,00,000 variable pay · ₹2,00,000 more RSUs".
// What the picked people get with every rule above and this override:
// grey where it stays the same; where it changes, the old value crossed
// out and the new one in purple.
export function WillGet({ who, was, now, lists }: { who: Who; was: Summary; now: Summary; lists: Lists }) {
  if (!was.raise || !now.raise) return null
  const names = <T extends { id: number }>(list: T[], ids: number[], name: (x: T) => string, every: string) =>
    ids.length ? andList(list.filter((x) => ids.includes(x.id)).map(name)) : every
  const rated = names(lists.rating_levels, who.rating_level_ids, (l) => String(l.score), '')
  const countries = names(lists.countries, who.country_ids, (c) => c.name, 'every country')
  const departments = names(lists.departments, who.department_ids, (d) => d.name, 'every department')

  const money = now.currencies.length === 1 ? now.currencies[0] : null
  const every: Part[] = [
    { key: 'raise', was: was.raise, now: now.raise, value: (r) => rangeLabel(r, percent), words: (v) => `${v} raise` },
    { key: 'promo', was: was.promo, now: now.promo, value: (r) => `+${rangeLabel(r, percent)}`, words: (v) => `${v} more if promoted` },
    {
      key: 'pay',
      was: was.pay,
      now: now.pay,
      value: (r) => (r.high === 0 ? 'none' : money ? rangeLabel(r, (v) => formatMoney(v, money)) : 'differs'),
      words: (v, r) => (r.high === 0 ? 'no variable pay' : money ? `${v} variable pay` : 'variable pay differs by country'),
    },
    {
      key: 'rsu',
      was: was.rsu,
      now: now.rsu,
      value: (r) => (r.high === 0 ? 'none' : money ? rangeLabel(r, (v) => formatMoney(v, money)) : 'differs'),
      // A grant added to the RSUs they hold.
      words: (v, r) => (r.high === 0 ? 'no new RSUs' : money ? `${v} more RSUs` : 'RSUs differ by country'),
    },
  ]
  const parts = every.filter((p) => p.now !== null)

  return (
    <Box bg="white" px="md" py={8} style={{ borderRadius: 8 }} data-testid="will-get" fz="md" lh={1.9}>
      <Text component="span" fw={600}>
        Rated {rated} in {countries} · {departments} will get{' '}
      </Text>
      {parts.map((p, i) => {
        const now = p.now as NonNullable<Range>
        const changed = !sameRange(p.was, p.now)
        return (
          <Fragment key={p.key}>
            {i > 0 && <> <Dot /> </>}
            {changed && p.was && (
              <>
                <Text
                  component="s"
                  c="gray.7"
                  td="line-through 2px var(--mantine-color-red-7)"
                  data-testid={`was-${p.key}`}
                >
                  {p.value(p.was)}
                </Text>{' '}
              </>
            )}
            <Text component="span" c={changed ? 'grape.8' : 'dimmed'} fw={changed ? 700 : undefined} data-part={p.key} data-changed={changed}>
              {p.words(p.value(now), now)}
            </Text>
          </Fragment>
        )
      })}
    </Box>
  )
}
