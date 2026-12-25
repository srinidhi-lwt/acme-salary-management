import { Text } from '@mantine/core'

import classes from './BarRows.module.css'

export type BarRow = { key: string | number; name: string; people: number; value: number; text: string; extra?: string }

// Names, bars and amounts in line, longest bar = the biggest value.
export function BarRows({ label, rows }: { label: string; rows: BarRow[] }) {
  const most = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ul className={classes.rows} aria-label={label}>
      {rows.map((row) => (
        <li key={row.key} className={classes.row}>
          <Text size="sm" fw={600} component="span">
            {row.name}{' '}
            <Text span size="xs" c="dimmed" fw={400}>
              {row.people.toLocaleString('en-IN')} {row.people === 1 ? 'person' : 'people'}
            </Text>
          </Text>
          <span className={classes.track} aria-hidden="true">
            <span className={classes.bar} style={{ width: `${(row.value / most) * 100}%` }} />
          </span>
          <Text size="sm" fw={700} ta="right" component="span">
            {row.text}
            {row.extra && (
              <Text size="xs" c="dimmed" fw={400} component="span" display="block">
                {row.extra}
              </Text>
            )}
          </Text>
        </li>
      ))}
    </ul>
  )
}
