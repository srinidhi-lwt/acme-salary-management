import { Badge, Group, Paper, SimpleGrid, Table, Text, Title } from '@mantine/core'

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
// total is the sum of every grant made so far; one from a published round
// shows as upcoming until its date. Vesting is Payroll's, not shown here.
export function BonusAndRsus({ lines }: { lines: SalaryLine[] }) {
  const allGrants = lines.filter((line) => line.rsu_grant_value)
  const grants = allGrants.filter((line) => !line.upcoming)
  const nextGrant = allGrants.find((line) => line.upcoming)
  const bonuses = lines.filter((line) => line.bonus_amount && !line.upcoming)
  const nextBonus = lines.find((line) => line.bonus_amount && line.upcoming)
  const lastBonus = bonuses.at(-1)
  const currency = lines[0]?.currency ?? 'USD'
  const grantRows = allGrants.map((line, i) => ({
    line,
    total: allGrants.slice(0, i + 1).reduce((sum, grant) => sum + (grant.rsu_grant_value ?? 0), 0),
  }))
  const runningTotal = grants.reduce((sum, grant) => sum + (grant.rsu_grant_value ?? 0), 0)
  const upcoming = (line: SalaryLine | undefined, amount: number | null | undefined) =>
    line && amount ? ` · next ${formatMoney(amount, line.currency)} on ${formatDate(line.added_on)}` : ''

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
          detail={`${
            grants.length === 0
              ? 'No RSU grants yet'
              : `${grants.length} ${grants.length === 1 ? 'grant' : 'grants'} · latest ${formatDate(grants.at(-1)!.added_on)}`
          }${upcoming(nextGrant, nextGrant?.rsu_grant_value)}`}
        />
        <Figure
          label="Last bonus"
          value={lastBonus ? formatMoney(lastBonus.bonus_amount!, lastBonus.currency) : '—'}
          detail={`${lastBonus ? `${cameWith(lastBonus)} · paid once` : 'No bonus yet'}${upcoming(nextBonus, nextBonus?.bonus_amount)}`}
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
                <Table.Td>
                  {cameWith(line)}
                  {line.upcoming && (
                    <Badge size="sm" variant="light" color="orange" tt="none" ml={8}>
                      Upcoming
                    </Badge>
                  )}
                </Table.Td>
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
