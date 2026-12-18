import type { Employee } from './employees'
import { getJson } from './client'

export type SalaryReason = 'joining' | 'annual_raise' | 'promotion' | 'adjustment' | 'correction'

export type SalaryLine = {
  id: number
  added_on: string
  // Set once a later line replaced this one.
  edited_on: string | null
  is_current: boolean
  reason: SalaryReason
  note: string | null
  annual_salary: number
  currency: string
  job_title: string
  department: string
  // The audit trail: who added this line, and who replaced it (null while current).
  recorded_by: string
  edited_by: string | null
}

// Set once HR has recorded that the person is leaving.
export type ExitDetails = {
  last_working_day: string
  recorded_by: string
  recorded_on: string
  note: string | null
}

export type EmployeeDetails = {
  employee: Employee
  exit: ExitDetails | null
  // Oldest first, exactly as recorded.
  salary_history: SalaryLine[]
}

export function fetchEmployeeDetails(id: number) {
  return getJson<EmployeeDetails>(`/api/employees/${id}`)
}
