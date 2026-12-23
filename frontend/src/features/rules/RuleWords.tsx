import { Badge, Table, Text } from '@mantine/core'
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
// [6%] if promoted, and a [12%] bonus."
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
          , and a <PercentWord>{percent(line.bonus_percent)}</PercentWord> bonus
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

// The default as a small table: a column per rating, a row each for the
// raise, the promotion extra and the bonus; "—" where there is none.
export function DefaultTable({ lines, lists }: { lines: DefaultLine[]; lists: Lists }) {
  const byLevel = new Map(lines.map((d) => [d.rating_level_id, d]))
  const levels = lists.rating_levels.filter((level) => byLevel.has(level.id))
  const row = (label: string, cell: (line: DefaultLine) => string) => (
    <Table.Tr>
      <Table.Th fw={600}>{label}</Table.Th>
      {levels.map((level) => (
        <Table.Td key={level.id} ta="right">
          {cell(byLevel.get(level.id)!)}
        </Table.Td>
      ))}
    </Table.Tr>
  )
  return (
    <Table withTableBorder withColumnBorders fz="sm" w="auto" bg="white" aria-label="Default">
      <Table.Thead>
        <Table.Tr>
          <Table.Th>Rating</Table.Th>
          {levels.map((level) => (
            <Table.Th key={level.id} ta="right">
              {level.score}
            </Table.Th>
          ))}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {row('Raise', (line) => percent(line.raise_percent))}
        {row('If promoted', (line) => (line.promotion_extra_percent === null ? '—' : `+${percent(line.promotion_extra_percent)}`))}
        {row('Bonus', (line) => (line.bonus_percent ? percent(line.bonus_percent) : '—'))}
      </Table.Tbody>
    </Table>
  )
}
