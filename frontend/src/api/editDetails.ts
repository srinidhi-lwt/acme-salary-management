import type { Employee } from './employees'
import { patchJson } from './client'

// Changes the full name and email: the only details edited directly.
export function editDetails(employeeId: number, details: { full_name: string; email: string }) {
  return patchJson<{ employee: Employee }>(`/api/employees/${employeeId}`, details)
}
