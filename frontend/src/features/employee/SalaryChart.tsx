import { Box, Group, Paper, Text, Title, UnstyledButton } from '@mantine/core'
import { useState } from 'react'

import type { SalaryLine, SalaryReason } from '../../api/employeeDetails'
import { formatDate, formatMoney, formatMoneyShort, parseDate } from '../../lib/format'
import type { LineWithChange } from './payHistory'
import { formatPercent } from './payHistory'
import { ReasonMark } from './ReasonMark'
import { REASONS } from './reasons'
import { chartGeometry, HEIGHT, WIDTH } from './chartGeometry'

const LEGEND: { reasons: SalaryReason[]; label: string }[] = [
  { reasons: ['joining', 'annual_raise'], label: 'Joining or annual raise' },
  { reasons: ['promotion'], label: 'Promotion' },
  { reasons: ['correction'], label: 'Correction' },
]

// Adjustment is no longer a reason: a correction covers it now. Old
// adjustment lines are drawn as corrections, and say what they were saved as.
const chartReason = (reason: SalaryReason): SalaryReason => (reason === 'adjustment' ? 'correction' : reason)
const chartLabel = (reason: SalaryReason) =>
  reason === 'adjustment' ? 'Correction (saved as Adjustment)' : REASONS[reason].label

type Props = {
  lines: LineWithChange[]
  // The right edge: today, or the exit date for someone who has left.
  until: string | null
}

export function SalaryChart({ lines, until }: Props) {
  const [active, setActive] = useState<number | null>(null)
  // Fixed when the chart opens, so redraws don't move the right edge.
  const [today] = useState(() => new Date())
  const chart = chartGeometry(lines, until ? parseDate(until) : today)
  const currency = lines[lines.length - 1].currency
  const shown = chart.points.find((p) => p.line.id === active)

  const describe = (line: SalaryLine & { changePct: number | null }) =>
    `${formatDate(line.added_on)}, ${chartLabel(line.reason)}, ${formatMoney(line.annual_salary, line.currency)}` +
    (line.changePct === null ? '' : `, ${formatPercent(line.changePct)}`)

  return (
    <Paper withBorder radius="md" p="lg">
      <Title order={3} fz={18}>
        Salary over time
      </Title>
      <Group gap="lg" mt="sm" mb="md">
        {LEGEND.map((item) => (
          <Group key={item.label} gap={6}>
            <ReasonMark reason={item.reasons[0]} size={13} />
            <Text size="sm" c="dimmed">
              {item.label}
            </Text>
          </Group>
        ))}
      </Group>

      <Group gap="sm" align="flex-start" wrap="nowrap">
        <Box pos="relative" w={52} h={HEIGHT} style={{ flexShrink: 0 }} aria-hidden>
          {chart.ticks.map((tick) => (
            <Text
              key={tick}
              size="xs"
              c="dimmed"
              pos="absolute"
              right={0}
              style={{ top: `${100 - (tick / chart.top) * 100}%`, transform: 'translateY(-50%)', fontVariantNumeric: 'tabular-nums' }}
            >
              {formatMoneyShort(tick, currency)}
            </Text>
          ))}
        </Box>

        <Box style={{ flex: 1, minWidth: 0 }}>
          <Box
            pos="relative"
            h={HEIGHT}
            role="img"
            aria-label={`Yearly pay over time, from ${formatMoney(lines[0].annual_salary, lines[0].currency)} to ${formatMoney(
              lines[lines.length - 1].annual_salary,
              currency,
            )}. Every value is in the pay history table below.`}
          >
            {chart.ticks.map((tick) => (
              <Box
                key={tick}
                pos="absolute"
                left={0}
                right={0}
                style={{
                  top: `${100 - (tick / chart.top) * 100}%`,
                  borderTop: tick === 0 ? '1px solid var(--mantine-color-gray-4)' : '1px dashed var(--mantine-color-gray-2)',
                }}
              />
            ))}
            <svg
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              preserveAspectRatio="none"
              aria-hidden="true"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}
            >
              <path d={chart.area} fill="#9c36b5" fillOpacity={0.07} />
              <path d={chart.line} fill="none" stroke="#9c36b5" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </svg>

            {chart.points.map(({ line, x, y }) => (
              <UnstyledButton
                key={line.id}
                aria-label={describe(lines.find((l) => l.id === line.id)!)}
                onMouseEnter={() => setActive(line.id)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(line.id)}
                onBlur={() => setActive(null)}
                pos="absolute"
                w={28}
                h={28}
                style={{
                  left: `${x}%`,
                  top: `${y}%`,
                  transform: 'translate(-50%, -50%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 2,
                }}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d={REASONS[chartReason(line.reason)].shape} fill={REASONS[chartReason(line.reason)].color} stroke="#fff" strokeWidth={2} />
                </svg>
              </UnstyledButton>
            ))}

            {shown && <Tooltip line={lines.find((l) => l.id === shown.line.id)!} x={shown.x} y={shown.y} />}
          </Box>

          <Box pos="relative" h={20} mt={8} aria-hidden>
            {chart.years.map(({ year, x }) => (
              <Text key={year} size="xs" c="dimmed" pos="absolute" style={{ left: `${x}%`, transform: 'translateX(-50%)' }}>
                {year}
              </Text>
            ))}
          </Box>
        </Box>
      </Group>
    </Paper>
  )
}

function Tooltip({ line, x, y }: { line: LineWithChange; x: number; y: number }) {
  // Keep the box inside the chart near its right and top edges.
  const shiftX = x > 70 ? 'calc(-100% - 14px)' : '14px'
  const shiftY = y < 30 ? '0' : '-100%'

  return (
    <Box
      role="tooltip"
      pos="absolute"
      bg="dark.7"
      c="white"
      p="xs"
      miw={180}
      style={{
        left: `${x}%`,
        top: `${y}%`,
        transform: `translate(${shiftX}, ${shiftY})`,
        borderRadius: 8,
        pointerEvents: 'none',
        zIndex: 3,
        boxShadow: '0 6px 18px rgba(0,0,0,0.18)',
      }}
    >
      <Text size="xs" c="gray.4">
        {formatDate(line.added_on)}
      </Text>
      <Text size="sm" fw={600}>
        {chartLabel(line.reason)}
      </Text>
      <Text fw={700} style={{ fontVariantNumeric: 'tabular-nums' }}>
        {formatMoney(line.annual_salary, line.currency)}{' '}
        {line.changePct !== null && (
          <Text span size="sm" fw={500} c="gray.4">
            {formatPercent(line.changePct)}
          </Text>
        )}
      </Text>
      <Text size="xs" c="gray.3">
        {line.job_title}
      </Text>
    </Box>
  )
}
