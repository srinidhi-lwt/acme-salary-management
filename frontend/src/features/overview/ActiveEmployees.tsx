import { Box, Paper, Text } from '@mantine/core'

import type { ActiveMonth } from '../../api/overview'
import { parseDate } from '../../lib/format'
import classes from './ActiveEmployees.module.css'

const HEIGHT = 200
// The line keeps clear of the box's edges: room for the numbers above.
const TOP = 34
const BOTTOM = 165

const count = (n: number) => n.toLocaleString('en-IN')
// Three letters each: "Sep", where the browser says "Sept".
const monthName = (on: string) => parseDate(on).toLocaleDateString('en-GB', { month: 'short' }).slice(0, 3)

// How many active employees there are, and whether that is going up, down
// or staying flat, month by month.
export function ActiveEmployees({ months }: { months: ActiveMonth[] }) {
  const now = months[months.length - 1]
  const counts = months.map((m) => m.active)
  const lowest = Math.min(...counts)
  const spread = Math.max(...counts) - lowest
  // A flat year is a level line in the middle.
  const top = (active: number) => (spread === 0 ? (TOP + BOTTOM) / 2 : BOTTOM - ((active - lowest) / spread) * (BOTTOM - TOP))
  const points = months.map((m, i) => `${i + 0.5},${top(m.active)}`).join(' ')

  return (
    <Paper withBorder radius="md" p="md" component="section" aria-label="Active employees">
      <Text size="sm" c="dimmed">
        Active employees
      </Text>
      <Text fz={40} fw={800} lh={1.2} c="grape.8" data-testid="active-now">
        {count(now.active)}
      </Text>
      <Text fw={600} mb="xs" data-testid="active-change">
        {changeText(months[0], now)}
      </Text>
      {/* On a narrow screen, start at today and scroll back. */}
      <Box style={{ overflowX: 'auto' }} tabIndex={0} role="group" aria-label="Month by month" ref={(box: HTMLDivElement | null) => { if (box) box.scrollLeft = box.scrollWidth }}>
        <div className={classes.chart}>
          <svg className={classes.line} viewBox={`0 0 ${months.length} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            <polygon points={`0.5,${HEIGHT} ${points} ${months.length - 0.5},${HEIGHT}`} />
            <polyline points={points} vectorEffect="non-scaling-stroke" />
          </svg>
          <ul className={classes.months} aria-label="Active employees by month">
            {months.map((m, i) => (
              <li key={m.on} className={classes.month}>
                <span className={classes.plot}>
                  <span className={classes.active} style={{ top: top(m.active) }}>
                    {count(m.active)}
                  </span>
                  <span className={classes.dot} style={{ top: top(m.active) }} aria-hidden="true" />
                </span>
                {i === months.length - 1 ? 'Now' : monthName(m.on)}
                {m.joined === null || m.left === null ? (
                  <Text size="xs" c="dimmed" component="span" display="block">
                    {parseDate(m.on).getFullYear()}
                  </Text>
                ) : (
                  <>
                    <span className={classes.joined}>+{count(m.joined)}</span>
                    <span className={classes.left}>−{count(m.left)}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      </Box>
      <Text size="sm" c="dimmed" mt="xs">
        At the end of each month.{' '}
        <Text span fw={700} c="grape.8">
          + joined
        </Text>
        ,{' '}
        <Text span fw={700} c="orange.9">
          − left
        </Text>
      </Text>
    </Paper>
  )
}

// "Up 1,205 (16%) since Dec 2025"
function changeText(first: ActiveMonth, now: ActiveMonth) {
  const since = `since ${monthName(first.on)} ${parseDate(first.on).getFullYear()}`
  const change = now.active - first.active
  if (change === 0) return `No change ${since}`
  const percent = first.active > 0 ? ` (${Math.round((Math.abs(change) / first.active) * 100)}%)` : ''
  return `${change > 0 ? 'Up' : 'Down'} ${count(Math.abs(change))}${percent} ${since}`
}
