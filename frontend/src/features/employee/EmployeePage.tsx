import { Alert, Avatar, Button, Group, Paper, SimpleGrid, Skeleton, Stack, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { EmployeeDetails } from '../../api/employeeDetails'
import { fetchEmployeeDetails } from '../../api/employeeDetails'
import { formatDate, formatYears, yearsAtAcme } from '../../lib/format'
import { Link } from '../../lib/Link'
import { StatusBadge } from '../../components/StatusBadge'
import { PayHistoryTable } from './PayHistoryTable'
import { paySummary, withChanges } from './payHistory'
import { PaySummaryCards } from './PaySummaryCards'
import { CancelExitModal } from './CancelExitModal'
import { EditDetailsModal } from './EditDetailsModal'
import { ExitHistory } from './ExitHistory'
import { RecordExitModal } from './RecordExitModal'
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
          <ExitHistory events={data.exit_history} />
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

function EmployeeHeader({ details }: { details: EmployeeDetails }) {
  const { employee, exit, pay_change: payOptions } = details
  const [recordingPay, setRecordingPay] = useState(false)
  const years = formatYears(yearsAtAcme(employee.joined_on, employee.exited_on))
  const [recordingExit, setRecordingExit] = useState(false)
  const [cancellingExit, setCancellingExit] = useState(false)
  const [editing, setEditing] = useState(false)
  // Someone who has left can't be edited: their record is final.
  const hasLeft = employee.status === 'exited'
  // An exit can be cancelled while on notice: up to the last working day.
  const canCancelExit = exit !== null && employee.status === 'on_notice'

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
            {exit && (
              <Text size="sm" c="dimmed" mt={4}>
                Exit recorded by {exit.recorded_by} on {formatDate(exit.recorded_on)}
                {exit.note && <> · “{exit.note}”</>}
              </Text>
            )}
          </div>
        </Group>

        <Group gap="xs">
          <Button onClick={() => setRecordingPay(true)} disabled={!payOptions} title={payOptions ? undefined : 'No pay recorded yet'}>
            Record pay change
          </Button>
          <Button
            variant="default"
            onClick={() => setEditing(true)}
            disabled={hasLeft}
            title={hasLeft ? "Can't edit someone who has left" : undefined}
          >
            Edit details
          </Button>
          {!exit && (
            <Button variant="default" c="red.8" onClick={() => setRecordingExit(true)}>
              Record exit
            </Button>
          )}
          {canCancelExit && (
            <Button variant="default" onClick={() => setCancellingExit(true)}>
              Cancel exit
            </Button>
          )}
        </Group>
      </Group>
      <RecordExitModal employee={employee} opened={recordingExit} onClose={() => setRecordingExit(false)} />
      <EditDetailsModal employee={employee} opened={editing} onClose={() => setEditing(false)} />
      {payOptions && (
        <RecordPayChangeModal
          employee={employee}
          options={payOptions}
          opened={recordingPay}
          onClose={() => setRecordingPay(false)}
        />
      )}
      {exit && (
        <CancelExitModal employee={employee} exit={exit} opened={cancellingExit} onClose={() => setCancellingExit(false)} />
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
      <PayHistoryTable lines={withChanges(details.salary_history)} />
    </>
  )
}
