import { Group, Paper, SimpleGrid, Table, Text, Title } from '@mantine/core'

import type { SalaryLine } from '../../api/employeeDetails'
import { formatDate, formatMoney } from '../../lib/format'

const NUM = { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const

// What a bonus or grant came with: the joining line, or the cycle's round.
const cameWith = (line: SalaryLine) => (line.reason === 'joining' ? 'Joining' : `${line.review_cycle} round`)

function Figure({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Text fz={26} fw={700} mt={4} style={NUM}>
        {value}
      </Text>
      <Text size="sm" c="dimmed" mt={2}>
        {detail}
      </Text>
    </div>
  )
}

// A person's bonuses and RSU grants, from their joining and year-end lines.
// Neither is part of the yearly salary. Each RSU grant stands alone: the
// total is the sum of every grant. Vesting is Payroll's, not shown here.
export function BonusAndRsus({ lines }: { lines: SalaryLine[] }) {
  const grants = lines.filter((line) => line.rsu_grant_value)
  const bonuses = lines.filter((line) => line.bonus_amount)
  const lastBonus = bonuses.at(-1)
  const currency = lines[0]?.currency ?? 'USD'
  const grantRows = grants.map((line, i) => ({
    line,
    total: grants.slice(0, i + 1).reduce((sum, grant) => sum + (grant.rsu_grant_value ?? 0), 0),
  }))
  const runningTotal = grantRows.at(-1)?.total ?? 0

  return (
    <Paper withBorder radius="md" data-testid="bonus-and-rsus">
      <Group justify="space-between" align="baseline" px="lg" pt="md" pb="xs">
        <Title order={3} fz={18}>
          Bonus and RSUs
        </Title>
        <Text size="sm" c="dimmed">
          Not part of yearly pay · vesting is in Payroll
        </Text>
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" px="lg" pb="md">
        <Figure
          label="Total RSUs granted"
          value={formatMoney(runningTotal, currency)}
          detail={
            grants.length === 0
              ? 'No RSU grants'
              : `${grants.length} ${grants.length === 1 ? 'grant' : 'grants'} · latest ${formatDate(grants.at(-1)!.added_on)}`
          }
        />
        <Figure
          label="Last bonus"
          value={lastBonus ? formatMoney(lastBonus.bonus_amount!, lastBonus.currency) : '—'}
          detail={lastBonus ? `${cameWith(lastBonus)} · paid once` : 'No bonus yet'}
        />
      </SimpleGrid>
      {grantRows.length > 0 && (
        <Table verticalSpacing="sm" horizontalSpacing="lg" aria-label="RSU grants">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Granted on</Table.Th>
              <Table.Th>With</Table.Th>
              <Table.Th ta="right">Value</Table.Th>
              <Table.Th ta="right">Total so far</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {[...grantRows].reverse().map(({ line, total }) => (
              <Table.Tr key={line.id}>
                <Table.Td style={{ whiteSpace: 'nowrap' }}>{formatDate(line.added_on)}</Table.Td>
                <Table.Td>{cameWith(line)}</Table.Td>
                <Table.Td ta="right" style={NUM}>
                  {formatMoney(line.rsu_grant_value!, line.currency)}
                </Table.Td>
                <Table.Td ta="right" fw={600} style={NUM}>
                  {formatMoney(total, line.currency)}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Paper>
  )
}
