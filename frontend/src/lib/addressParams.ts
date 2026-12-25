// A page's filters live in its address, so a reload, a shared link and the
// back button keep them. Changing one replaces the address in place.
export const readParam = (key: string) => new URLSearchParams(window.location.search).get(key) ?? ''

export function writeParams(params: Record<string, string>) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== ''))
  window.history.replaceState(window.history.state, '', window.location.pathname + (query.size > 0 ? `?${query}` : ''))
}
