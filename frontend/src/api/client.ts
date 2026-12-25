export class ApiError extends Error {
  readonly status: number
  // What the server said was wrong, ready to show (e.g. a rule that failed).
  readonly messages: string[]
  // The same problems by field (e.g. email), to show under each box.
  readonly fieldErrors: Record<string, string[]>

  constructor(status: number, message: string, messages: string[] = [], fieldErrors: Record<string, string[]> = {}) {
    super(message)
    this.status = status
    this.messages = messages
    this.fieldErrors = fieldErrors
  }
}

type Params = Record<string, string | number | undefined>

// The address with the values that are set.
export function withParams(path: string, params: Params): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  return query.size > 0 ? `${path}?${query}` : path
}

export async function getJson<T>(path: string, params: Params = {}): Promise<T> {
  const response = await fetch(withParams(path, params), { headers: { Accept: 'application/json' } })
  if (!response.ok) throw new ApiError(response.status, `Request failed: ${response.status}`)
  return response.json() as Promise<T>
}

export function postJson<T>(path: string, body: unknown): Promise<T> {
  return sendJson<T>('POST', path, body)
}

async function sendJson<T>(method: 'POST', path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { errors?: unknown; error?: unknown; field_errors?: unknown }
    const messages = Array.isArray(data.errors)
      ? data.errors.map(String)
      : typeof data.error === 'string'
        ? [data.error]
        : []
    const fieldErrors =
      data.field_errors && typeof data.field_errors === 'object' ? (data.field_errors as Record<string, string[]>) : {}
    throw new ApiError(response.status, messages[0] ?? `Request failed: ${response.status}`, messages, fieldErrors)
  }
  return response.json() as Promise<T>
}
