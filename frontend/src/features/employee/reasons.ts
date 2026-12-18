import type { SalaryReason } from '../../api/employeeDetails'

// How each kind of pay change looks, in the chart and the table alike.
// Shape as well as colour, so the reason never depends on colour alone.
export const REASONS: Record<SalaryReason, { label: string; color: string; shape: string }> = {
  joining: { label: 'Joining', color: '#9c36b5', shape: 'M3 8a5 5 0 1 0 10 0a5 5 0 1 0-10 0' },
  annual_raise: { label: 'Annual raise', color: '#9c36b5', shape: 'M3 8a5 5 0 1 0 10 0a5 5 0 1 0-10 0' },
  promotion: { label: 'Promotion', color: '#257de0', shape: 'M8 1L15 14H1Z' },
  adjustment: { label: 'Adjustment', color: '#f47230', shape: 'M8 0L16 8L8 16L0 8Z' },
  correction: { label: 'Correction', color: '#00b894', shape: 'M2 2H14V14H2Z' },
}
