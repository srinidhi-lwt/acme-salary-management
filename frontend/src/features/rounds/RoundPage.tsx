import { Alert, Badge, Box, Button, Group, List, Paper, SegmentedControl, SimpleGrid, Skeleton, Stack, Table, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { RoundPage as Page } from '../../api/rounds'
import { fetchRound, NOT_RATED_SCORE } from '../../api/rounds'
import { formatDate } from '../../lib/format'
import { Link } from '../../lib/Link'
import { navigate } from '../../lib/router'
import { CountryWord, DepartmentWord } from '../rules/RuleWords'
import { PublishRound } from './PublishRound'

const count = (n: number) => n.toLocaleString('en-IN')

// One raise round: how many people it applies to, who is left out and
// why, and where the people in it are, by country, rating and department.
export function RoundPage({ id }: { id: number }) {
  const round = useQuery({ queryKey: ['round', id], queryFn: () => fetchRound(id) })

  return (
    <Stack gap="lg">
      <Link to="/cycles" size="sm">
        ← Appraisal cycles
      </Link>
      {round.isError ? (
        <Alert color={round.error instanceof ApiError && round.error.status === 404 ? 'gray' : 'red'} title="Couldn't load this round">
          {round.error instanceof ApiError && round.error.status === 404 ? 'There is no such appraisal cycle.' : 'Please try again in a moment.'}
        </Alert>
      ) : !round.data ? (
        <Skeleton height={420} radius="md" />
      ) : (
        <RoundDetails page={round.data} />
      )}
    </Stack>
  )
}

function RoundDetails({ page }: { page: Page }) {
  const { review_cycle: cycle, round } = page
  const draft = cycle.status === 'draft'
  const leftOut = round.left_out.on_notice + round.left_out.too_new

  return (
    <>
      <Group justify="space-between" align="flex-end">
        <div>
          <Group gap="sm">
            <Title order={2}>{cycle.name} appraisal cycle</Title>
            <Badge variant={draft ? 'outline' : 'light'} color={draft ? 'orange' : 'green'} tt="none">
              {draft ? 'Draft' : 'Published'}
            </Badge>
          </Group>
        </div>
        <Group gap="sm">
          <Button variant={page.rules ? 'default' : 'filled'} onClick={() => navigate(`/appraisal-rules?cycle=${cycle.id}`)}>
            {page.rules ? 'See its appraisal rules' : 'Set appraisal rules'}
          </Button>
          {draft && <PublishRound cycle={cycle} hasRules={page.rules !== null} />}
        </Group>
      </Group>

      <Notes page={page} />

      <SimpleGrid cols={{ base: 2, md: 4 }} spacing="md">
        <Stat label="In this cycle" value={count(round.in_round)} note={`of ${count(round.rated)} rated${round.not_rated > 0 ? ` · ${count(round.not_rated)} not rated, counted as ${NOT_RATED_SCORE}` : ''}`} strong />
        <Stat label="Promoted" value={count(round.promoted)} note="in the cycle, rated 8 or more" />
        <Stat label="Left out" value={count(leftOut)} note="on notice or joined recently" />
        <Stat label="Contractors" value={count(round.contractors)} note="not rated, so not in a cycle" />
      </SimpleGrid>

      <Paper withBorder radius="md" p="lg">
        <Title order={3} fz={18} mb="sm">
          Rules
        </Title>
        {page.rules ? (
          <Text>
            Set by <b>{page.rules.applied_by}</b> · last applied {formatDate(page.rules.applied_at.slice(0, 10))}
          </Text>
        ) : (
          <Text c="dimmed">No appraisal rules set for {cycle.name} yet.</Text>
        )}
      </Paper>


      <InTheCycle page={page} />
    </>
  )
}

// Everything to know before setting rules, in one panel: the dates, who
// counts as 6, who is left out and why, and the next step.
function Notes({ page }: { page: Page }) {
  const { review_cycle: cycle, round } = page
  const draft = cycle.status === 'draft'
  const people = (n: number) => `${count(n)} ${n === 1 ? 'person' : 'people'}`
  const rows: { lead: string; text: string; people?: number; testId?: string }[] = [
    {
      lead: 'Dates',
      text: `ratings for ${formatDate(cycle.starts_on)} – ${formatDate(cycle.ends_on)} · raise from ${formatDate(cycle.raise_effective_on)}`,
    },
    ...(draft ? [{ lead: 'Not rated by the manager', text: `counted as ${NOT_RATED_SCORE}`, people: round.not_rated, testId: 'not-rated' }] : []),
    {
      lead: 'On notice',
      text: `leaving before ${round.notice_days} days after the raise: no raise`,
      people: round.left_out.on_notice,
    },
    {
      lead: `Joined after ${formatDate(round.joined_before)}`,
      text: 'less than 6 months before the raise: no raise',
      people: round.left_out.too_new,
    },
    ...(draft
      ? [
          {
            lead: 'Next',
            text: page.rules
              ? `Publish adds the new pay from ${formatDate(cycle.raise_effective_on)} · can't be undone`
              : 'set and apply the appraisal rules, then publish',
            testId: 'publish-hint',
          },
        ]
      : []),
  ]
  const title = draft ? 'Read before you set rules' : 'Notes'

  return (
    <Paper withBorder radius="md" bg="grape.0" px="md" py="sm">
      <Text size="sm" fw={700} mb={6}>
        {title}
      </Text>
      {/* Small dots in a fixed column, so every point starts at the same place. */}
      <List
        size="sm"
        spacing={4}
        aria-label={title}
        icon={<Box w={6} h={6} bg="grape.6" style={{ borderRadius: '50%' }} />}
        styles={{ itemWrapper: { alignItems: 'flex-start' }, itemIcon: { marginTop: 8, marginRight: 10 } }}
      >
        {rows.map((row) => (
          <List.Item key={row.lead} data-testid={row.testId}>
            <Text span size="sm" fw={600}>
              {row.lead}
            </Text>
            : {row.text}
            {row.people !== undefined && (
              <Text span size="sm" fw={700} c="grape.8">
                {' '}
                · {people(row.people)}
              </Text>
            )}
          </List.Item>
        ))}
      </List>
    </Paper>
  )
}

// Who is in the cycle, by country or by department (a switch), and rating.
function InTheCycle({ page }: { page: Page }) {
  const [by, setBy] = useState<'country' | 'department'>('country')
  const { round } = page
  const rows =
    by === 'country'
      ? page.countries.map((c) => ({ id: c.id, name: <CountryWord>{c.name}</CountryWord>, row: round.by_country.find((x) => x.country_id === c.id) }))
      : page.departments.map((d) => ({
          id: d.id,
          name: <DepartmentWord>{d.name}</DepartmentWord>,
          row: round.by_department.find((x) => x.department_id === d.id),
        }))
  const scoreTotal = (score: number) => round.by_country.reduce((sum, c) => sum + (c.by_score[score] ?? 0), 0)

  return (
    <Paper withBorder radius="md">
      <Group justify="space-between" px="lg" pt="md" pb="xs">
        <Title order={3} fz={18}>
          In the cycle
        </Title>
        <SegmentedControl
          aria-label="Show rows by"
          color="grape"
          value={by}
          onChange={(value) => setBy(value as 'country' | 'department')}
          data={[
            { value: 'country', label: 'By country' },
            { value: 'department', label: 'By department' },
          ]}
        />
      </Group>
      <Table.ScrollContainer minWidth={800}>
        <Table verticalSpacing="sm" horizontalSpacing="lg" withColumnBorders aria-label="In the cycle by rating">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{by === 'country' ? 'Country' : 'Department'}</Table.Th>
              {page.rating_levels.map((level) => (
                <Table.Th key={level.id} ta="right" title={level.label}>
                  Rated {level.score}
                </Table.Th>
              ))}
              <Table.Th ta="right">People</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map(({ id, name, row }) => (
              <Table.Tr key={id}>
                <Table.Td>{name}</Table.Td>
                {page.rating_levels.map((level) => (
                  <Table.Td key={level.id} ta="right">
                    {count(row?.by_score[level.score] ?? 0)}
                  </Table.Td>
                ))}
                <Table.Td ta="right" fw={700}>
                  {count(row?.people ?? 0)}
                </Table.Td>
              </Table.Tr>
            ))}
            <Table.Tr bg="gray.0">
              <Table.Td fw={700}>{by === 'country' ? 'All countries' : 'All departments'}</Table.Td>
              {page.rating_levels.map((level) => (
                <Table.Td key={level.id} ta="right" fw={700}>
                  {count(scoreTotal(level.score))}
                </Table.Td>
              ))}
              <Table.Td ta="right" fw={800}>
                {count(round.in_round)}
              </Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Paper>
  )
}

function Stat({ label, value, note, strong = false }: { label: string; value: string; note: string; strong?: boolean }) {
  return (
    <Paper withBorder radius="md" p="md" bg={strong ? 'grape.0' : undefined} data-testid={`stat-${label}`}>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Text fz={30} fw={800} c={strong ? 'grape.8' : undefined}>
        {value}
      </Text>
      <Text size="xs" c="dimmed">
        {note}
      </Text>
    </Paper>
  )
}
