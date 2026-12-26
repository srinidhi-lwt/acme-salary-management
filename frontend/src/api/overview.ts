import { getJson } from './client'

// Active employees at the end of each of the last 12 months, then today.
// The first month is only there to compare with: no joined or left.
export type ActiveMonth = { on: string; active: number; joined: number | null; left: number | null }

// One country's employees and pay today, in its own currency.
export type CountryPay = {
  code: string
  name: string
  currency: string
  employees: number
  average: number
  total: number
  // Given in variable_pay_year.
  variable_pay: number
  // Every RSU today's employees hold, by value.
  rsus_held: number
}

export type Overview = {
  // Oldest first.
  months: ActiveMonth[]
  // The most employees first.
  countries: CountryPay[]
  variable_pay_year: number
}

export const fetchOverview = () => getJson<Overview>('/api/overview')
export const PAY_BY_JOB_DOWNLOAD = '/api/overview/export'
