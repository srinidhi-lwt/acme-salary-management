import { Alert, Avatar, Badge, Button, Group, Paper, SimpleGrid, Skeleton, Stack, Table, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { EmployeeDetails } from '../../api/employeeDetails'
import { fetchEmployeeDetails } from '../../api/employeeDetails'
import { formatDate, formatYears, yearsAtAcme } from '../../lib/format'
import { Link } from '../../lib/Link'
import { StatusBadge } from '../../components/StatusBadge'
import { BonusAndRsus } from './BonusAndRsus'
import { PayHistoryTable } from './PayHistoryTable'
import { paySummary, withChanges } from './payHistory'
import { PaySummaryCards } from './PaySummaryCards'
import { RecordPayChangeModal } from './RecordPayChangeModal'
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
          <EmployeeHeader details={data} />
          <PayDetails details={data} />
          <Ratings details={data} />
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

function EmployeeHeader({ details }: { details: EmployeeDetails }) {
  const { employee, pay_change: payOptions } = details
  const [recordingPay, setRecordingPay] = useState(false)
  const years = formatYears(yearsAtAcme(employee.joined_on, employee.exited_on))
  // Name, email, joining and the last working day come from ACME's Joining
  // and Leaving system: this page shows them and never changes them.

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
              <StatusBadge employee={employee} showActive />
            </Group>
            <Text size="sm" c="dimmed">
              {employee.email}
            </Text>
          </div>
        </Group>

        <Group gap="xs">
          <Button onClick={() => setRecordingPay(true)} disabled={!payOptions} title={payOptions ? undefined : 'No pay recorded yet'}>
            Record pay change
          </Button>
        </Group>
      </Group>
      {payOptions && (
        <RecordPayChangeModal
          employee={employee}
          options={payOptions}
          opened={recordingPay}
          onClose={() => setRecordingPay(false)}
        />
      )}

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

// The person's rating in each review cycle, newest first, as sent by
// Performance management. Contractors are not rated.
function Ratings({ details }: { details: EmployeeDetails }) {
  const reviews = details.performance_reviews
  return (
    <Paper withBorder radius="md">
      <Group justify="space-between" align="baseline" px="lg" pt="md" pb="xs">
        <Title order={3} fz={18}>
          Ratings
        </Title>
        <Text size="sm" c="dimmed">
          From Performance management · one per review cycle
        </Text>
      </Group>
      {reviews.length === 0 ? (
        <Text c="dimmed" px="lg" pb="md">
          {details.employee.employment_type === 'contractor'
            ? "Contractors aren't rated: they are not in the yearly raise round."
            : 'No ratings yet.'}
        </Text>
      ) : (
        <Table verticalSpacing="sm" horizontalSpacing="lg" aria-label="Ratings">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Review cycle</Table.Th>
              <Table.Th>Rating</Table.Th>
              <Table.Th>Promoted</Table.Th>
              <Table.Th>Rated on</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {reviews.map((review) => (
              <Table.Tr key={review.review_cycle}>
                <Table.Td fw={500}>{review.review_cycle}</Table.Td>
                <Table.Td>
                  <Text span fw={700}>
                    {review.score}
                  </Text>
                  <Text span c="dimmed">
                    /{review.out_of} · {review.label}
                  </Text>
                </Table.Td>
                <Table.Td>
                  {review.promoted ? (
                    <Badge color="grape" variant="light" tt="none">
                      Promoted
                    </Badge>
                  ) : (
                    <Text c="dimmed">—</Text>
                  )}
                </Table.Td>
                <Table.Td>{formatDate(review.rated_on)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Paper>
  )
}

function PayDetails({ details }: { details: EmployeeDetails }) {
  // The cards and the chart are pay up to today; an upcoming line shows
  // only in the pay history until its date.
  const upToToday = details.salary_history.filter((line) => !line.upcoming)
  const summary = paySummary(upToToday)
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
      <SalaryChart lines={withChanges(upToToday)} until={details.employee.exited_on} />
      <BonusAndRsus lines={details.salary_history} />
      <PayHistoryTable lines={withChanges(details.salary_history)} />
    </>
  )
}
