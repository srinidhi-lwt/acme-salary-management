import { notifications } from '@mantine/notifications'

import type { Employee } from '../../api/employees'
import { formatDate } from '../../lib/format'

// The green confirmation shown once an exit is saved, worded from what
// the server sent back, so it says what really happened.
export function showExitRecorded(employee: Employee) {
  const lastDay = employee.exited_on ? formatDate(employee.exited_on) : ''
  notifications.show({
    color: 'green',
    title: 'Exit recorded',
    message:
      employee.status === 'on_notice'
        ? `${employee.full_name} is On notice until their last working day, ${lastDay}.`
        : `${employee.full_name} is now listed as Left (last working day ${lastDay}).`,
  })
}

export function showExitCancelled(employee: Employee) {
  notifications.show({
    color: 'green',
    title: 'Exit cancelled',
    message: `${employee.full_name} is Active again. The cancelled exit stays in the exit history.`,
  })
}
