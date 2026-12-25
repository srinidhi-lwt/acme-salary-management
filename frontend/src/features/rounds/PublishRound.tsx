import { Alert, Badge, Button, Group, Loader, Modal, Select, SimpleGrid, Skeleton, Stack, Table, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import type { ReviewCycle } from '../../api/raiseRules'
import type { Publication, PublicationFilters } from '../../api/rounds'
import { fetchPublication, NOT_RATED_SCORE, NOT_RATED_TEXT, publishRound } from '../../api/rounds'
import { formatDate, formatDateTime, formatMoney } from '../../lib/format'
import { percent } from '../rules/ruleSet'

const NUM = { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const
const money = (amount: number | null, currency: string) => (amount ? formatMoney(amount, currency) : '—')

// Publishing a draft cycle: the rules become pay lines, one per person in
// the cycle, dated the raise date. A yes/no box shows what it adds first.
// The button sits beside "Set appraisal rules" on the cycle page.
export function PublishRound({ cycle, hasRules }: { cycle: ReviewCycle; hasRules: boolean }) {
  const [opened, setOpened] = useState(false)
  return (
    <>
      <Button onClick={() => setOpened(true)} disabled={!hasRules}>
        Publish cycle
      </Button>
      {opened && <PublishModal cycle={cycle} onClose={() => setOpened(false)} />}
    </>
  )
}

// A published cycle: "See its pay changes" shows what it added, read from
// the pay lines it saved, the same way the review showed them. Read only.
export function PayChanges({ cycle }: { cycle: ReviewCycle }) {
  const [opened, setOpened] = useState(false)
  return (
    <>
      <Button onClick={() => setOpened(true)}>See its pay changes</Button>
      {opened && <PayChangesModal cycle={cycle} onClose={() => setOpened(false)} />}
    </>
  )
}

function PayChangesModal({ cycle, onClose }: { cycle: ReviewCycle; onClose: () => void }) {
  const [filters, setFilters] = useState<PublicationFilters>({ countryId: null, departmentId: null })
  const saved = useQuery({
    queryKey: ['publication', cycle.id, filters],
    queryFn: () => fetchPublication(cycle.id, filters),
    placeholderData: keepPreviousData,
  })
  const data = saved.data
  return (
    <Modal
      opened
      onClose={onClose}
      size="80rem"
      title={`${cycle.name} pay changes`}
      styles={{ title: { fontSize: 'var(--mantine-h3-font-size)', fontWeight: 700 } }}
    >
      <Stack gap="md">
        {saved.isError ? (
          <Alert color="red">Couldn't load the pay changes. Please try again.</Alert>
        ) : !data ? (
          <Skeleton height={240} />
        ) : (
          <>
            <Group gap="sm">
              <Badge color="green" variant="light" tt="none">
                Published · read only
              </Badge>
              <Text size="sm" c="dimmed" data-testid="published-by">
                {data.published?.by && data.published.at ? (
                  <>
                    Published by <b>{data.published.by}</b> on {formatDateTime(data.published.at)} ·{' '}
                  </>
                ) : null}
                in force from {formatDate(cycle.raise_effective_on)}
              </Text>
            </Group>
            <PreviewBody data={data} cycle={cycle} filters={filters} onFilter={setFilters} loading={saved.isPlaceholderData} published />
          </>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Close
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}

function PublishModal({ cycle, onClose }: { cycle: ReviewCycle; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [filters, setFilters] = useState<PublicationFilters>({ countryId: null, departmentId: null })
  const preview = useQuery({
    queryKey: ['publication', cycle.id, filters],
    queryFn: () => fetchPublication(cycle.id, filters),
    placeholderData: keepPreviousData,
    gcTime: 0,
  })
  const publish = useMutation({
    mutationFn: () => publishRound(cycle.id),
    onSuccess: (result) => {
      notifications.show({
        color: 'green',
        title: `${cycle.name} published`,
        message: `${result.published} pay lines added, from ${formatDate(cycle.raise_effective_on)}`,
      })
      void queryClient.invalidateQueries()
      onClose()
    },
  })
  const data = preview.data
  const blocked = !data || data.problems.length > 0 || data.all_people === 0

  return (
    <Modal
      opened
      onClose={onClose}
      size="80rem"
      title={`Review ${cycle.name} before publishing`}
      styles={{ title: { fontSize: 'var(--mantine-h3-font-size)', fontWeight: 700 } }}
    >
      <Stack gap="md">
        {preview.isError ? (
          <Alert color="red">Couldn't work out the cycle. Please try again.</Alert>
        ) : !data ? (
          <Skeleton height={240} />
        ) : (
          <PreviewBody data={data} cycle={cycle} filters={filters} onFilter={setFilters} loading={preview.isPlaceholderData} />
        )}
        {publish.isError && <Alert color="red">{publish.error.message}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            No, go back
          </Button>
          <Button color="grape" onClick={() => publish.mutate()} disabled={blocked} loading={publish.isPending}>
            Yes, publish
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}

type BodyProps = {
  data: Publication
  cycle: ReviewCycle
  filters: PublicationFilters
  onFilter: (filters: PublicationFilters) => void
  // A new filter's figures are on their way: the old ones show, faded.
  loading?: boolean
  // What a published cycle added, rather than what publishing would add.
  published?: boolean
}

// The figures, totals and lines: the review before publishing and the pay
// changes after it show the same body.
function PreviewBody({ data, cycle, filters, onFilter, loading = false, published = false }: BodyProps) {
  const options = (list: Publication['countries']) => list.map((x) => ({ value: String(x.id), label: `${x.name} · ${x.people}` }))
  if (data.problems.length > 0) {
    return (
      <Alert color="red" title="Can't publish yet" data-testid="problems">
        {data.problems.map((problem) => (
          <Text key={problem} size="sm">
            {problem}
          </Text>
        ))}
      </Alert>
    )
  }
  const filtered = filters.countryId !== null || filters.departmentId !== null
  return (
    <>
      <Group gap="sm" align="flex-end">
        <Select
          label="Country"
          placeholder="Every country"
          clearable
          w={240}
          data={options(data.countries)}
          value={filters.countryId}
          onChange={(countryId) => onFilter({ ...filters, countryId })}
        />
        <Select
          label="Department"
          placeholder="Every department"
          clearable
          w={240}
          data={options(data.departments)}
          value={filters.departmentId}
          onChange={(departmentId) => onFilter({ ...filters, departmentId })}
        />
        {loading && (
          <Group gap={6} pb={8} data-testid="filter-loading">
            <Loader size="sm" color="grape" />
            <Text size="sm" c="dimmed">
              Loading…
            </Text>
          </Group>
        )}
        {!loading && filtered && (
          <Text size="sm" c="dimmed" pb={8} data-testid="showing">
            Showing {data.people} of {data.all_people}
            {!published && ` · publishing adds all ${data.all_people}`}
          </Text>
        )}
      </Group>
      <Stack gap="md" aria-busy={loading} style={{ opacity: loading ? 0.45 : 1, transition: 'opacity 150ms' }} data-testid="preview-figures">

      <Text size="sm" c="dimmed" data-testid="publish-not-rated">
        {NOT_RATED_TEXT}
        {data.not_rated > 0 && ` · ${data.not_rated} ${data.not_rated === 1 ? 'person' : 'people'} below`}
      </Text>

      <SimpleGrid cols={3} spacing="md">
        <Figure value={data.people} label={published ? 'got a new pay line' : 'get a new pay line'} />
        <Figure value={data.promotions} label="of them promoted" />
        <Figure value={data.unchanged} label="0% raise: no line" />
      </SimpleGrid>

      <Table verticalSpacing="xs" horizontalSpacing="md" aria-label="By currency">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Currency</Table.Th>
            <Table.Th ta="right">People</Table.Th>
            <Table.Th ta="right">{published ? 'Yearly pay before' : 'Yearly pay now'}</Table.Th>
            <Table.Th ta="right">From {formatDate(cycle.raise_effective_on)}</Table.Th>
            <Table.Th ta="right">Variable pay</Table.Th>
            <Table.Th ta="right">RSUs</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {data.by_currency.map((c) => (
            <Table.Tr key={c.currency}>
              <Table.Td fw={600}>{c.currency}</Table.Td>
              <Table.Td ta="right">{c.people}</Table.Td>
              <Table.Td ta="right" style={NUM}>
                {formatMoney(c.salary_before, c.currency)}
              </Table.Td>
              <Table.Td ta="right" fw={600} style={NUM}>
                {formatMoney(c.salary_after, c.currency)}
              </Table.Td>
              <Table.Td ta="right" style={NUM}>
                {money(c.variable_pay, c.currency)}
              </Table.Td>
              <Table.Td ta="right" style={NUM}>
                {money(c.rsu, c.currency)}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>


      <Table.ScrollContainer minWidth={1100} maxHeight={420}>
        <Table verticalSpacing="xs" horizontalSpacing="md" stickyHeader aria-label="New pay lines">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Person</Table.Th>
              <Table.Th>Rating</Table.Th>
              <Table.Th>Title</Table.Th>
              <Table.Th ta="right">{published ? 'Before' : 'Now'}</Table.Th>
              <Table.Th ta="right">Raise</Table.Th>
              <Table.Th ta="right">New</Table.Th>
              <Table.Th ta="right">Variable pay</Table.Th>
              <Table.Th ta="right">RSUs</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {data.lines.map((line) => (
              <Table.Tr key={line.employee_id}>
                <Table.Td>
                  <Text size="sm" fw={600}>
                    {line.full_name}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {line.country} · {line.department}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Group gap={6} wrap="nowrap">
                    <b>{line.score}</b>
                    {line.promoted && (
                      <Badge size="sm" color="grape" variant="light" tt="none">
                        Promoted
                      </Badge>
                    )}
                    {!line.rated && (
                      <Badge size="sm" color="blue" variant="light" tt="none">
                        Not rated: counted as {NOT_RATED_SCORE}
                      </Badge>
                    )}
                    {line.half && (
                      <Badge size="sm" color="orange" variant="light" tt="none">
                        Half: joined 6–12 months before
                      </Badge>
                    )}
                  </Group>
                </Table.Td>
                <Table.Td>{line.job_title}</Table.Td>
                <Table.Td ta="right" style={NUM}>
                  {formatMoney(line.salary_before, line.currency)}
                </Table.Td>
                <Table.Td ta="right" c="green.8" fw={600} style={NUM}>
                  +{percent(line.percent)}
                </Table.Td>
                <Table.Td ta="right" fw={600} style={NUM}>
                  {formatMoney(line.salary_after, line.currency)}
                </Table.Td>
                <Table.Td ta="right" style={NUM}>
                  {money(line.variable_pay, line.currency)}
                </Table.Td>
                <Table.Td ta="right" style={NUM}>
                  {money(line.rsu, line.currency)}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {data.people > data.lines.length && (
        <Text size="sm" c="dimmed">
          Showing the first {data.lines.length} of {data.people}: narrow it with the filters above.
        </Text>
      )}
      </Stack>
    </>
  )
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <Text fz={30} fw={800} lh={1} style={NUM}>
        {value.toLocaleString('en-IN')}
      </Text>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
    </div>
  )
}
