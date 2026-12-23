import { Badge, Group, Paper, Table, Text, Title } from '@mantine/core'

import { formatDate, formatMoney } from '../../lib/format'
import type { LineWithChange } from './payHistory'
import { formatPercent } from './payHistory'
import { ReasonMark } from './ReasonMark'
import { REASONS } from './reasons'

const NUM = { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const

export function PayHistoryTable({ lines }: { lines: LineWithChange[] }) {
  const newestFirst = [...lines].reverse()

  return (
    <Paper withBorder radius="md">
      <Group justify="space-between" align="baseline" px="lg" pt="md" pb="xs">
        <Title order={3} fz={18}>
          Pay history
        </Title>
        <Text size="sm" c="dimmed">
          Newest first · lines are never edited or deleted
        </Text>
      </Group>
      <Table.ScrollContainer minWidth={1280}>
        <Table verticalSpacing="sm" horizontalSpacing="lg" aria-label="Pay history">
          <Table.Thead>
            <Table.Tr>
              <Table.Th w="10%">Date</Table.Th>
              <Table.Th w="17%">Change</Table.Th>
              <Table.Th w="15%">Job title</Table.Th>
              <Table.Th w="11%" ta="right">
                Yearly pay
              </Table.Th>
              <Table.Th w="7%" ta="right">
                Change
              </Table.Th>
              <Table.Th w="9%" ta="right">
                Bonus
              </Table.Th>
              <Table.Th w="9%" ta="right">
                RSU grant
              </Table.Th>
              <Table.Th w="14%">Recorded by</Table.Th>
              <Table.Th>Note</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {newestFirst.map((line) => (
              <Table.Tr key={line.id} bg={line.upcoming ? 'orange.0' : undefined}>
                <Table.Td style={{ whiteSpace: 'nowrap' }}>{formatDate(line.added_on)}</Table.Td>
                <Table.Td>
                  <Group gap={8} wrap="nowrap">
                    <ReasonMark reason={line.reason} />
                    <Text size="sm" fw={500} style={{ whiteSpace: 'nowrap' }}>
                      {REASONS[line.reason].label}
                    </Text>
                    {line.is_current && (
                      <Badge size="sm" variant="light" tt="none" style={{ flexShrink: 0 }}>
                        Current
                      </Badge>
                    )}
                    {line.upcoming && (
                      <Badge size="sm" variant="light" color="orange" tt="none" style={{ flexShrink: 0 }}>
                        Upcoming · from {formatDate(line.added_on)}
                      </Badge>
                    )}
                  </Group>
                  {line.review_cycle && (
                    <Text size="xs" c="dimmed" mt={2}>
                      {line.review_cycle} round
                    </Text>
                  )}
                </Table.Td>
                <Table.Td>{line.job_title}</Table.Td>
                <Table.Td ta="right" fw={600} style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                  {formatMoney(line.annual_salary, line.currency)}
                </Table.Td>
                <Table.Td
                  ta="right"
                  c={line.changePct !== null && line.changePct < 0 ? 'red.8' : 'green.9'}
                  style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
                >
                  {line.changePct === null ? '—' : formatPercent(line.changePct)}
                </Table.Td>
                <Table.Td ta="right" c={line.bonus_amount ? undefined : 'dimmed'} style={NUM}>
                  {line.bonus_amount ? formatMoney(line.bonus_amount, line.currency) : '—'}
                </Table.Td>
                <Table.Td ta="right" c={line.rsu_grant_value ? undefined : 'dimmed'} style={NUM}>
                  {line.rsu_grant_value ? formatMoney(line.rsu_grant_value, line.currency) : '—'}
                </Table.Td>
                <Table.Td>
                  <Text size="sm">{line.recorded_by}</Text>
                  <Text size="xs" c="dimmed">
                    on {formatDate(line.recorded_on)}
                  </Text>
                </Table.Td>
                <Table.Td c="dimmed">{line.note}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Paper>
  )
}
