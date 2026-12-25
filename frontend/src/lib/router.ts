import { useSyncExternalStore } from 'react'

// A few screens don't need a routing library: the page address is the
// single source of truth, as it already is for the list's filters.

export type Route =
  | { name: 'list' }
  | { name: 'employee'; id: number }
  | { name: 'raise_rules' }
  | { name: 'rounds' }
  | { name: 'overview' }
  | { name: 'pay_insights' }
  | { name: 'pay_changes' }
  | { name: 'round'; id: number }
  // A cycle's review page: before publishing, and its pay changes after.
  | { name: 'round_review'; id: number }
  | { name: 'not_found' }

export function matchRoute(pathname: string): Route {
  if (pathname === '/' || pathname === '') return { name: 'list' }
  const employee = /^\/employees\/(\d+)\/?$/.exec(pathname)
  if (employee) return { name: 'employee', id: Number(employee[1]) }
  // /raise-rules is the old address of the appraisal rules; it still works.
  if (/^\/(appraisal-rules|raise-rules)\/?$/.test(pathname)) return { name: 'raise_rules' }
  // /rounds is the old address of the appraisal cycles; it still works.
  if (/^\/(cycles|rounds)\/?$/.test(pathname)) return { name: 'rounds' }
  if (/^\/overview\/?$/.test(pathname)) return { name: 'overview' }
  if (/^\/pay-insights\/?$/.test(pathname)) return { name: 'pay_insights' }
  if (/^\/pay-changes\/?$/.test(pathname)) return { name: 'pay_changes' }
  const round = /^\/(cycles|rounds)\/(\d+)\/?$/.exec(pathname)
  if (round) return { name: 'round', id: Number(round[2]) }
  const review = /^\/cycles\/(\d+)\/review\/?$/.exec(pathname)
  if (review) return { name: 'round_review', id: Number(review[1]) }
  return { name: 'not_found' }
}

const NAVIGATED = 'app:navigated'

// Moves to another screen without reloading; the back button returns.
export function navigate(to: string, state: unknown = null) {
  window.history.pushState(state, '', to)
  window.scrollTo(0, 0)
  window.dispatchEvent(new Event(NAVIGATED))
}

function subscribe(onChange: () => void) {
  window.addEventListener('popstate', onChange)
  window.addEventListener(NAVIGATED, onChange)
  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener(NAVIGATED, onChange)
  }
}

export function useRoute(): Route {
  const pathname = useSyncExternalStore(subscribe, () => window.location.pathname)
  return matchRoute(pathname)
}
