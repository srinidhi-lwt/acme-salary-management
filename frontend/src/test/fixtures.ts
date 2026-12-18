import type { EmployeeDetails, SalaryLine, SalaryReason } from '../api/employeeDetails'

// Ben Harris (ACM-05936) from the 10,000-person seed: a promotion, a
// retention adjustment, and a typo (an extra zero) corrected two days later.
const RECORDERS = ['Meera Iyer', 'Daniel Brooks', 'Sara Lim']

const line = (
  id: number,
  added_on: string,
  edited_on: string | null,
  reason: SalaryReason,
  job_title: string,
  annual_salary: number,
  note: string | null = null,
): SalaryLine => ({
  id, added_on, edited_on, is_current: edited_on === null, reason, note, annual_salary,
  currency: 'INR', job_title, department: 'Operations',
  // Taking turns, so each line's editor is the next line's recorder.
  recorded_by: RECORDERS[id % 3],
  edited_by: edited_on === null ? null : RECORDERS[(id + 1) % 3],
})

export const ben: EmployeeDetails = {
  employee: {
    id: 5936, code: 'ACM-05936', full_name: 'Ben Harris', email: 'ben.harris@acme.example',
    country_code: 'IN', country_name: 'India', employment_type: 'full_time', joined_on: '2015-06-18',
    exited_on: null, status: 'active', job_title: 'Operations Head', department: 'Operations',
    annual_salary: 2_550_000, currency: 'INR',
  },
  exit: null,
  exit_history: [],
  salary_history: [
    line(1, '2015-06-18', '2016-04-01', 'joining', 'Operations Manager', 850_000),
    line(2, '2016-04-01', '2017-04-01', 'annual_raise', 'Operations Manager', 880_000),
    line(3, '2017-04-01', '2017-04-03', 'annual_raise', 'Operations Manager', 9_300_000),
    line(4, '2017-04-03', '2018-04-01', 'correction', 'Operations Manager', 930_000, 'Fixes the 1 Apr 2017 raise: an extra zero was typed'),
    line(5, '2018-04-01', '2019-04-01', 'annual_raise', 'Operations Manager', 970_000),
    line(6, '2019-04-01', '2020-04-01', 'annual_raise', 'Operations Manager', 1_060_000),
    line(7, '2020-04-01', '2020-10-01', 'annual_raise', 'Operations Manager', 1_100_000),
    line(8, '2020-10-01', '2021-04-01', 'adjustment', 'Operations Manager', 1_260_000, 'Retention: critical to a key project'),
    line(9, '2021-04-01', '2022-04-01', 'annual_raise', 'Operations Manager', 1_390_000),
    line(10, '2022-04-01', '2023-04-01', 'promotion', 'Operations Head', 1_730_000),
    line(11, '2023-04-01', '2024-04-01', 'annual_raise', 'Operations Head', 1_910_000),
    line(12, '2024-04-01', '2025-04-01', 'annual_raise', 'Operations Head', 2_080_000),
    line(13, '2025-04-01', '2026-04-01', 'annual_raise', 'Operations Head', 2_300_000),
    line(14, '2026-04-01', null, 'annual_raise', 'Operations Head', 2_550_000),
  ],
}
