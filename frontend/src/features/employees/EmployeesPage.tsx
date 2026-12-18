import { Alert, Badge, Group, Pagination, Skeleton, Table, Text, Title } from '@mantine/core'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { fetchEmployees } from '../../api/employees'
import { fetchFilterOptions } from '../../api/filterOptions'
import { formatDate, formatMoney } from '../../lib/format'
import { FilterBar } from './FilterBar'
import { PER_PAGE } from './listQuery'
import { useListQuery } from './useListQuery'

export function EmployeesPage() {
  const [query, update] = useListQuery()
  const { data, isPending, isError } = useQuery({
    queryKey: ['employees', query],
    queryFn: () => fetchEmployees(query),
    placeholderData: keepPreviousData,
  })
  const { data: options } = useQuery({
    queryKey: ['filter-options'],
    queryFn: fetchFilterOptions,
    staleTime: Infinity,
  })

  const total = data?.meta.total ?? 0

  return (
    <>
      <Group justify="space-between" align="baseline" mb="md">
        <Title order={2}>Employees</Title>
        {data && <Text c="dimmed">{total.toLocaleString()} {total === 1 ? 'person matches' : 'people match'}</Text>}
      </Group>

      <FilterBar query={query} update={update} options={options} />

      {isError && <Alert color="red" title="Couldn't load employees">Please try again in a moment.</Alert>}

      <Table.ScrollContainer minWidth={900} mt="md">
        <Table striped highlightOnHover verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Code</Table.Th>
              <Table.Th>Name</Table.Th>
              <Table.Th>Job title</Table.Th>
              <Table.Th>Department</Table.Th>
              <Table.Th>Country</Table.Th>
              <Table.Th>Type</Table.Th>
              <Table.Th>Joined</Table.Th>
              <Table.Th ta="right">Yearly salary</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {isPending
              ? Array.from({ length: 8 }, (_, i) => (
                  <Table.Tr key={i}>
                    <Table.Td colSpan={8}><Skeleton height={18} /></Table.Td>
                  </Table.Tr>
                ))
              : data?.employees.map((employee) => (
                  <Table.Tr key={employee.id}>
                    <Table.Td><Text ff="monospace" size="sm">{employee.code}</Text></Table.Td>
                    <Table.Td>
                      <Text fw={500}>{employee.full_name}</Text>
                      <Text size="xs" c="dimmed">{employee.email}</Text>
                    </Table.Td>
                    <Table.Td>{employee.job_title}</Table.Td>
                    <Table.Td>{employee.department}</Table.Td>
                    <Table.Td>{employee.country_name}</Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={employee.employment_type === 'contractor' ? 'orange' : 'grape'}>
                        {employee.employment_type === 'contractor' ? 'Contractor' : 'Full-time'}
                      </Badge>
                    </Table.Td>
                    <Table.Td>{formatDate(employee.joined_on)}</Table.Td>
                    <Table.Td ta="right" style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      {employee.annual_salary !== null && employee.currency
                        ? formatMoney(employee.annual_salary, employee.currency)
                        : '—'}
                    </Table.Td>
                  </Table.Tr>
                ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>

      {total > PER_PAGE && (
        <Group justify="center" mt="lg">
          <Pagination total={Math.ceil(total / PER_PAGE)} value={query.page} onChange={(page) => update({ page })} />
        </Group>
      )}
    </>
  )
}
