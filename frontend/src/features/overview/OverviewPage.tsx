import { Alert, Group, Paper, SimpleGrid, Skeleton, Stack, Table, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import type { PeopleStats } from '../../api/employees'
import { fetchPeopleStats } from '../../api/employees'
import { DEFAULT_QUERY } from '../employees/listQuery'
import { formatMoney, formatMoneyWords } from '../../lib/format'
import { Link } from '../../lib/Link'

const count = (n: number) => n.toLocaleString('en-IN')

// The company at a glance: active employees, and who joined or left in
// the last 12 months. The figures open the people list, filtered.
export function OverviewPage() {
  const { data, isError } = useQuery({ queryKey: ['employee-stats'], queryFn: () => fetchPeopleStats(DEFAULT_QUERY) })

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>Overview</Title>
        <Text c="dimmed" size="sm">
          Active employees, and who joined or left in the last 12 months
        </Text>
      </div>
      {isError ? (
        <Alert color="red" title="Couldn't load the overview">
          Please try again in a moment.
        </Alert>
      ) : !data ? (
        <Skeleton height={420} radius="md" />
      ) : (
        <Stats data={data} />
      )}
    </Stack>
  )
}

function Stats({ data }: { data: PeopleStats }) {
  const fullTime = data.by_employment_type.full_time ?? 0
  const contractors = data.by_employment_type.contractor ?? 0
  const topDepartment = Math.max(...data.by_department.map((d) => d.people), 1)

  return (
    <section aria-label="Stats">
      <SimpleGrid cols={{ base: 2, md: 4 }} spacing="md" mb="md">
        <Tile
          label="Active employees"
          value={<Link to="/" c="grape.8" fz={30} fw={800}>{count(data.people)}</Link>}
          note={<Link to="/?status=on_notice" c="dimmed" size="xs">{count(data.on_notice)} on notice</Link>}
          strong
        />
        <Tile
          label="Full-time · Contractors"
          value={<Link to="/?type=full_time" c="dark" fz={30} fw={800}>{count(fullTime)}</Link>}
          extra={<Link to="/?type=contractor" c="dimmed" fz={20} fw={600}>· {count(contractors)}</Link>}
          note={`${Math.round((fullTime / Math.max(data.people, 1)) * 100)}% full-time`}
        />
        <Tile
          label="Joined · last 12 months"
          value={<Link to="/?tenure=under_1" c="dark" fz={30} fw={800}>{count(data.joined_last_year)}</Link>}
          note="from Joining & Leaving"
        />
        <Tile
          label="Left · last 12 months"
          value={<Link to="/?status=left" c="dark" fz={30} fw={800}>{count(data.left_last_year)}</Link>}
          note="from Joining & Leaving"
        />
      </SimpleGrid>

      <Group align="flex-start" gap="md" wrap="wrap">
        <Paper withBorder radius="md" style={{ flex: '999 1 640px', minWidth: 0 }}>
          <Group gap={6} px="lg" pt="md" pb="xs" align="baseline">
            <Title order={3} fz={17}>
              Pay by country
            </Title>
            <Text size="sm" c="dimmed">
              · current yearly pay, in each country’s currency. Middle: half earn less, half more
            </Text>
          </Group>
          <Table.ScrollContainer minWidth={820}>
            <Table verticalSpacing="xs" horizontalSpacing="lg" aria-label="Pay by country">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Country</Table.Th>
                  <Table.Th ta="right">Employees</Table.Th>
                  <Table.Th ta="right">Total a year</Table.Th>
                  <Table.Th ta="right">Middle pay</Table.Th>
                  <Table.Th ta="right">Average pay</Table.Th>
                  <Table.Th ta="right">Lowest</Table.Th>
                  <Table.Th ta="right">Highest</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.by_country.map((row) => (
                  <Table.Tr key={row.code}>
                    <Table.Th scope="row" fw={600}>
                      <Link to={`/?country=${row.code}`} c="blue.8" size="sm" fw={600}>
                        {row.name}
                      </Link>
                    </Table.Th>
                    <Table.Td ta="right">{count(row.people)}</Table.Td>
                    <Table.Td ta="right" fw={700}>
                      {formatMoneyWords(row.total_salary, row.currency)}
                    </Table.Td>
                    {[row.median_salary, row.average_salary, row.lowest_salary, row.highest_salary].map((pay, i) => (
                      // Whole amounts: decimals say nothing at this size.
                      <Table.Td key={i} ta="right" fw={i === 0 ? 700 : undefined}>
                        {formatMoney(Math.round(pay), row.currency)}
                      </Table.Td>
                    ))}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </Paper>

        <Paper withBorder radius="md" p="md" style={{ flex: '1 1 340px', minWidth: 0 }}>
          <Title order={3} fz={17} mb="sm">
            Active employees by department
          </Title>
          <ul aria-label="Active employees by department" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {data.by_department.map((row) => (
              <li
                key={row.name}
                style={{ display: 'grid', gridTemplateColumns: '100px minmax(0, 1fr) 56px', alignItems: 'center', gap: 10, padding: '4px 0' }}
              >
                <Link to={`/?department=${row.id}`} size="sm" fw={600} c="teal.8">
                  {row.name}
                </Link>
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

type TileProps = { label: string; value: ReactNode; extra?: ReactNode; note: ReactNode; strong?: boolean }

function Tile({ label, value, extra, note, strong = false }: TileProps) {
  return (
    <Paper withBorder radius="md" p="md" bg={strong ? 'grape.0' : undefined} data-testid={`stat-${label}`}>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Text fz={30} fw={800} c={strong ? 'grape.8' : undefined}>
        {value}
        {extra && <> {extra}</>}
      </Text>
      <Text size="xs" c="dimmed" component="div">
        {note}
      </Text>
    </Paper>
  )
}
