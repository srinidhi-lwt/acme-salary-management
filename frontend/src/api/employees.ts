import { getJson } from './client'

export type Employee = {
  id: number
  code: string
  full_name: string
  email: string
  department: string
  job_title: string
  country_code: string
  country_name: string
  currency: string
  employment_type: 'full_time' | 'contractor'
  joined_on: string
  exited_on: string | null
  status: 'active' | 'exited'
}

export type Page<T> = {
  employees: T[]
  meta: { total: number; page: number; per_page: number }
}

export function fetchEmployees(params: { page: number; perPage: number }) {
  return getJson<Page<Employee>>('/api/employees', { page: params.page, per_page: params.perPage })
}
