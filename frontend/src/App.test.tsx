import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'

import App from './App'

const user = { id: 1, email: 'sara@example.com' }
const course = { id: 7, name: 'Cells', subject: 'Biology', level: 'school', language: 'english' }
const pdf = { id: 3, file_name: 'chapter 1.pdf', page_count: 12 }

type Answers = Record<string, [status: number, body?: object]>

/**
 * Open the app with a fake backend that gives one answer per address.
 * Write 'DELETE /api/...' to answer one method differently.
 */
function openApp(path: string, changes: Answers) {
  const answers: Answers = { '/api/courses': [200, []], ...changes }
  const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    const [status, body] = answers[`${options?.method} ${url}`] ?? answers[url]
    return new Response(body ? JSON.stringify(body) : null, { status })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

/** The backend answers for one course with one PDF. */
const coursePage: Answers = {
  '/api/auth/me': [200, user],
  '/api/courses/7': [200, course],
  '/api/courses/7/documents': [200, [pdf]],
}

const loggedOut: [number, object] = [401, { detail: 'Please log in.' }]

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('a visitor is sent to the login page and can log in', async () => {
  const fetchMock = openApp('/', { '/api/auth/me': loggedOut, '/api/auth/login': [200, user] })
  await screen.findByRole('heading', { name: 'Log in' })

  type(/email/i, user.email)
  type(/password/i, 'correct horse battery')
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

  await screen.findByText(user.email)
  const [, options] = fetchMock.mock.calls.find(([url]) => url === '/api/auth/login')!
  expect(options?.method).toBe('POST')
  expect(JSON.parse(options?.body as string)).toEqual({
    email: user.email,
    password: 'correct horse battery',
  })
})

test('a wrong password shows the message from the backend', async () => {
  openApp('/login', {
    '/api/auth/me': loggedOut,
    '/api/auth/login': [401, { detail: 'Wrong email or password.' }],
  })
  await screen.findByRole('heading', { name: 'Log in' })

  type(/email/i, user.email)
  type(/password/i, 'wrong')
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

  expect((await screen.findByRole('alert')).textContent).toBe('Wrong email or password.')
})

test('a visitor can sign up', async () => {
  openApp('/signup', { '/api/auth/me': loggedOut, '/api/auth/signup': [201, user] })
  await screen.findByRole('heading', { name: 'Sign up' })

  type(/email/i, user.email)
  type(/password/i, 'correct horse battery')
  fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

  await screen.findByText(user.email)
})

test('a user can log out', async () => {
  openApp('/', { '/api/auth/me': [200, user], '/api/auth/logout': [204] })

  fireEvent.click(await screen.findByRole('button', { name: 'Log out' }))

  await screen.findByRole('heading', { name: 'Log in' })
})

test('a user can delete their account', async () => {
  openApp('/', { '/api/auth/me': [200, user], '/api/auth/delete-account': [204] })
  await screen.findByText(user.email)

  type(/type your password/i, 'correct horse battery')
  fireEvent.click(screen.getByText('Delete account forever'))

  await screen.findByRole('heading', { name: 'Log in' })
})

test('a clear message appears when the backend is down', async () => {
  openApp('/', { '/api/auth/me': [502] })

  expect((await screen.findByRole('alert')).textContent).toContain("can't reach the server")
})

test('the home page lists the courses', async () => {
  openApp('/', { '/api/auth/me': [200, user], '/api/courses': [200, [course]] })

  const link = await screen.findByRole('link', { name: 'Cells' })

  expect(link.getAttribute('href')).toBe('/courses/7')
  screen.getByText('Biology · School · English')
})

test('a user can create a course and lands on its page', async () => {
  const fetchMock = openApp('/', { ...coursePage, 'POST /api/courses': [201, course] })
  await screen.findByText(/no courses yet/i)

  type(/course name/i, 'Cells')
  type(/subject/i, 'Biology')
  fireEvent.click(screen.getByRole('button', { name: 'Create course' }))

  await screen.findByRole('heading', { name: 'Cells' })
  const [, options] = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')!
  const { id: _id, ...details } = course
  expect(JSON.parse(options?.body as string)).toEqual(details)
})

test('a user can edit a course', async () => {
  openApp('/courses/7', { ...coursePage, 'PUT /api/courses/7': [200, { ...course, name: 'DNA' }] })
  fireEvent.click(await screen.findByRole('button', { name: 'Edit course' }))

  type(/course name/i, 'DNA')
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

  await screen.findByRole('heading', { name: 'DNA' })
})

test('the course page lists its PDFs', async () => {
  openApp('/courses/7', coursePage)

  const link = await screen.findByRole('link', { name: 'chapter 1.pdf' })

  expect(link.getAttribute('href')).toBe('/api/documents/3/file')
  screen.getByText('12 pages')
})

test("a course that isn't yours shows a clear message", async () => {
  openApp('/courses/8', {
    '/api/auth/me': [200, user],
    '/api/courses/8': [404, { detail: 'Course not found.' }],
  })

  expect((await screen.findByRole('alert')).textContent).toBe('Course not found.')
})

test.each([
  ['Delete course', '/api/courses/7', /all its PDFs/],
  ['Delete chapter 1.pdf', '/api/documents/3', /chapter 1\.pdf/],
])('"%s" asks first', async (button, address, warning) => {
  const confirm = vi.fn(() => false)
  vi.stubGlobal('confirm', confirm)
  const fetchMock = openApp('/courses/7', { ...coursePage, [`DELETE ${address}`]: [204] })
  const deletions = () => fetchMock.mock.calls.filter(([, options]) => options?.method === 'DELETE')

  fireEvent.click(await screen.findByRole('button', { name: button }))
  expect(confirm).toHaveBeenCalledWith(expect.stringMatching(warning))
  expect(deletions()).toHaveLength(0)

  confirm.mockReturnValue(true)
  fireEvent.click(screen.getByRole('button', { name: button }))
  await waitFor(() => expect(deletions().map(([url]) => url)).toEqual([address]))
})

test('PDFs are uploaded one by one, and one refusal does not stop the others', async () => {
  const uploads: FakeUpload[] = []
  class FakeUpload {
    upload: { onprogress?: (event: object) => void } = {}
    onload = () => {}
    status = 0
    response: object | null = null
    open = vi.fn()
    send = () => uploads.push(this)
    finish(status: number, response: object) {
      this.status = status
      this.response = response
      this.onload()
    }
  }
  vi.stubGlobal('XMLHttpRequest', FakeUpload)
  openApp('/courses/7', coursePage)
  const files = ['scan.pdf', 'good.pdf'].map((name) => new File(['%PDF-'], name))

  fireEvent.change(await screen.findByLabelText(/add pdfs/i), { target: { files } })

  await screen.findByText('scan.pdf: Uploading 0%')
  screen.getByText('good.pdf: Waiting')
  expect(uploads).toHaveLength(1)
  act(() => uploads[0].upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 }))
  screen.getByText('scan.pdf: Uploading 50%')

  act(() => uploads[0].finish(400, { detail: 'This PDF looks scanned.' }))
  await screen.findByText('scan.pdf: This PDF looks scanned.')
  await waitFor(() => expect(uploads).toHaveLength(2))
  act(() => uploads[1].finish(201, pdf))
  await screen.findByText('good.pdf: Done')
  expect(uploads[1].open).toHaveBeenCalledWith('POST', '/api/courses/7/documents')
})

test('the next user does not see the courses of the previous one', async () => {
  const answers: Answers = {
    '/api/auth/me': [200, user],
    '/api/courses': [200, [course]],
    '/api/auth/logout': [204],
    '/api/auth/login': [200, { id: 2, email: 'omar@example.com' }],
  }
  const fetchMock = openApp('/', answers)
  await screen.findByRole('link', { name: 'Cells' })
  fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
  await screen.findByRole('heading', { name: 'Log in' })

  // The second user's courses never arrive, so only remembered ones could appear.
  fetchMock.mockImplementation(async (url: string) =>
    url === '/api/courses'
      ? new Promise<Response>(() => {})
      : new Response(JSON.stringify(answers['/api/auth/login'][1]), { status: 200 }),
  )
  type(/email/i, 'omar@example.com')
  type(/password/i, 'correct horse battery')
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

  await screen.findByText('omar@example.com')
  expect(screen.queryByText('Cells')).toBeNull()
})
