import type { ListQuery } from '../features/employees/listQuery'
import { toApiParams } from '../features/employees/listQuery'
import { getJson } from './client'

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
  status: 'active' | 'exited'
  // From the salary history line marked current.
  job_title: string | null
  department: string | null
  annual_salary: number | null
  currency: string | null
}

export type Page<T> = {
  employees: T[]
  meta: { total: number; page: number; per_page: number }
}

export function fetchEmployees(query: ListQuery) {
  return getJson<Page<Employee>>('/api/employees', toApiParams(query))
}
