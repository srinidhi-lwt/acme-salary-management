import type { EmployeeDetails, SalaryLine, SalaryReason } from '../api/employeeDetails'

// Ben Harris (ACM-05936) from the 10,000-person seed: a promotion, a
// retention adjustment, and a typo (an extra zero) corrected two days later.
const RECORDERS = ['Meera Iyer', 'Daniel Brooks', 'Sara Lim']
// Variable pay on his joining line and cycle lines; RSUs on the latest.
const VARIABLE_PAY: Record<number, number> = { 1: 100_000, 10: 170_000, 11: 140_000, 12: 150_000, 13: 170_000, 14: 180_000 }
const RSUS: Record<number, number> = { 14: 90_000 }

const line = (
  id: number,
  added_on: string,
  reason: SalaryReason,
  job_title: string,
  annual_salary: number,
  note: string | null = null,
): SalaryLine => ({
  id, added_on, is_current: id === 14, upcoming: false, recorded_on: added_on, reason, note, annual_salary,
  currency: 'INR', job_title, department: 'Operations',
  recorded_by: RECORDERS[id % 3],
  review_cycle: added_on.endsWith('-04-01') ? `FY ${Number(added_on.slice(0, 4)) - 1}–${added_on.slice(2, 4)}` : null,
  variable_pay_amount: VARIABLE_PAY[id] ?? null,
  rsu_amount: RSUS[id] ?? null,
})

export const ben: EmployeeDetails = {
  employee: {
    id: 5936, code: 'ACM-05936', full_name: 'Ben Harris', email: 'ben.harris@acme.example',
    country_code: 'IN', country_name: 'India', employment_type: 'full_time', joined_on: '2015-06-18',
    exited_on: null, status: 'active', job_title: 'Operations Head', department: 'Operations',
    annual_salary: 2_550_000, currency: 'INR', upcoming_salary: null,
  },
  pay_change: {
    reasons: ['annual_raise', 'promotion', 'correction'],
    months: ['2027-03-01', '2027-02-01', '2027-01-01', '2026-12-01', '2026-11-01', '2026-10-01'],
    max_change_percent: 30,
    highest_by_month: Object.fromEntries(
      ['2027-03-01', '2027-02-01', '2027-01-01', '2026-12-01', '2026-11-01', '2026-10-01'].map((month) => [month, 3_315_000]),
    ),
    base: { annual_salary: 2_550_000, added_on: '2026-04-01', job_title: 'Operations Head', upcoming: false },
    current_job_title_id: 3,
    promotion_titles: [],
    correction_titles: [
      { id: 1, title: 'Operations Associate' },
      { id: 2, title: 'Operations Manager' },
      { id: 3, title: 'Operations Head' },
    ],
  },
  salary_history: [
    line(1, '2015-06-18', 'joining', 'Operations Manager', 850_000),
    line(2, '2016-04-01', 'annual_raise', 'Operations Manager', 880_000),
    line(3, '2017-04-01', 'annual_raise', 'Operations Manager', 9_300_000),
    line(4, '2017-04-03', 'correction', 'Operations Manager', 930_000, 'Fixes the 1 Apr 2017 raise: an extra zero was typed'),
    line(5, '2018-04-01', 'annual_raise', 'Operations Manager', 970_000),
    line(6, '2019-04-01', 'annual_raise', 'Operations Manager', 1_060_000),
    line(7, '2020-04-01', 'annual_raise', 'Operations Manager', 1_100_000),
    line(8, '2020-10-01', 'adjustment', 'Operations Manager', 1_260_000, 'Retention: critical to a key project'),
    line(9, '2021-04-01', 'annual_raise', 'Operations Manager', 1_390_000),
    line(10, '2022-04-01', 'promotion', 'Operations Head', 1_730_000),
    line(11, '2023-04-01', 'annual_raise', 'Operations Head', 1_910_000),
    line(12, '2024-04-01', 'annual_raise', 'Operations Head', 2_080_000),
    line(13, '2025-04-01', 'annual_raise', 'Operations Head', 2_300_000),
    line(14, '2026-04-01', 'annual_raise', 'Operations Head', 2_550_000),
  ],
  performance_reviews: [
    { review_cycle: 'FY 2026–27', score: 9, out_of: 10, label: 'Beyond expectations', promoted: false, rated_on: '2026-12-23' },
    { review_cycle: 'FY 2025–26', score: 8, out_of: 10, label: 'Met all expectations', promoted: false, rated_on: '2026-03-15' },
    { review_cycle: 'FY 2021–22', score: 9, out_of: 10, label: 'Beyond expectations', promoted: true, rated_on: '2022-03-15' },
  ],
}
