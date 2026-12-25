import type { Employee } from './employees'
import { getJson } from './client'

export type SalaryReason = 'joining' | 'annual_raise' | 'promotion' | 'adjustment' | 'correction'

export type SalaryLine = {
  id: number
  added_on: string
  // Today's pay: the latest line dated on or before today. Lines are only
  // ever added, so a line counts as replaced on the next line's date.
  is_current: boolean
  // Dated after today: it becomes today's pay on its date.
  upcoming: boolean
  // The day HR added it, which can be before or after it applies.
  recorded_on: string
  reason: SalaryReason
  note: string | null
  annual_salary: number
  currency: string
  job_title: string
  department: string
  // The audit trail: who added this line.
  recorded_by: string
  // The review cycle whose raise round added it, e.g. "FY 2025–26".
  review_cycle: string | null
  // One-time cash, in the line's currency: on a joining or appraisal cycle
  // line; null when none. Never part of annual_salary.
  variable_pay_amount: number | null
  // The RSU grant's value, in the line's currency: on an appraisal cycle
  // line only; null when none. Never part of annual_salary.
  rsu_amount: number | null
}

// The person's rating in one review cycle, from Performance management.
export type PerformanceReview = {
  review_cycle: string
  score: number
  out_of: number
  label: string
  promoted: boolean
  rated_on: string
}

export type ChangeReason = 'annual_raise' | 'promotion' | 'correction'

// What the Record pay change form can offer this person, from the server.
export type PayChangeOptions = {
  // Only a correction once a last working day is known, or while a change is upcoming.
  reasons: ChangeReason[]
  // The 1st of each month a change can apply from, newest first: 2 months
  // back to 3 ahead, or only an upcoming change's month, to correct it.
  months: string[]
  max_change_percent: number
  // The most a raise or promotion can be from each month: raises in the 12
  // months before it use up part of the limit.
  highest_by_month: Record<string, number>
  // The line a change follows: the latest one, which may be upcoming.
  base: { annual_salary: number; added_on: string; job_title: string; upcoming: boolean }
  current_job_title_id: number
  // Higher titles in the same department.
  promotion_titles: { id: number; title: string }[]
  // Every title in the department, to fix a wrong one.
  correction_titles: { id: number; title: string }[]
}

export type EmployeeDetails = {
  employee: Employee
  // Null when the person has no pay recorded yet.
  pay_change: PayChangeOptions | null
  // Oldest first, exactly as recorded.
  salary_history: SalaryLine[]
  // Newest first; none for contractors.
  performance_reviews: PerformanceReview[]
}

export function fetchEmployeeDetails(id: number) {
  return getJson<EmployeeDetails>(`/api/employees/${id}`)
}
