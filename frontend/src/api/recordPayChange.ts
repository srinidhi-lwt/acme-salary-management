import type { ChangeReason } from './employeeDetails'
import type { Employee } from './employees'
import { postJson } from './client'

export type PayChange = {
  reason: ChangeReason
  // The 1st of a month, YYYY-MM-01.
  added_on: string
  annual_salary: number
  job_title_id: number
  note: string
}

// Adds one new line to the person's pay history.
export function recordPayChange(employeeId: number, change: PayChange) {
  return postJson<{ employee: Employee }>(`/api/employees/${employeeId}/salary_changes`, change)
}
