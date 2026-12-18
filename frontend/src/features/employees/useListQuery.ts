import { useCallback, useEffect, useState } from 'react'

import type { ListQuery } from './listQuery'
import { applyChange, fromSearchParams, toSearchParams } from './listQuery'

function readAddress(): ListQuery {
  return fromSearchParams(new URLSearchParams(window.location.search))
}

// The list's filters, read from and written to the page address.
// Each change adds a history entry so the back button undoes it;
// pass replace for changes that happen while typing.
export function useListQuery() {
  const [query, setQuery] = useState(readAddress)

  useEffect(() => {
    const onBack = () => setQuery(readAddress())
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])

  const update = useCallback(
    (change: Partial<ListQuery>, options: { replace?: boolean } = {}) => {
      const next = applyChange(query, change)
      const search = toSearchParams(next).toString()
      const url = `${window.location.pathname}${search ? `?${search}` : ''}`
      if (url !== `${window.location.pathname}${window.location.search}`) {
        if (options.replace) window.history.replaceState(null, '', url)
        else window.history.pushState(null, '', url)
      }
      setQuery(next)
    },
    [query],
  )

  return [query, update] as const
}
