import { getJson, withParams } from './client'
import type { SalaryReason } from './employeeDetails'

export type PayChangeReason = Exclude<SalaryReason, 'joining'>

export type PayChangeRow = {
  id: number
  employee_id: number
  code: string
  full_name: string
  country: string
  department: string
  reason: PayChangeReason
  added_on: string
  // Dated after today.
  upcoming: boolean
  title_before: string
  job_title: string
  currency: string
  salary_before: number
  salary_after: number
  percent: number
  review_cycle: string | null
  recorded_by: string
  note: string | null
}

// Empty text: not filtered. since: YYYY-MM-DD.
export type PayChangeFilters = { reason: string; country: string; department: string; since: string }

export const fetchPayChanges = (filters: PayChangeFilters, page: number) =>
  getJson<{ changes: PayChangeRow[]; meta: { total: number; page: number; per_page: number } }>('/api/pay_changes', { ...filters, page })

export const payChangesDownload = (filters: PayChangeFilters) => withParams('/api/pay_changes/export', filters)
