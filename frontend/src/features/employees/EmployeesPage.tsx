import { Alert, Button, Group, Pagination, Paper, Stack, Text, Title } from '@mantine/core'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { fetchEmployees, peopleDownload } from '../../api/employees'
import { fetchFilterOptions } from '../../api/filterOptions'
import { DownloadButton } from '../../components/DownloadButton'
import { EmployeeTable } from './EmployeeTable'
import { FilterBar } from './FilterBar'
import { DEFAULT_QUERY, PER_PAGE } from './listQuery'
import { useListQuery } from './useListQuery'

export function EmployeesPage() {
  const [query, update] = useListQuery()
  const { data, isError } = useQuery({
    queryKey: ['employees', query],
    queryFn: () => fetchEmployees(query),
    // Keep showing the last results while the next ones load.
    placeholderData: keepPreviousData,
  })
  const { data: options } = useQuery({
    queryKey: ['filter-options'],
    queryFn: fetchFilterOptions,
    staleTime: Infinity,
  })

  const total = data?.meta.total ?? 0
  const clearAll = () => update(DEFAULT_QUERY)

  return (
    <>
      <Group justify="space-between" align="baseline" mb="md">
        <div>
          <Title order={2}>Employees &amp; salaries</Title>
          <Text c="dimmed" size="sm">
            Everyone&apos;s current salary, by country, team and role
          </Text>
        </div>
        {/* Everyone the filters find, not only this page. */}
        <DownloadButton href={peopleDownload(query)} disabled={total === 0} />
      </Group>

      <FilterBar query={query} update={update} options={options} />

      {data && total > 0 && (
        <Text c="dimmed" size="sm" mt="sm" data-testid="showing">
          {((query.page - 1) * PER_PAGE + 1).toLocaleString()}–{Math.min(query.page * PER_PAGE, total).toLocaleString()} of{' '}
          {total.toLocaleString()} {total === 1 ? 'employee' : 'employees'}
        </Text>
      )}

      {isError && (
        <Alert color="red" title="Couldn't load employees" mt="md">
          Please try again in a moment.
        </Alert>
      )}

      {data && total === 0 ? (
        <NoMatches onClear={clearAll} />
      ) : (
        <EmployeeTable employees={data?.employees} query={query} onSort={(sort, dir) => update({ sort, dir })} />
      )}

      {total > PER_PAGE && (
        <Group justify="center" mt="lg">
          <Pagination total={Math.ceil(total / PER_PAGE)} value={query.page} onChange={(page) => update({ page })} />
        </Group>
      )}
    </>
  )
}

function NoMatches({ onClear }: { onClear: () => void }) {
  return (
    <Paper withBorder radius="md" p="xl" mt="md" style={{ borderStyle: 'dashed' }}>
      <Stack align="center" gap="xs">
        <Text fw={600} size="lg">
          No one matches these filters
        </Text>
        <Text c="dimmed" size="sm">
          Try removing a filter or checking the spelling.
        </Text>
        <Button mt="xs" onClick={onClear}>
          Clear filters
        </Button>
      </Stack>
    </Paper>
  )
}
