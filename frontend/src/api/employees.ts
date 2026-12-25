import type { SalaryReason } from './employeeDetails'
import type { ListQuery } from '../features/employees/listQuery'
import { toApiParams, toFilterParams } from '../features/employees/listQuery'
import { getJson, withParams } from './client'

export type Employee = {
  id: number
  code: string
  full_name: string
  email: string
  country_code: string
  country_name: string
  employment_type: 'full_time' | 'contractor'
  joined_on: string
  exited_on: string | null
  // On notice: exit recorded, last working day still ahead.
  status: 'active' | 'on_notice' | 'exited'
  // From today's salary history line: the latest dated on or before today.
  job_title: string | null
  department: string | null
  annual_salary: number | null
  currency: string | null
  // Pay recorded ahead of its date; today's pay stays as it is until then.
  upcoming_salary: { annual_salary: number; added_on: string; reason: SalaryReason } | null
}

export type Page<T> = {
  employees: T[]
  meta: { total: number; page: number; per_page: number }
}

export function fetchEmployees(query: ListQuery) {
  return getJson<Page<Employee>>('/api/employees', toApiParams(query))
}

// Everyone the list's filters find, as a file for Excel.
export const peopleDownload = (query: ListQuery) => withParams('/api/employees/export', toApiParams(query))

// Figures for everyone the list's filters find.
export type PeopleStats = {
  people: number
  on_notice: number
  by_employment_type: Partial<Record<'full_time' | 'contractor', number>>
  joined_last_year: number
  // Ignores the status filter: left people would be hidden by "Active".
  left_last_year: number
  // Each country's pay in its own currency, most people first.
  by_country: {
    code: string
    name: string
    currency: string
    people: number
    total_salary: number
    median_salary: number
    average_salary: number
    lowest_salary: number
    highest_salary: number
  }[]
  by_department: { id: number; name: string; people: number }[]
}

export function fetchPeopleStats(query: ListQuery) {
  return getJson<PeopleStats>('/api/employees/stats', toFilterParams(query))
}
