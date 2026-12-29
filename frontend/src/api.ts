export type User = { id: number; email: string }
export type Credentials = { email: string; password: string }

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    const detail = (await response.json().catch(() => null))?.detail
    let message = 'Something went wrong. Please try again.'
    if (typeof detail === 'string') message = detail
    else if (response.status === 422) message = 'Please check what you typed.'
    throw new ApiError(response.status, message)
  }
  return response.status === 204 ? (undefined as T) : response.json()
}

/** The logged-in user, or null when nobody is logged in. */
export async function getMe(): Promise<User | null> {
  try {
    return await request<User>('/auth/me')
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export const signup = (data: Credentials) => request<User>('/auth/signup', data)
export const login = (data: Credentials) => request<User>('/auth/login', data)
export const logout = () => request<void>('/auth/logout', {})
export const deleteAccount = (password: string) =>
  request<void>('/auth/delete-account', { password })
