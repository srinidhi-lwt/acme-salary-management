import { Badge, Group, Text } from '@mantine/core'
import { Fragment } from 'react'

import type { DefaultLine, ExceptionLine, RaiseRulesPage } from '../../api/raiseRules'
import { andList, percent } from './ruleSet'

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
// [6%] if promoted, a [12%] bonus and [20%] in RSUs."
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
      {line.rsu_percent > 0 && (
        <>
          {line.bonus_percent > 0 ? ' and ' : ', '}
          <PercentWord>{percent(line.rsu_percent)}</PercentWord> in RSUs
        </>
      )}
      .
    </Text>
  )
}

// "bonus 12% · RSU 20%" after a raise; nothing when both are 0.
export function BonusAndRsu({ bonus, rsu }: { bonus: number | ''; rsu: number | '' }) {
  return (
    <>
      {!!bonus && (
        <Text component="span" size="sm" c="grape.8" data-kind="bonus">
          {' '}
          · bonus {percent(bonus)}
        </Text>
      )}
      {!!rsu && (
        <Text component="span" size="sm" c="grape.8" data-kind="rsu">
          {' '}
          · RSU {percent(rsu)}
        </Text>
      )}
    </>
  )
}

// The default on one line: "5 → 0% · 6 → 5% bonus 3% · … · 10 → 18% +5% bonus 15% RSU 20%".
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
            <BonusAndRsu bonus={line.bonus_percent} rsu={line.rsu_percent} />
          </Text>
        )
      })}
    </Group>
  )
}
