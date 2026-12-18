import type { SalaryReason } from '../../api/employeeDetails'
import { REASONS } from './reasons'

export function ReasonMark({ reason, size = 12 }: { reason: SalaryReason; size?: number }) {
  const { color, shape } = REASONS[reason]
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d={shape} fill={color} />
    </svg>
  )
}
