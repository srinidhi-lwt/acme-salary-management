import { Paper, SimpleGrid, Text } from '@mantine/core'
import type { ReactNode } from 'react'

import { formatDate, formatMoney, parseDate } from '../../lib/format'
import type { PaySummary } from './payHistory'
import { formatDuration, formatPercent } from './payHistory'
import { REASONS } from './reasons'

function Card({ label, value, detail }: { label: string; value: ReactNode; detail: string }) {
  return (
    <Paper withBorder radius="md" p="md">
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Text fz={26} fw={700} mt={4} style={{ fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </Text>
      <Text size="sm" c="dimmed" mt={2}>
        {detail}
      </Text>
    </Paper>
  )
}

const monthYear = (iso: string) => parseDate(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })

export function PaySummaryCards({ summary }: { summary: PaySummary }) {
  const { current, first } = summary
  const growthPct = (summary.growthMultiple - 1) * 100

  return (
    <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="md">
      <Card
        label="Current yearly pay"
        value={formatMoney(current.annual_salary, current.currency)}
        detail={`Since ${formatDate(current.added_on)} · ${REASONS[current.reason].label.toLowerCase()}${
          current.changePct === null ? '' : ` ${formatPercent(current.changePct)}`
        }`}
      />
      <Card
        label="Growth since joining"
        value={
          <>
            {summary.growthMultiple.toFixed(1)}×{' '}
            <Text span fz={16} fw={600} c="dimmed">
              ({formatPercent(growthPct)})
            </Text>
          </>
        }
        detail={`From ${formatMoney(first.annual_salary, first.currency)} in ${monthYear(first.added_on)}`}
      />
      <Card
        label="Average annual raise"
        value={summary.averageAnnualRaisePct === null ? '—' : formatPercent(summary.averageAnnualRaisePct)}
        detail={
          summary.annualRaises === 0
            ? 'No annual raises yet'
            : `Over ${summary.annualRaises} annual ${summary.annualRaises === 1 ? 'raise' : 'raises'}, as recorded`
        }
      />
      <Card
        label="Promotions"
        value={summary.promotions}
        detail={`${current.job_title} since ${monthYear(summary.titleSince)} (${formatDuration(summary.titleSince)})`}
      />
    </SimpleGrid>
  )
}
