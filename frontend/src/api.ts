export type User = { id: number; email: string }
export type Credentials = { email: string; password: string }
export type CourseData = {
  name: string
  subject: string
  level: 'school' | 'university'
  language: 'english' | 'french'
}
export type Course = CourseData & { id: number }
export type CourseDocument = { id: number; file_name: string; page_count: number }

/** The backend has the same limit. Checking here saves the user a useless upload. */
export const MAX_PDF_MB = 50

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function toApiError(status: number, detail: unknown) {
  let message = 'Something went wrong. Please try again.'
  if (typeof detail === 'string') message = detail
  else if (status === 422) message = 'Please check what you typed.'
  return new ApiError(status, message)
}

async function request<T>(
  path: string,
  body?: object,
  method = body ? 'POST' : 'GET',
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    const detail = (await response.json().catch(() => null))?.detail
    throw toApiError(response.status, detail)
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

export const getCourses = () => request<Course[]>('/courses')
export const getCourse = (id: number) => request<Course>(`/courses/${id}`)
export const createCourse = (data: CourseData) => request<Course>('/courses', data)
export const editCourse = (id: number, data: CourseData) =>
  request<Course>(`/courses/${id}`, data, 'PUT')
export const deleteCourse = (id: number) => request<void>(`/courses/${id}`, undefined, 'DELETE')

export const getDocuments = (courseId: number) =>
  request<CourseDocument[]>(`/courses/${courseId}/documents`)
export const deleteDocument = (id: number) =>
  request<void>(`/documents/${id}`, undefined, 'DELETE')
export const documentUrl = (id: number) => `/api/documents/${id}/file`

/** Upload one PDF. Uses XMLHttpRequest because fetch can't report upload progress. */
export function uploadDocument(
  courseId: number,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const upload = new XMLHttpRequest()
    upload.open('POST', `/api/courses/${courseId}/documents`)
    upload.responseType = 'json'
    upload.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    upload.onload = () => {
      if (upload.status === 201) resolve()
      else reject(toApiError(upload.status, upload.response?.detail))
    }
    upload.onerror = () => reject(new Error('The upload was interrupted. Please try again.'))
    const form = new FormData()
    form.append('file', file)
    upload.send(form)
  })
}
