import { Alert, Badge, Button, Group, Paper, SimpleGrid, Skeleton, Stack, Table, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'

import { ApiError } from '../../api/client'
import type { RoundPage as Page } from '../../api/rounds'
import { fetchRound, NOT_RATED_SCORE, NOT_RATED_TEXT } from '../../api/rounds'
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
  const byCountry = new Map(round.by_country.map((c) => [c.country_id, c]))
  const byDepartment = new Map(round.by_department.map((d) => [d.department_id, d.people]))
  const scoreTotal = (score: number) => round.by_country.reduce((sum, c) => sum + (c.by_score[score] ?? 0), 0)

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
          <Text c="dimmed" size="sm">
            Ratings for {formatDate(cycle.starts_on)} – {formatDate(cycle.ends_on)} · raise from{' '}
            {formatDate(cycle.raise_effective_on)}
          </Text>
          {draft && (
            <Text c="dimmed" size="sm" data-testid="not-rated">
              {NOT_RATED_TEXT}
            </Text>
          )}
        </div>
        <Button variant={page.rules ? 'default' : 'filled'} onClick={() => navigate(`/appraisal-rules?cycle=${cycle.id}`)}>
          {page.rules ? 'See its appraisal rules' : 'Set appraisal rules'}
        </Button>
      </Group>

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

      {draft && <PublishRound cycle={cycle} hasRules={page.rules !== null} />}

      <Paper withBorder radius="md">
        <Title order={3} fz={18} px="lg" pt="md" pb="xs">
          Left out, and why
        </Title>
        <Table verticalSpacing="sm" horizontalSpacing="lg" aria-label="Left out">
          <Table.Tbody>
            <Table.Tr>
              <Table.Td>
                <b>On notice</b>: leaving before {round.notice_days} days after the raise date
              </Table.Td>
              <Table.Td ta="right" fw={700}>
                {count(round.left_out.on_notice)}
              </Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Td>
                <b>Joined less than 6 months</b> before the raise: after {formatDate(round.joined_before)}
              </Table.Td>
              <Table.Td ta="right" fw={700}>
                {count(round.left_out.too_new)}
              </Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </Paper>

      <Paper withBorder radius="md">
        <Title order={3} fz={18} px="lg" pt="md" pb="xs">
          In the cycle, by country and rating
        </Title>
        <Table.ScrollContainer minWidth={800}>
          <Table verticalSpacing="sm" horizontalSpacing="lg" withColumnBorders aria-label="In the cycle by country and rating">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Country</Table.Th>
                {page.rating_levels.map((level) => (
                  <Table.Th key={level.id} ta="right" title={level.label}>
                    Rated {level.score}
                  </Table.Th>
                ))}
                <Table.Th ta="right">People</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {page.countries.map((country) => {
                const row = byCountry.get(country.id)
                return (
                  <Table.Tr key={country.id}>
                    <Table.Td>
                      <CountryWord>{country.name}</CountryWord>
                    </Table.Td>
                    {page.rating_levels.map((level) => (
                      <Table.Td key={level.id} ta="right">
                        {count(row?.by_score[level.score] ?? 0)}
                      </Table.Td>
                    ))}
                    <Table.Td ta="right" fw={700}>
                      {count(row?.people ?? 0)}
                    </Table.Td>
                  </Table.Tr>
                )
              })}
              <Table.Tr bg="gray.0">
                <Table.Td fw={700}>All countries</Table.Td>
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

      <Paper withBorder radius="md" p="lg">
        <Title order={3} fz={18} mb="sm">
          In the cycle, by department
        </Title>
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm" aria-label="In the cycle by department">
          {page.departments.map((department) => (
            <Group key={department.id} justify="space-between" wrap="nowrap">
              <DepartmentWord>{department.name}</DepartmentWord>
              <Text fw={700}>{count(byDepartment.get(department.id) ?? 0)}</Text>
            </Group>
          ))}
        </SimpleGrid>
      </Paper>
    </>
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
