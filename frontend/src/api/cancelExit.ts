import type { Employee } from './employees'
import { postJson } from './client'

// Cancels the current exit while the person is on notice. Adds a
// "cancelled" event; the cancelled exit stays in the history.
export function cancelExit(employeeId: number, note: string) {
  return postJson<{ employee: Employee }>(`/api/employees/${employeeId}/exit/cancellation`, { note })
}
