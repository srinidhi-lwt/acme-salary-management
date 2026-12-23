import { Group, Paper, SimpleGrid, Skeleton, Table, Text, Title } from '@mantine/core'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { fetchPeopleStats } from '../../api/employees'
import { formatMoney } from '../../lib/format'
import type { ListQuery, Status } from './listQuery'
import { toFilterParams } from './listQuery'

const count = (n: number) => n.toLocaleString('en-IN')

const PEOPLE_LABEL: Record<Status, string> = {
  active: 'Active people',
  on_notice: 'On notice',
  left: 'People who left',
  all: 'Everyone',
}

// Figures for everyone the filters find, above the list: they follow the
// filters (pick India and they are India's).
export function PeopleStats({ query }: { query: ListQuery }) {
  const { data } = useQuery({
    queryKey: ['employee-stats', toFilterParams(query)],
    queryFn: () => fetchPeopleStats(query),
    placeholderData: keepPreviousData,
  })

  if (!data) return <Skeleton height={360} radius="md" mb="lg" />
  if (data.people === 0) return null

  const fullTime = data.by_employment_type.full_time ?? 0
  const contractors = data.by_employment_type.contractor ?? 0
  const topDepartment = Math.max(...data.by_department.map((d) => d.people), 1)

  return (
    <section aria-label="Stats">
      <SimpleGrid cols={{ base: 2, md: 4 }} spacing="md" mb="md">
        <Tile label={PEOPLE_LABEL[query.status]} value={count(data.people)} note={`${count(data.on_notice)} on notice`} strong />
        <Tile
          label="Full-time · Contractors"
          value={count(fullTime)}
          extra={`· ${count(contractors)}`}
          note={`${Math.round((fullTime / data.people) * 100)}% full-time`}
        />
        <Tile label="Joined · last 12 months" value={count(data.joined_last_year)} note="from Joining & Leaving" />
        <Tile label="Left · last 12 months" value={count(data.left_last_year)} note="last working day in the past year" />
      </SimpleGrid>

      <Group align="flex-start" gap="md" mb="lg" wrap="wrap">
        <Paper withBorder radius="md" style={{ flex: '999 1 560px', minWidth: 0 }}>
          <Group gap={6} px="lg" pt="md" pb="xs" align="baseline">
            <Title order={3} fz={17}>
              Pay by country
            </Title>
            <Text size="sm" c="dimmed">
              · current pay, in each country’s currency
            </Text>
          </Group>
          <Table.ScrollContainer minWidth={560}>
            <Table verticalSpacing="xs" horizontalSpacing="lg" aria-label="Pay by country">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Country</Table.Th>
                  <Table.Th ta="right">People</Table.Th>
                  <Table.Th ta="right">Average pay</Table.Th>
                  <Table.Th ta="right">Lowest</Table.Th>
                  <Table.Th ta="right">Highest</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.by_country.map((row) => (
                  <Table.Tr key={row.code}>
                    <Table.Th scope="row" fw={600} c="blue.8">
                      {row.name}
                    </Table.Th>
                    <Table.Td ta="right">{count(row.people)}</Table.Td>
                    <Table.Td ta="right" fw={700}>
                      {formatMoney(row.average_salary, row.currency)}
                    </Table.Td>
                    <Table.Td ta="right">{formatMoney(row.lowest_salary, row.currency)}</Table.Td>
                    <Table.Td ta="right">{formatMoney(row.highest_salary, row.currency)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </Paper>

        <Paper withBorder radius="md" p="md" style={{ flex: '1 1 340px', minWidth: 0 }}>
          <Title order={3} fz={17} mb="sm">
            People by department
          </Title>
          <ul aria-label="People by department" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {data.by_department.map((row) => (
              <li
                key={row.name}
                style={{ display: 'grid', gridTemplateColumns: '100px minmax(0, 1fr) 56px', alignItems: 'center', gap: 10, padding: '4px 0' }}
              >
                <Text size="sm" fw={600} c="teal.8">
                  {row.name}
                </Text>
                <div style={{ height: 10, background: 'var(--mantine-color-gray-1)', borderRadius: 4 }} aria-hidden="true">
                  <div
                    style={{
                      width: `${(row.people / topDepartment) * 100}%`,
                      height: 10,
                      background: 'var(--mantine-color-teal-7)',
                      borderRadius: 4,
                    }}
                  />
                </div>
                <Text size="sm" fw={700} ta="right">
                  {count(row.people)}
                </Text>
              </li>
            ))}
          </ul>
        </Paper>
      </Group>
    </section>
  )
}

function Tile({ label, value, extra, note, strong = false }: { label: string; value: string; extra?: string; note: string; strong?: boolean }) {
  return (
    <Paper withBorder radius="md" p="md" bg={strong ? 'grape.0' : undefined} data-testid={`stat-${label}`}>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Text fz={30} fw={800} c={strong ? 'grape.8' : undefined}>
        {value}
        {extra && (
          <Text component="span" fz={20} fw={600} c="dimmed">
            {' '}
            {extra}
          </Text>
        )}
      </Text>
      <Text size="xs" c="dimmed">
        {note}
      </Text>
    </Paper>
  )
}
