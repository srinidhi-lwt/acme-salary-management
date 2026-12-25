import { Alert, Badge, Button, Group, Pagination, Select, Skeleton, Stack, Table, Text, Title } from '@mantine/core'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { fetchFilterOptions } from '../../api/filterOptions'
import type { PayChangeFilters, PayChangeReason } from '../../api/payChanges'
import { fetchPayChanges, payChangesDownload } from '../../api/payChanges'
import { DownloadButton } from '../../components/DownloadButton'
import { readParam, writeParams } from '../../lib/addressParams'
import { formatDate, formatMoney } from '../../lib/format'
import { Link } from '../../lib/Link'
import { formatPercent } from '../employee/payHistory'
import { sinceChoices } from './sinceChoices'

const REASONS: Record<PayChangeReason, { label: string; color: string }> = {
  annual_raise: { label: 'Annual raise', color: 'teal' },
  promotion: { label: 'Promotion', color: 'grape' },
  adjustment: { label: 'Adjustment', color: 'blue' },
  correction: { label: 'Correction', color: 'orange' },
}

const NONE: PayChangeFilters = { reason: '', country: '', department: '', since: '' }

// Every pay change across ACME, newest first, 50 a page.
export function PayChangesPage() {
  const [filters, setFilters] = useState<PayChangeFilters>(() => ({
    reason: readParam('reason'), country: readParam('country'), department: readParam('department'), since: readParam('since'),
  }))
  const [page, setPage] = useState(1)
  const [periods] = useState(() => {
    const choices = sinceChoices(new Date())
    // A day from a shared link that isn't one of today's choices.
    const given = /^\d{4}-\d{2}-\d{2}$/.test(filters.since) && !choices.some((c) => c.value === filters.since)
    return given ? [...choices, { value: filters.since, label: `Since ${formatDate(filters.since)}` }] : choices
  })
  const options = useQuery({ queryKey: ['filter-options'], queryFn: fetchFilterOptions, staleTime: Infinity })
  const { data, isError, isPlaceholderData } = useQuery({
    queryKey: ['pay-changes', filters, page],
    queryFn: () => fetchPayChanges(filters, page),
    placeholderData: keepPreviousData,
  })

  function filter(change: Partial<PayChangeFilters>) {
    const next = { ...filters, ...change }
    setFilters(next)
    setPage(1)
    writeParams(next)
  }

  const total = data?.meta.total ?? 0
  const pick = (key: keyof PayChangeFilters, label: string, all: string, choices: { value: string; label: string }[]) => (
    <Select
      w={190}
      aria-label={label}
      allowDeselect={false}
      data={[{ value: '', label: all }, ...choices]}
      value={filters[key]}
      onChange={(value) => filter({ [key]: value ?? '' })}
    />
  )

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <div>
          <Title order={2}>Pay changes</Title>
          <Text c="dimmed" size="sm">
            Every raise, promotion and correction, newest first
          </Text>
        </div>
        <DownloadButton href={payChangesDownload(filters)} disabled={total === 0} />
      </Group>

      <Group gap="sm">
        {pick('reason', 'Reason', 'Every reason', Object.entries(REASONS).map(([value, { label }]) => ({ value, label })))}
        {pick('country', 'Country', 'Every country', options.data?.countries.map((c) => ({ value: c.code, label: c.name })) ?? [])}
        {pick('department', 'Team', 'Every team', options.data?.departments.map((d) => ({ value: String(d.id), label: d.name })) ?? [])}
        {pick('since', 'Since', 'Any time', periods)}
        {Object.values(filters).some(Boolean) && (
          <Button variant="subtle" onClick={() => filter(NONE)}>
            Clear filters
          </Button>
        )}
      </Group>

      {isError ? (
        <Alert color="red" title="Couldn't load the pay changes">
          Please try again in a moment.
        </Alert>
      ) : !data ? (
        <Skeleton height={420} radius="md" />
      ) : total === 0 ? (
        <Text c="dimmed">No pay changes match these filters.</Text>
      ) : (
        <>
          <Text size="sm" c="dimmed" data-testid="changes-count">
            {total.toLocaleString('en-IN')} {total === 1 ? 'change' : 'changes'}
          </Text>
          <Table.ScrollContainer minWidth={960} style={{ opacity: isPlaceholderData ? 0.45 : 1 }} aria-busy={isPlaceholderData}>
            <Table verticalSpacing="sm" aria-label="Pay changes">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Person</Table.Th>
                  <Table.Th>Why</Table.Th>
                  <Table.Th>Job</Table.Th>
                  <Table.Th>From</Table.Th>
                  <Table.Th ta="right">Before</Table.Th>
                  <Table.Th ta="right">After</Table.Th>
                  <Table.Th ta="right">Change</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {data.changes.map((c) => (
                  <Table.Tr key={c.id}>
                    <Table.Td>
                      <Link to={`/employees/${c.employee_id}`} fw={600} c="dark" size="sm">
                        {c.full_name}
                      </Link>
                      <Text size="xs" c="dimmed">
                        {c.department} · {c.country}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={REASONS[c.reason].color} tt="none">
                        {REASONS[c.reason].label}
                      </Badge>
                      {c.note && (
                        <Text size="xs" c="dimmed" maw={220}>
                          {c.note}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      {c.job_title}
                      {c.title_before !== c.job_title && (
                        <Text size="xs" c="dimmed">
                          was {c.title_before}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      {formatDate(c.added_on)}
                      {c.upcoming && (
                        <Text size="xs" c="orange.9" fw={600}>
                          Upcoming
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td ta="right">{formatMoney(c.salary_before, c.currency)}</Table.Td>
                    <Table.Td ta="right" fw={700}>
                      {formatMoney(c.salary_after, c.currency)}
                    </Table.Td>
                    <Table.Td ta="right" fw={600} c={c.percent < 0 ? 'red.8' : 'green.8'}>
                      {formatPercent(c.percent)}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          {total > data.meta.per_page && (
            <Group justify="center">
              <Pagination total={Math.ceil(total / data.meta.per_page)} value={page} onChange={setPage} />
            </Group>
          )}
        </>
      )}
    </Stack>
  )
}
