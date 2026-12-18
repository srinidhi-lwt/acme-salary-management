import { Badge, Group, Skeleton, Table, Text, UnstyledButton } from '@mantine/core'
import type React from 'react'

import type { Employee } from '../../api/employees'
import { formatDate, formatMoney, formatYears, yearsAtAcme } from '../../lib/format'
import { StatusBadge } from '../../components/StatusBadge'
import { Link } from '../../lib/Link'
import { navigate } from '../../lib/router'
import type { ListQuery, Sort } from './listQuery'
import { canSortBySalary } from './listQuery'

const COLUMNS = 8

type Props = {
  employees: Employee[] | undefined
  query: ListQuery
  onSort: (sort: Sort, dir: 'asc' | 'desc') => void
}

export function EmployeeTable({ employees, query, onSort }: Props) {
  // Clicking the sorted column flips its direction; another column starts A–Z / oldest first.
  const sortBy = (sort: Sort) => onSort(sort, query.sort === sort && query.dir === 'asc' ? 'desc' : 'asc')

  return (
    <Table.ScrollContainer minWidth={900} mt="md">
      <Table striped highlightOnHover verticalSpacing="sm">
        <Table.Thead>
          <Table.Tr>
            <Table.Th style={{ whiteSpace: 'nowrap' }}>Employee code</Table.Th>
            <SortableTh label="Full name" column="name" query={query} onClick={sortBy} />
            <Table.Th>Current job title</Table.Th>
            <Table.Th>Department</Table.Th>
            <Table.Th>Country</Table.Th>
            <Table.Th>Employment type</Table.Th>
            <SortableTh label="Date of joining" column="joined" query={query} onClick={sortBy} />
            {canSortBySalary(query) ? (
              <SortableTh label="Current yearly salary" column="salary" query={query} onClick={sortBy} align="right" />
            ) : (
              <Table.Th ta="right">
                <div>Current yearly salary</div>
                <Text size="xs" c="dimmed" fw={400}>
                  Pick one country to sort
                </Text>
              </Table.Th>
            )}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {employees === undefined
            ? Array.from({ length: 8 }, (_, i) => (
                <Table.Tr key={i}>
                  <Table.Td colSpan={COLUMNS}>
                    <Skeleton height={18} />
                  </Table.Td>
                </Table.Tr>
              ))
            : employees.map((employee) => <EmployeeRow key={employee.id} employee={employee} />)}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  )
}

function SortableTh(props: {
  label: string
  column: Sort
  query: ListQuery
  onClick: (column: Sort) => void
  align?: 'right'
}) {
  const { label, column, query, onClick, align } = props
  const active = query.sort === column
  const arrow = active ? (query.dir === 'asc' ? '↑' : '↓') : '↕'

  return (
    <Table.Th ta={align} aria-sort={active ? (query.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <UnstyledButton onClick={() => onClick(column)} fw={700} fz="sm">
        {label}{' '}
        <Text span c={active ? 'grape.7' : 'dimmed'} aria-hidden>
          {arrow}
        </Text>
      </UnstyledButton>
    </Table.Th>
  )
}

// Pay recorded ahead of its date: "Pay rises to £90,000 from 1 Jan 2027".
// A correction can lower it, so the word follows the amount.
function UpcomingPayBadge({ employee }: { employee: Employee }) {
  const upcoming = employee.upcoming_salary
  if (!upcoming || !employee.currency) return null
  const down = employee.annual_salary !== null && upcoming.annual_salary < employee.annual_salary
  return (
    <Badge variant="light" color={down ? 'gray' : 'teal'} size="sm" tt="none" style={{ flexShrink: 0 }}>
      {down ? '↘ Pay drops' : '↗ Pay rises'} to {formatMoney(upcoming.annual_salary, employee.currency)} from{' '}
      {formatDate(upcoming.added_on)}
    </Badge>
  )
}

function EmployeeRow({ employee }: { employee: Employee }) {
  const contractor = employee.employment_type === 'contractor'
  const to = `/employees/${employee.id}`
  // The list's filters go along, so Back on the details page returns to this list.
  const state = { listSearch: window.location.search }

  // The whole row opens the person; the name is the real link for keyboards and new tabs.
  const openRow = (event: React.MouseEvent) => {
    if ((event.target as HTMLElement).closest('a')) return
    if (event.metaKey || event.ctrlKey) window.open(to, '_blank')
    else navigate(to, state)
  }

  return (
    <Table.Tr onClick={openRow} style={{ cursor: 'pointer' }}>
      <Table.Td>
        <Text ff="monospace" size="sm">
          {employee.code}
        </Text>
      </Table.Td>
      <Table.Td>
        <Link to={to} state={state} fw={500} c="inherit" underline="hover">
          {employee.full_name}
        </Link>
        <Text size="xs" c="dimmed">
          {employee.email}
        </Text>
        {/* Tags go under the email, so the name column stays narrow. */}
        {(employee.status !== 'active' || employee.upcoming_salary) && (
          <Group gap={6} mt={4}>
            <StatusBadge employee={employee} size="sm" />
            <UpcomingPayBadge employee={employee} />
          </Group>
        )}
      </Table.Td>
      <Table.Td>{employee.job_title}</Table.Td>
      <Table.Td>{employee.department}</Table.Td>
      <Table.Td>{employee.country_name}</Table.Td>
      <Table.Td>
        <Badge variant="light" color={contractor ? 'orange' : 'grape'}>
          {contractor ? 'Contractor' : 'Full-time'}
        </Badge>
      </Table.Td>
      <Table.Td>
        <Text size="sm">{formatDate(employee.joined_on)}</Text>
        <Text size="xs" c="dimmed">
          {formatYears(yearsAtAcme(employee.joined_on, employee.exited_on))}
        </Text>
      </Table.Td>
      <Table.Td ta="right" style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
        {employee.annual_salary !== null && employee.currency ? formatMoney(employee.annual_salary, employee.currency) : '—'}
      </Table.Td>
    </Table.Tr>
  )
}
