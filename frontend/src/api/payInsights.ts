import { getJson, withParams } from './client'

// How one country pays the people working there today, in its own currency.
export type PayInsights = {
  country: { code: string; name: string; currency: string }
  // Pay is null when no one works there.
  totals: {
    people: number
    total: number | null
    // The median: half earn less, half more.
    median: number | null
    average: number | null
    lowest: number | null
    highest: number | null
  }
  // By department, then in promotion order.
  by_job: {
    department_id: number
    id: number
    title: string
    people: number
    median: number
    average: number
    lowest: number
    highest: number
  }[]
  // The most money first.
  by_department: { id: number; name: string; people: number; total: number; median: number }[]
  // By completed years at ACME.
  by_years: { years: string; people: number; median: number | null }[]
  // The yearly total on this day in each year, oldest first.
  growth: { on: string; people: number; total: number }[]
}

export const fetchPayInsights = (country: string) => getJson<PayInsights>('/api/pay_insights', { country })
export const payByJobDownload = (country: string) => withParams('/api/pay_insights/export', { country })
