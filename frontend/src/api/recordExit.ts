import type { Employee } from './employees'
import { postJson } from './client'

export type ExitRequest = {
  last_working_day: string
  // Let go, or contract ended: the last working day may be up to 10 days back.
  immediate: boolean
  note: string
}

export function recordExit(employeeId: number, request: ExitRequest) {
  return postJson<{ employee: Employee }>(`/api/employees/${employeeId}/exit`, request)
}
