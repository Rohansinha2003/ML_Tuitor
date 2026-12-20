type ApiEnvelope<T> = { data: T } | { error: string; details?: { path: string; message: string }[] }
type TokenSource = (options?: { skipCache?: boolean }) => Promise<string | null>

const apiBase = import.meta.env.VITE_API_BASE_URL ?? '/api'
let tokenSource: TokenSource | null = null

export class ApiError extends Error {
  status: number
  details?: { path: string; message: string }[]
  constructor(status: number, message: string, details?: { path: string; message: string }[]) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

/** Set by AuthProvider: returns the signed-in learner's Clerk session token, or null for guests. */
export const setTokenSource = (source: TokenSource | null) => { tokenSource = source }

async function sessionToken(skipCache: boolean) {
  if (!tokenSource) return null
  try {
    return await tokenSource(skipCache ? { skipCache: true } : undefined)
  } catch {
    return null // Offline, or Clerk failed to load: the request goes out unauthenticated and the API answers 401.
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  let payload: ApiEnvelope<T>
  try {
    payload = await response.json() as ApiEnvelope<T>
  } catch {
    throw new ApiError(response.status, 'The server returned an unreadable response')
  }
  if (!response.ok) {
    if ('error' in payload) throw new ApiError(response.status, payload.error, payload.details)
    throw new ApiError(response.status, 'The request could not be completed')
  }
  return 'data' in payload ? payload.data : payload as T
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const token = await sessionToken(retried)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  let response: Response
  try {
    response = await fetch(`${apiBase}${path}`, { ...init, headers })
  } catch {
    throw new ApiError(0, 'The learning service is unavailable. Your guest progress remains on this device.')
  }
  // Session tokens live for about a minute; one that expired in flight is retried once with a fresh token.
  if (response.status === 401 && token && !retried) return apiRequest<T>(path, init, true)
  return parseResponse<T>(response)
}
