import { Badge, Skeleton, Table, Text } from '@mantine/core'

import type { Employee } from '../../api/employees'
import { formatDate, formatMoney } from '../../lib/format'

const COLUMNS = 8

export function EmployeeTable({ employees }: { employees: Employee[] | undefined }) {
  return (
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
          {employees === undefined
            ? Array.from({ length: 8 }, (_, i) => (
                <Table.Tr key={i}>
                  <Table.Td colSpan={COLUMNS}>
                    <Skeleton height={18} />
                  </Table.Td>
                </Table.Tr>
              ))
            : employees.map((employee) => (
                <Table.Tr key={employee.id}>
                  <Table.Td>
                    <Text ff="monospace" size="sm">{employee.code}</Text>
                  </Table.Td>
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
  )
}
