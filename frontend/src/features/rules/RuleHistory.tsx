import { Badge, Group, Paper, Stack, Table, Text, Title, UnstyledButton } from '@mantine/core'
import { Fragment, useState } from 'react'

import type { RaiseRulesPage } from '../../api/raiseRules'
import { formatDate } from '../../lib/format'
import { DefaultSummary, ExceptionSentence } from './RuleWords'

// Every rule set applied in this cycle, newest first. Each Apply adds a
// batch; nothing is edited or deleted. Click one to see its lines.
export function RuleHistory({ page }: { page: RaiseRulesPage }) {
  const [open, setOpen] = useState<number | null>(page.review_cycle.status === 'raised' ? (page.batches[0]?.id ?? null) : null)

  return (
    <Paper withBorder radius="md">
      <Group justify="space-between" align="baseline" px="lg" pt="md" pb="xs">
        <Title order={3} fz={18}>
          Rule sets applied in {page.review_cycle.name}
        </Title>
        <Text size="sm" c="dimmed">
          Newest first · each Apply is kept · click one to see it
        </Text>
      </Group>
      {page.batches.length === 0 ? (
        <Text c="dimmed" px="lg" pb="md">
          None yet.
        </Text>
      ) : (
        <Table verticalSpacing="sm" horizontalSpacing="lg" aria-label="Rule sets applied">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Rule set</Table.Th>
              <Table.Th>Applied by</Table.Th>
              <Table.Th>Lines</Table.Th>
              <Table.Th ta="right">Rules changed</Table.Th>
              <Table.Th>State</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {page.batches.map((batch, index) => (
              <Fragment key={batch.id}>
                <Table.Tr bg={open === batch.id ? 'gray.0' : undefined}>
                  <Table.Td>
                    <UnstyledButton
                      fw={600}
                      c="blue.7"
                      onClick={() => setOpen(open === batch.id ? null : batch.id)}
                      aria-expanded={open === batch.id}
                    >
                      {open === batch.id ? '▾' : '▸'} #{batch.id}
                    </UnstyledButton>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{batch.created_by}</Text>
                    <Text size="xs" c="dimmed">
                      {formatDate(batch.created_at.slice(0, 10))}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    Default
                    {batch.exceptions.length > 0 &&
                      ` + ${batch.exceptions.length} rule override${batch.exceptions.length === 1 ? '' : 's'}`}
                  </Table.Td>
                  <Table.Td ta="right" fw={600}>
                    {batch.rules_changed}
                  </Table.Td>
                  <Table.Td>
                    <Badge size="sm" variant="light" color={index === 0 ? 'green' : 'gray'} tt="none">
                      {index === 0 ? 'In force' : 'Replaced'}
                    </Badge>
                  </Table.Td>
                </Table.Tr>
                {open === batch.id && (
                  <Table.Tr bg="gray.0">
                    <Table.Td colSpan={5}>
                      <Stack gap="xs" pl="md" pb="xs">
                        <Text size="xs" c="dimmed" fw={700} tt="uppercase">
                          Default
                        </Text>
                        <DefaultSummary lines={batch.default} lists={page} />
                        {batch.exceptions.length > 0 && (
                          <Text size="xs" c="dimmed" fw={700} tt="uppercase" mt="xs">
                            Rule overrides
                          </Text>
                        )}
                        {batch.exceptions.map((line, i) => (
                          <Text key={i} size="sm">
                            <b>#{i + 1}</b> <ExceptionSentence line={line} lists={page} />
                          </Text>
                        ))}
                      </Stack>
                    </Table.Td>
                  </Table.Tr>
                )}
              </Fragment>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Paper>
  )
}
