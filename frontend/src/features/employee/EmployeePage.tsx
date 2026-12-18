import { Alert, Avatar, Badge, Button, Group, Paper, SimpleGrid, Skeleton, Stack, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'

import { ApiError } from '../../api/client'
import type { Employee } from '../../api/employees'
import type { EmployeeDetails } from '../../api/employeeDetails'
import { fetchEmployeeDetails } from '../../api/employeeDetails'
import { formatDate, formatYears, yearsAtAcme } from '../../lib/format'
import { Link } from '../../lib/Link'
import { PayHistoryTable } from './PayHistoryTable'
import { paySummary, withChanges } from './payHistory'
import { PaySummaryCards } from './PaySummaryCards'
import { SalaryChart } from './SalaryChart'

// The list's filters travel with the row click, so Back returns to the same list.
function backToList(): string {
  const state = window.history.state as { listSearch?: string } | null
  return `/${state?.listSearch ?? ''}`
}

export function EmployeePage({ id }: { id: number }) {
  const { data, error, isPending } = useQuery({
    queryKey: ['employee', id],
    queryFn: () => fetchEmployeeDetails(id),
  })

  return (
    <Stack gap="lg">
      <Link to={backToList()} fw={500} size="sm" style={{ alignSelf: 'flex-start' }}>
        ← People &amp; salaries
      </Link>

      {error instanceof ApiError && error.status === 404 ? (
        <Alert color="gray" title="No such employee">
          There is no employee with this number. They may have been typed wrongly in the address.
        </Alert>
      ) : error ? (
        <Alert color="red" title="Couldn't load this employee">
          Please try again in a moment.
        </Alert>
      ) : isPending ? (
        <Skeleton height={180} radius="md" />
      ) : (
        <>
          <EmployeeHeader employee={data.employee} />
          <PayDetails details={data} />
        </>
      )}
    </Stack>
  )
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text fw={600} mt={2}>
        {value}
      </Text>
    </div>
  )
}

function EmployeeHeader({ employee }: { employee: Employee }) {
  const years = formatYears(yearsAtAcme(employee.joined_on, employee.exited_on))

  return (
    <Paper withBorder radius="md" p="lg">
      <Group justify="space-between" align="flex-start" gap="md">
        <Group gap="md" wrap="nowrap">
          <Avatar size={56} radius="xl" color="grape">
            {initials(employee.full_name)}
          </Avatar>
          <div>
            <Group gap="sm">
              <Title order={2}>{employee.full_name}</Title>
              <Text ff="monospace" c="dimmed">
                {employee.code}
              </Text>
              {employee.exited_on ? (
                <Badge variant="light" color="red" c="red.8" tt="none">
                  Left {formatDate(employee.exited_on)}
                </Badge>
              ) : (
                <Badge variant="light" color="green" c="green.9" tt="none">
                  Active
                </Badge>
              )}
            </Group>
            <Text size="sm" c="dimmed">
              {employee.email}
            </Text>
          </div>
        </Group>

        {/* Changes are recorded with HR in a later step; shown so their place is clear. */}
        <Group gap="xs" title="Comes with the forms">
          <Button disabled>Record pay change</Button>
          <Button variant="default" disabled>
            Edit details
          </Button>
          <Button variant="default" disabled>
            Mark as left
          </Button>
        </Group>
      </Group>

      <SimpleGrid cols={{ base: 2, sm: 3, md: 5 }} spacing="md" mt="lg" pt="md" style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}>
        <Fact label="Job title" value={employee.job_title ?? '—'} />
        <Fact label="Department" value={employee.department ?? '—'} />
        <Fact label="Country" value={employee.currency ? `${employee.country_name} (${employee.currency})` : employee.country_name} />
        <Fact label="Employment type" value={employee.employment_type === 'contractor' ? 'Contractor' : 'Full-time'} />
        <Fact label="Joined" value={`${formatDate(employee.joined_on)} · ${years}`} />
      </SimpleGrid>
    </Paper>
  )
}

function PayDetails({ details }: { details: EmployeeDetails }) {
  const summary = paySummary(details.salary_history)
  if (!summary) {
    return (
      <Alert color="gray" title="No pay recorded">
        This person has no salary history yet.
      </Alert>
    )
  }
  return (
    <>
      <PaySummaryCards summary={summary} />
      <SalaryChart lines={withChanges(details.salary_history)} until={details.employee.exited_on} />
      <PayHistoryTable lines={withChanges(details.salary_history)} />
    </>
  )
}
