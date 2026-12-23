import { Alert, Badge, Button, Group, Modal, Paper, Select, SimpleGrid, Skeleton, Stack, Table, Text, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import type { ReviewCycle } from '../../api/raiseRules'
import type { Publication, PublicationFilters } from '../../api/rounds'
import { fetchPublication, NOT_RATED_SCORE, NOT_RATED_TEXT, publishRound } from '../../api/rounds'
import { formatDate, formatMoney } from '../../lib/format'
import { percent } from '../rules/ruleSet'

const NUM = { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const
const money = (amount: number | null, currency: string) => (amount ? formatMoney(amount, currency) : '—')

// Publishing a draft round: the rules become pay lines, one per person in
// the round, dated the raise date. A yes/no box shows what it adds first.
export function PublishRound({ cycle, hasRules }: { cycle: ReviewCycle; hasRules: boolean }) {
  const [opened, setOpened] = useState(false)
  return (
    <Paper withBorder radius="md" p="lg" bg="grape.0" data-testid="publish">
      <Group justify="space-between" wrap="wrap">
        <div>
          <Title order={3} fz={18}>
            Publish {cycle.name}
          </Title>
          <Text size="sm" c="dimmed">
            {hasRules
              ? `Adds each person's new pay and bonus from the rules, from ${formatDate(cycle.raise_effective_on)} · locks the rules · can't be undone`
              : 'Set and apply the appraisal rules first'}
          </Text>
        </div>
        <Button onClick={() => setOpened(true)} disabled={!hasRules}>
          Publish cycle
        </Button>
      </Group>
      {opened && <PublishModal cycle={cycle} onClose={() => setOpened(false)} />}
    </Paper>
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
    <Modal opened onClose={onClose} size="80rem" title={<Title order={3}>Publish {cycle.name}?</Title>}>
      <Stack gap="md">
        {preview.isError ? (
          <Alert color="red">Couldn't work out the cycle. Please try again.</Alert>
        ) : !data ? (
          <Skeleton height={240} />
        ) : (
          <PreviewBody data={data} cycle={cycle} filters={filters} onFilter={setFilters} />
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
}

function PreviewBody({ data, cycle, filters, onFilter }: BodyProps) {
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
        {filtered && (
          <Text size="sm" c="dimmed" pb={8} data-testid="showing">
            Showing {data.people} of {data.all_people} · publishing adds all {data.all_people}
          </Text>
        )}
      </Group>

      <Text size="sm" c="dimmed" data-testid="publish-not-rated">
        {NOT_RATED_TEXT}
        {data.not_rated > 0 && ` · ${data.not_rated} ${data.not_rated === 1 ? 'person' : 'people'} below`}
      </Text>

      <SimpleGrid cols={3} spacing="md">
        <Figure value={data.people} label="get a new pay line" />
        <Figure value={data.promotions} label="of them promoted" />
        <Figure value={data.unchanged} label="0% raise: no line" />
      </SimpleGrid>

      <Table verticalSpacing="xs" horizontalSpacing="md" aria-label="By currency">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Currency</Table.Th>
            <Table.Th ta="right">People</Table.Th>
            <Table.Th ta="right">Yearly pay now</Table.Th>
            <Table.Th ta="right">From {formatDate(cycle.raise_effective_on)}</Table.Th>
            <Table.Th ta="right">Bonuses</Table.Th>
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
                {money(c.bonus, c.currency)}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>


      <Table.ScrollContainer minWidth={1000} maxHeight={420}>
        <Table verticalSpacing="xs" horizontalSpacing="md" stickyHeader aria-label="New pay lines">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Person</Table.Th>
              <Table.Th>Rating</Table.Th>
              <Table.Th>Title</Table.Th>
              <Table.Th ta="right">Now</Table.Th>
              <Table.Th ta="right">Raise</Table.Th>
              <Table.Th ta="right">New</Table.Th>
              <Table.Th ta="right">Bonus</Table.Th>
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
                  {money(line.bonus, line.currency)}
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
