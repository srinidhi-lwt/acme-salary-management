import { Text } from '@mantine/core'

import type { PayInsights } from '../../api/payInsights'
import { formatMoneyWords } from '../../lib/format'
import classes from './GrowthChart.module.css'

const TALLEST = 130

// One column a year; the last is today's total.
export function GrowthChart({ growth, currency }: { growth: PayInsights['growth']; currency: string }) {
  const most = Math.max(...growth.map((g) => g.total), 1)
  return (
    <div className={classes.scroll}>
      <ol className={classes.columns} aria-label="Total yearly pay by year">
        {growth.map((g) => (
          <li key={g.on}>
            <Text size="sm" fw={700}>
              {g.people === 0 ? '—' : formatMoneyWords(g.total, currency)}
            </Text>
            <div className={classes.column} style={{ height: Math.round((g.total / most) * TALLEST) }} aria-hidden="true" />
            <Text size="sm">{g.on.slice(0, 4)}</Text>
            <Text size="xs" c="dimmed">
              {g.people.toLocaleString('en-IN')} people
            </Text>
          </li>
        ))}
      </ol>
    </div>
  )
}
