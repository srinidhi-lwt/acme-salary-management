import { getJson } from './client'

// Who the app acts as, until sign-in exists: the person named on what they record.
export type Me = { name: string; role: string }

export const fetchMe = () => getJson<Me>('/api/me')
