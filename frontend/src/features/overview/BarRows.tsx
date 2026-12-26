import { Text } from '@mantine/core'

import classes from './BarRows.module.css'

export type BarRow = { key: string | number; name: string; employees: number; value: number; text: string }

// Names, bars and amounts in line, longest bar = the biggest value.
export function BarRows({ label, rows }: { label: string; rows: BarRow[] }) {
  const most = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ul className={classes.rows} aria-label={label}>
      {rows.map((row) => (
        <li key={row.key} className={classes.row}>
          <Text size="sm" fw={600} component="span">
            {row.name}{' '}
            <Text span size="xs" c="dimmed" fw={400} style={{ whiteSpace: 'nowrap' }}>
              {row.employees.toLocaleString('en-IN')} {row.employees === 1 ? 'employee' : 'employees'}
            </Text>
          </Text>
          <span className={classes.track} aria-hidden="true">
            <span className={classes.bar} style={{ width: `${(row.value / most) * 100}%` }} />
          </span>
          <Text size="sm" fw={700} ta="right" component="span">
            {row.text}
          </Text>
        </li>
      ))}
    </ul>
  )
}
