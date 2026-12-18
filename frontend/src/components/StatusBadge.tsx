import { Badge } from '@mantine/core'

import type { Employee } from '../api/employees'
import { formatDate } from '../lib/format'

// On notice: the exit is recorded and the last working day is still ahead.
// Left: that day has passed. Active people get a tag only where asked.
export function StatusBadge({
  employee,
  size = 'md',
  showActive = false,
}: {
  employee: Pick<Employee, 'status' | 'exited_on'>
  size?: 'sm' | 'md'
  showActive?: boolean
}) {
  const style = { flexShrink: 0 }
  if (employee.status === 'on_notice' && employee.exited_on) {
    return (
      <Badge variant="light" color="orange" c="orange.9" size={size} tt="none" style={style}>
        On notice · last day {formatDate(employee.exited_on)}
      </Badge>
    )
  }
  if (employee.status === 'exited' && employee.exited_on) {
    return (
      <Badge variant="light" color="red" c="red.8" size={size} tt="none" style={style}>
        Left {formatDate(employee.exited_on)}
      </Badge>
    )
  }
  if (!showActive) return null
  return (
    <Badge variant="light" color="green" c="green.9" size={size} tt="none" style={style}>
      Active
    </Badge>
  )
}
