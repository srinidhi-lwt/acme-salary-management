import type { Employee } from './employees'
import { getJson } from './client'

export type SalaryReason = 'joining' | 'annual_raise' | 'promotion' | 'adjustment' | 'correction'

export type SalaryLine = {
  id: number
  added_on: string
  // The person's latest line: today's pay. Lines are only ever added, so a
  // line counts as replaced on the next line's date, by its recorder.
  is_current: boolean
  reason: SalaryReason
  note: string | null
  annual_salary: number
  currency: string
  job_title: string
  department: string
  // The audit trail: who added this line.
  recorded_by: string
}

// The person's current exit: recorded and not cancelled.
export type ExitDetails = {
  last_working_day: string
  let_go: boolean
  recorded_by: string
  recorded_on: string
  note: string | null
}

// One row of the exit history, which is only ever added to: an exit that
// was recorded, or the cancellation of one (pointing to it).
export type ExitEvent = {
  id: number
  kind: 'recorded' | 'cancelled'
  last_working_day: string | null
  let_go: boolean
  cancels_id: number | null
  note: string | null
  recorded_by: string
  recorded_on: string
}

export type ChangeReason = 'annual_raise' | 'promotion' | 'correction'

// What the Record pay change form can offer this person, from the server.
export type PayChangeOptions = {
  // Only a correction once an exit is recorded.
  reasons: ChangeReason[]
  // The 1st of each month a change can apply from, newest first.
  months: string[]
  max_change_percent: number
  current_job_title_id: number
  // Higher titles in the same department.
  promotion_titles: { id: number; title: string }[]
  // Every title in the department, to fix a wrong one.
  correction_titles: { id: number; title: string }[]
}

export type EmployeeDetails = {
  employee: Employee
  exit: ExitDetails | null
  // Oldest first.
  exit_history: ExitEvent[]
  // Null when the person has no pay recorded yet.
  pay_change: PayChangeOptions | null
  // Oldest first, exactly as recorded.
  salary_history: SalaryLine[]
}

export function fetchEmployeeDetails(id: number) {
  return getJson<EmployeeDetails>(`/api/employees/${id}`)
}
