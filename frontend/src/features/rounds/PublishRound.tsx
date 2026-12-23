import { Alert, Badge, Button, Group, Modal, Paper, SimpleGrid, Skeleton, Stack, Table, Text, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import type { ReviewCycle } from '../../api/raiseRules'
import type { Publication } from '../../api/rounds'
import { fetchPublication, publishRound } from '../../api/rounds'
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
              ? `Adds each person's new pay, bonus and RSU from the rules, from ${formatDate(cycle.raise_effective_on)} · locks the rules · can't be undone`
              : 'Set and apply the raise rules first'}
          </Text>
        </div>
        <Button onClick={() => setOpened(true)} disabled={!hasRules}>
          Publish round
        </Button>
      </Group>
      {opened && <PublishModal cycle={cycle} onClose={() => setOpened(false)} />}
    </Paper>
  )
}

function PublishModal({ cycle, onClose }: { cycle: ReviewCycle; onClose: () => void }) {
  const queryClient = useQueryClient()
  const preview = useQuery({ queryKey: ['publication', cycle.id], queryFn: () => fetchPublication(cycle.id), gcTime: 0 })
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
  const blocked = !data || data.problems.length > 0 || data.people === 0

  return (
    <Modal opened onClose={onClose} size="80rem" title={<Title order={3}>Publish {cycle.name}?</Title>}>
      <Stack gap="md">
        {preview.isError ? (
          <Alert color="red">Couldn't work out the round. Please try again.</Alert>
        ) : !data ? (
          <Skeleton height={240} />
        ) : (
          <PreviewBody data={data} cycle={cycle} />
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

function PreviewBody({ data, cycle }: { data: Publication; cycle: ReviewCycle }) {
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
  return (
    <>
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
            <Table.Th ta="right">RSU grants</Table.Th>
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
              <Table.Td ta="right" style={NUM}>
                {money(c.rsu, c.currency)}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>

      <Table.ScrollContainer minWidth={1000} mah={360}>
        <Table verticalSpacing="xs" horizontalSpacing="md" stickyHeader aria-label="New pay lines">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Person</Table.Th>
              <Table.Th>Rating</Table.Th>
              <Table.Th ta="right">Raise</Table.Th>
              <Table.Th>Title</Table.Th>
              <Table.Th ta="right">Now</Table.Th>
              <Table.Th ta="right">New</Table.Th>
              <Table.Th ta="right">Bonus</Table.Th>
              <Table.Th ta="right">RSU grant</Table.Th>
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
                    {line.country}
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
                    {line.half && (
                      <Badge size="sm" color="orange" variant="light" tt="none">
                        Half: joined 6–12 months before
                      </Badge>
                    )}
                  </Group>
                </Table.Td>
                <Table.Td ta="right" style={NUM}>
                  {percent(line.percent)}
                </Table.Td>
                <Table.Td>{line.job_title}</Table.Td>
                <Table.Td ta="right" style={NUM}>
                  {formatMoney(line.salary_before, line.currency)}
                </Table.Td>
                <Table.Td ta="right" fw={600} style={NUM}>
                  {formatMoney(line.salary_after, line.currency)}
                </Table.Td>
                <Table.Td ta="right" style={NUM}>
                  {money(line.bonus, line.currency)}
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
          Showing the first {data.lines.length} of {data.people}.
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
