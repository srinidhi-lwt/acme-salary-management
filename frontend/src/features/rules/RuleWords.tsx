import { Badge, Group, Text } from '@mantine/core'
import { Fragment } from 'react'

import type { DefaultLine, ExceptionLine, RaiseRulesPage, RsuAmounts } from '../../api/raiseRules'
import { andList, percent, rsuGrants } from './ruleSet'

type Lists = Pick<RaiseRulesPage, 'rating_levels' | 'countries' | 'departments'>

// The three things a rule names, each in its own colour wherever rules
// are shown: countries blue, departments teal, percentages grape.
export function CountryWord({ children }: { children: string }) {
  return (
    <Badge component="span" color="blue" variant="light" radius="sm" size="lg" tt="none" fw={600} mx={2} data-kind="country">
      {children}
    </Badge>
  )
}

export function DepartmentWord({ children }: { children: string }) {
  return (
    <Badge component="span" color="teal" variant="light" radius="sm" size="lg" tt="none" fw={600} mx={2} data-kind="department">
      {children}
    </Badge>
  )
}

export function PercentWord({ children }: { children: string }) {
  return (
    <Text component="span" fw={700} c="grape.8" bg="grape.0" px={6} py={1} style={{ borderRadius: 4 }} data-kind="percent">
      {children}
    </Text>
  )
}

function Joined({ items }: { items: React.ReactNode[] }) {
  return items.map((item, i) => (
    <Fragment key={i}>
      {i > 0 && (i === items.length - 1 ? ' and ' : ', ')}
      {item}
    </Fragment>
  ))
}

// "Everyone rated 9 and 10 in [India] and [Engineering] gets [16%], plus
// [6%] if promoted, a [12%] bonus and an RSU grant of [₹60,00,000]."
export function ExceptionSentence({ line, lists }: { line: ExceptionLine; lists: Lists }) {
  const levels = lists.rating_levels.filter((l) => line.rating_level_ids.includes(l.id))
  const countries = lists.countries.filter((c) => line.country_ids.includes(c.id))
  const departments = lists.departments.filter((d) => line.department_ids.includes(d.id))
  return (
    <Text component="span" lh={2}>
      Everyone rated <b>{andList(levels.map((l) => String(l.score)))}</b> in{' '}
      {countries.length === 0 ? <b>every country</b> : <Joined items={countries.map((c) => <CountryWord key={c.id}>{c.name}</CountryWord>)} />}{' '}
      and{' '}
      {departments.length === 0 ? (
        <b>every department</b>
      ) : (
        <Joined items={departments.map((d) => <DepartmentWord key={d.id}>{d.name}</DepartmentWord>)} />
      )}{' '}
      gets <PercentWord>{percent(line.raise_percent)}</PercentWord>
      {line.promotion_extra_percent !== null && (
        <>
          , plus <PercentWord>{percent(line.promotion_extra_percent)}</PercentWord> if promoted
        </>
      )}
      {line.bonus_percent > 0 && (
        <>
          , a <PercentWord>{percent(line.bonus_percent)}</PercentWord> bonus
        </>
      )}
      {rsuGrants(line.rsu_amounts ?? {}, lists).length > 0 && (
        <>
          {line.bonus_percent > 0 ? ' and ' : ', '}an RSU grant of{' '}
          <Joined
            items={rsuGrants(line.rsu_amounts ?? {}, lists).map(({ country, amount }) => (
              <Fragment key={country.id}>
                <PercentWord>{amount}</PercentWord>
                {countries.length !== 1 && ` in ${country.name}`}
              </Fragment>
            ))}
          />
        </>
      )}
      .
    </Text>
  )
}

// "· bonus 12%" after a raise; nothing when it is 0.
export function BonusWord({ bonus }: { bonus: number | '' }) {
  return (
    !!bonus && (
      <Text component="span" size="sm" c="grape.8" data-kind="bonus">
        {' '}
        · bonus {percent(bonus)}
      </Text>
    )
  )
}

// "· RSU ₹60,00,000 India, $75,000 United States"; nothing when none.
export function RsuWords({ amounts, lists }: { amounts: RsuAmounts; lists: Pick<Lists, 'countries'> }) {
  const grants = rsuGrants(amounts, lists)
  return (
    grants.length > 0 && (
      <Text component="span" size="sm" c="grape.8" data-kind="rsu">
        {' '}
        · RSU {grants.map(({ country, amount }) => `${amount} ${country.code}`).join(', ')}
      </Text>
    )
  )
}

// The default on one line: "5 → 0% · 6 → 5% bonus 3% · … · 10 → 18% +5% bonus 15% RSU ₹1,00,00,000 IN, …".
export function DefaultSummary({ lines, lists }: { lines: DefaultLine[]; lists: Lists }) {
  const byLevel = new Map(lines.map((d) => [d.rating_level_id, d]))
  return (
    <Group gap="md" wrap="wrap">
      {lists.rating_levels.map((level) => {
        const line = byLevel.get(level.id)
        if (!line) return null
        return (
          <Text key={level.id} size="sm" component="span">
            <b>{level.score}</b> → <PercentWord>{percent(line.raise_percent)}</PercentWord>
            {line.promotion_extra_percent !== null && (
              <Text component="span" size="sm" c="grape.8">
                {' '}
                +{percent(line.promotion_extra_percent)}
              </Text>
            )}
            <BonusWord bonus={line.bonus_percent} />
            <RsuWords amounts={line.rsu_amounts ?? {}} lists={lists} />
          </Text>
        )
      })}
    </Group>
  )
}
