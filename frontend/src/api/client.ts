export class ApiError extends Error {
  readonly status: number
  // What the server said was wrong, ready to show (e.g. a rule that failed).
  readonly messages: string[]

  constructor(status: number, message: string, messages: string[] = []) {
    super(message)
    this.status = status
    this.messages = messages
  }
}

export async function getJson<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  const url = query.size > 0 ? `${path}?${query}` : path
  const response = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!response.ok) throw new ApiError(response.status, `Request failed: ${response.status}`)
  return response.json() as Promise<T>
}

export async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { errors?: unknown; error?: unknown }
    const messages = Array.isArray(data.errors)
      ? data.errors.map(String)
      : typeof data.error === 'string'
        ? [data.error]
        : []
    throw new ApiError(response.status, messages[0] ?? `Request failed: ${response.status}`, messages)
  }
  return response.json() as Promise<T>
}
