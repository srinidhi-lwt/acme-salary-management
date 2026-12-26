import { Alert, Badge, Box, Button, Group, Paper, Skeleton, Stack, Table, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'

import type { ReviewCycleSummary } from '../../api/raiseRules'
import { fetchReviewCycles } from '../../api/raiseRules'
import { formatDate } from '../../lib/format'
import { Link } from '../../lib/Link'
import { navigate } from '../../lib/router'
import { NewCycle } from './NewCycle'

const count = (n: number) => n.toLocaleString('en-IN')

// The whole row opens the cycle; its name is the real link for keyboards
// and new tabs.
const openRow = (to: string) => (event: React.MouseEvent) => {
  if ((event.target as HTMLElement).closest('a')) return
  if (event.metaKey || event.ctrlKey) window.open(to, '_blank')
  else navigate(to)
}

// Every appraisal cycle, newest first, with how many employees it applies
// to, its rules and its pay changes.
export function RoundsPage() {
  const cycles = useQuery({ queryKey: ['review-cycles'], queryFn: fetchReviewCycles })

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>Appraisal cycles</Title>
          <Text c="dimmed" size="sm">
            One cycle a year, April to March · click a cycle to see who is in it
          </Text>
        </div>
        {cycles.data && cycles.data.review_cycles.length > 0 && <NewCycle years={cycles.data.years_to_create} />}
      </Group>
      {cycles.isError ? (
        <Alert color="red" title="Couldn't load the appraisal cycles">
          Please try again in a moment.
        </Alert>
      ) : !cycles.data ? (
        <Skeleton height={420} radius="md" />
      ) : cycles.data.review_cycles.length === 0 ? (
        <Paper withBorder radius="md" p="xl" ta="center" data-testid="no-cycles">
          <Stack align="center" gap="sm">
            <Text fw={700}>No appraisal cycles yet</Text>
            <Text c="dimmed" size="sm">
              Create one to set its appraisal rules and publish it
            </Text>
            <NewCycle years={cycles.data.years_to_create} />
          </Stack>
        </Paper>
      ) : (
        <Paper withBorder radius="md">
          <Table verticalSpacing="sm" horizontalSpacing="lg" highlightOnHover aria-label="Appraisal cycles">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Cycle</Table.Th>
                <Table.Th visibleFrom="md">Ratings for</Table.Th>
                <Table.Th visibleFrom="md">Raise from</Table.Th>
                <Table.Th visibleFrom="md">Status</Table.Th>
                <Table.Th ta="right" visibleFrom="md">
                  Rated
                </Table.Th>
                <Table.Th ta="right" visibleFrom="md">
                  In the cycle
                </Table.Th>
                <Table.Th aria-label="Rules and pay changes" />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {cycles.data.review_cycles.map((cycle) => (
                <Table.Tr key={cycle.id} onClick={openRow(`/cycles/${cycle.id}`)} style={{ cursor: 'pointer' }}>
                  <Table.Td>
                    <Link to={`/cycles/${cycle.id}`} fw={600}>
                      {cycle.name}
                    </Link>
                    {/* No room for its own column on a phone. */}
                    <Box hiddenFrom="md">
                      <Status cycle={cycle} />
                    </Box>
                  </Table.Td>
                  <Table.Td visibleFrom="md">
                    {formatDate(cycle.starts_on)} – {formatDate(cycle.ends_on)}
                  </Table.Td>
                  <Table.Td visibleFrom="md">{formatDate(cycle.raise_effective_on)}</Table.Td>
                  <Table.Td visibleFrom="md">
                    <Status cycle={cycle} />
                  </Table.Td>
                  <Table.Td ta="right" visibleFrom="md">
                    {count(cycle.reviews)}
                  </Table.Td>
                  <Table.Td ta="right" fw={700} visibleFrom="md">
                    {count(cycle.in_round)}
                  </Table.Td>
                  {/* A click here is for a button, not the row. */}
                  <Table.Td onClick={(event) => event.stopPropagation()} style={{ cursor: 'default' }}>
                    <CycleButtons cycle={cycle} />
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Paper>
      )}
    </Stack>
  )
}

function Status({ cycle }: { cycle: ReviewCycleSummary }) {
  const draft = cycle.status === 'draft'
  return (
    <Badge variant={draft ? 'outline' : 'light'} color={draft ? 'orange' : 'green'} tt="none">
      {draft ? 'Draft' : 'Published'}
    </Badge>
  )
}

// Its rules, then its pay changes; until it is published, the review where
// HR publishes it, which needs rules first. The next step is filled in.
function CycleButtons({ cycle }: { cycle: ReviewCycleSummary }) {
  const draft = cycle.status === 'draft'
  const hasRules = cycle.batches > 0
  const rules = hasRules || !draft ? 'See rules' : 'Set rules'
  const pay = draft ? 'Review' : 'Pay changes'
  return (
    <Group gap="xs" justify="flex-end">
      <Button
        w={124}
        px="xs"
        variant={draft && !hasRules ? 'filled' : 'default'}
        aria-label={`${rules}, ${cycle.name}`}
        onClick={() => navigate(`/appraisal-rules?cycle=${cycle.id}`)}
      >
        {rules}
      </Button>
      <Button
        w={124}
        px="xs"
        variant={draft && hasRules ? 'filled' : 'default'}
        aria-label={`${pay}, ${cycle.name}`}
        disabled={draft && !hasRules}
        title={draft && !hasRules ? 'Set the rules first' : undefined}
        onClick={() => navigate(`/cycles/${cycle.id}/review`)}
      >
        {pay}
      </Button>
    </Group>
  )
}
