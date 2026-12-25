import { Badge, Text } from '@mantine/core'
import { Fragment, type ReactNode } from 'react'

import type { ExceptionLine, RaiseRulesPage } from '../../api/raiseRules'
import { formatMoney } from '../../lib/format'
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

// "Everyone rated 10 in [India] and every department gets [16%] raise,
// +[6%] more if promoted, [₹5,00,000] variable pay, [₹2,00,000] more RSUs."
// Only the parts the override sets; the rest stay.
export function ExceptionSentence({ line, lists }: { line: ExceptionLine; lists: Lists }) {
  const levels = lists.rating_levels.filter((l) => line.rating_level_ids.includes(l.id))
  const countries = lists.countries.filter((c) => line.country_ids.includes(c.id))
  const departments = lists.departments.filter((d) => line.department_ids.includes(d.id))
  const parts: ReactNode[] = []
  if (line.raise_percent !== null) parts.push(<><PercentWord>{percent(line.raise_percent)}</PercentWord> raise</>)
  if (line.promotion_extra_percent !== null)
    parts.push(<>+<PercentWord>{percent(line.promotion_extra_percent)}</PercentWord> more if promoted</>)
  if (line.variable_pay_amount !== null && countries.length === 1)
    parts.push(<><PercentWord>{formatMoney(line.variable_pay_amount, countries[0].currency)}</PercentWord> variable pay</>)
  if (line.rsu_amount !== null && countries.length === 1)
    parts.push(<><PercentWord>{formatMoney(line.rsu_amount, countries[0].currency)}</PercentWord> more RSUs</>)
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
      gets{' '}
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && ', '}
          {part}
        </Fragment>
      ))}
      .
    </Text>
  )
}
