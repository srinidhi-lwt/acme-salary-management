import { Alert, Badge, Group, Paper, Skeleton, Stack, Table, Text, Title } from '@mantine/core'
import { useQuery } from '@tanstack/react-query'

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

// Every raise round, newest first, with how many people it applies to.
export function RoundsPage() {
  const cycles = useQuery({ queryKey: ['review-cycles'], queryFn: fetchReviewCycles })

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>Appraisal cycles</Title>
          <Text c="dimmed" size="sm">
            One cycle a year, April to March · click a cycle to see who it applies to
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
                <Table.Th>Ratings for</Table.Th>
                <Table.Th>Raise from</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th ta="right">Employees rated</Table.Th>
                <Table.Th ta="right">In the cycle</Table.Th>
                <Table.Th>Rules</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {cycles.data.review_cycles.map((cycle) => (
                <Table.Tr key={cycle.id} onClick={openRow(`/cycles/${cycle.id}`)} style={{ cursor: 'pointer' }}>
                  <Table.Td>
                    <Link to={`/cycles/${cycle.id}`} fw={600}>
                      {cycle.name}
                    </Link>
                  </Table.Td>
                  <Table.Td>
                    {formatDate(cycle.starts_on)} – {formatDate(cycle.ends_on)}
                  </Table.Td>
                  <Table.Td>{formatDate(cycle.raise_effective_on)}</Table.Td>
                  <Table.Td>
                    <Badge variant={cycle.status === 'draft' ? 'outline' : 'light'} color={cycle.status === 'draft' ? 'orange' : 'green'} tt="none">
                      {cycle.status === 'draft' ? 'Draft' : 'Published'}
                    </Badge>
                  </Table.Td>
                  <Table.Td ta="right">{count(cycle.reviews)}</Table.Td>
                  <Table.Td ta="right" fw={700}>
                    {count(cycle.in_round)}
                  </Table.Td>
                  <Table.Td>
                    {cycle.batches > 0 ? (
                      <Text size="sm" c="green.8">
                        ✓ Set
                      </Text>
                    ) : (
                      <Text size="sm" c="dimmed">
                        Not set yet
                      </Text>
                    )}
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
