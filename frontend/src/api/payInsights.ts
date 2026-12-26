import { getJson } from './client'

// How one country pays the employees working there today, in its own currency.
export type PayInsights = {
  country: { code: string; name: string; currency: string }
  // Pay is null when no one works there.
  totals: { employees: number; lowest: number | null; highest: number | null }
  // By department, then in promotion order.
  by_job: { department_id: number; id: number; title: string; employees: number; average: number; lowest: number; highest: number }[]
  // The one that costs the most first.
  by_department: { id: number; name: string; employees: number; average: number; total: number }[]
  // By completed years at ACME.
  by_years: { years: string; employees: number; average: number | null }[]
}

export const fetchPayInsights = (country: string) => getJson<PayInsights>('/api/pay_insights', { country })
